"""End-to-end backend workflow tests with mocked LLM and lark-cli boundaries."""

from __future__ import annotations

import json
from typing import Any

import pytest
import shutil

from app.db import Base, SessionLocal, engine
from app.models import (
    Candidate,
    ConnectorState,
    Evaluation,
    JobRequirement,
    ResumeDocument,
    ScreeningRun,
    SyncOutbox,
    TalentPoolEntry,
)
from app.services import config_store, feishu, resumes, screening
from tests.conftest import authenticated_client


def _evidence(value: Any, confidence: float = 0.9) -> dict[str, Any]:
    return {"value": value, "evidence": str(value), "confidence": confidence}


def _structured_profile(degree: str = "本科", phone: str = "13800000000") -> dict[str, Any]:
    return {
        "name": _evidence("林小满"),
        "phone": _evidence(phone),
        "email": _evidence("example@example.com"),
        "age": _evidence(21),
        "degree": _evidence(degree),
        "school": _evidence("江城某某大学"),
        "major": _evidence("软件工程"),
        "city": _evidence("杭州"),
        "availability": _evidence("每周 5 天，可实习 6 个月"),
        "years_experience": _evidence(0.5),
        "skills": [_evidence("Python"), _evidence("SQL"), _evidence("Axure")],
        "work_experiences": [
            {
                "company": "某某智能客服公司",
                "role": "产品经理实习生",
                "period": "2025.07 - 2025.10",
                "summary": "需求调研与原型设计",
                "evidence": "负责智能客服机器人新功能的需求调研",
            }
        ],
        "projects": [
            {
                "company": "校级大创",
                "role": "负责人",
                "period": "2025.03 - 2025.06",
                "summary": "大模型问答质量评测",
                "evidence": "搭建 300 条测试问题评测集",
            }
        ],
        "candidate_summary": _evidence("AI 产品方向候选人"),
    }


@pytest.fixture
def db():
    from app.core.security import reset_rate_limits

    reset_rate_limits()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    config_store.ensure_seed(session)
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def job(db):
    job = JobRequirement(
        title="AI 产品经理实习生",
        business_unit="智能产品部",
        city="杭州",
        raw_jd="【岗位描述】AI 产品经理实习生\n本科在读，每周可实习 4 天以上。",
        structured_json={
            "position": "AI 产品经理实习生",
            "must_have": ["本科在读"],
            "core_requirements": ["需求调研", "原型设计"],
            "bonus": ["大模型评测经验"],
        },
        business_context="负责智能客服产品",
        hiring_preferences="偏好有 AI 产品实践经验的候选人",
        internal_notes="内部机密：优先看有实习经历的候选人",
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def test_resume_ingest_and_dedup(db) -> None:
    content = "林小满\n电话：13800000000\n邮箱：lin@example.com\n本科 软件工程".encode("utf-8")
    first = resumes.ingest_resume(db, "resume.txt", content, "text/plain")
    assert first["duplicate"] is False
    assert first["candidate_created"] is True
    assert first["structured"]["name"]["value"] == "林小满"

    duplicate = resumes.ingest_resume(db, "resume.txt", content, "text/plain")
    assert duplicate["duplicate"] is True
    assert duplicate["candidate_id"] == first["candidate_id"]

    # A different file with the same phone attaches to the same candidate.
    other = resumes.ingest_resume(
        db,
        "resume_v2.txt",
        "林小满\n电话：13800000000\n更新版简历".encode("utf-8"),
        "text/plain",
    )
    assert other["duplicate"] is False
    assert other["candidate_created"] is False
    assert other["candidate_id"] == first["candidate_id"]
    assert db.query(Candidate).count() == 1
    assert db.query(ResumeDocument).count() == 2


def test_local_resume_parser_extracts_fields_without_llm() -> None:
    text = (
        "# 林小满\n"
        "电话：138-0000-0001\n"
        "邮箱：lin@example.com\n"
        "本科 软件工程 江城大学\n"
        "3 年产品经验\n"
        "每周可实习 4 天\n"
        "技能：Python、SQL、Prompt\n"
        "【项目经历】\n"
        "- 校园 AI 问答项目｜负责需求分析\n"
    )
    data = resumes.extract_structured_local(resumes.to_markdown(text))
    assert data["name"]["value"] == "林小满"
    assert data["phone"]["value"] == "13800000001"
    assert data["email"]["value"] == "lin@example.com"
    assert data["degree"]["value"] == "本科"
    assert data["school"]["value"] == "江城大学"
    assert data["years_experience"]["value"] == 3.0
    assert "每周" in data["availability"]["value"]
    skill_values = {item["value"] for item in data["skills"]}
    assert {"Python", "SQL", "Prompt"} <= skill_values
    assert len(data["projects"]) == 1


def test_markdown_normalization_and_image_rejection() -> None:
    markdown = resumes.to_markdown("个人简历\n\n\n【教育经历】\n- 本科")
    assert "## 教育经历" in markdown
    assert "\n\n\n" not in markdown
    with pytest.raises(ValueError, match="无法读取图片"):
        resumes.extract_text("resume.png", b"png")
    with pytest.raises(ValueError, match="不支持的简历格式"):
        resumes.extract_text("resume.md", b"# md")


def test_hard_filter_dsl(db) -> None:
    config = config_store.DEFAULT_CONFIG
    passed = screening.evaluate_hard_filters(config, {"degree": "本科", "age": 30})
    assert passed["status"] == "passed"

    failed = screening.evaluate_hard_filters(config, {"degree": "大专", "age": 30})
    assert failed["status"] == "failed"
    assert any(item["status"] == "failed" for item in failed["triggered"])

    unverified = screening.evaluate_hard_filters(config, {"age": 30})
    assert unverified["status"] == "unverified"

    or_config = {
        "hard_filters": {
            "groups": [
                {
                    "logic": "or",
                    "conditions": [
                        {"field": "city", "operator": "in", "values": ["杭州"], "label": "城市"},
                        {"field": "degree", "operator": "in", "values": ["硕士"], "label": "学历"},
                    ],
                }
            ]
        }
    }
    assert screening.evaluate_hard_filters(or_config, {"city": "杭州", "degree": "本科"})["status"] == "passed"
    assert screening.evaluate_hard_filters(or_config, {"city": "上海", "degree": "本科"})["status"] == "failed"


def test_evaluate_candidate_weighted_scores_tags_and_talent_pool(
    db, job, monkeypatch: pytest.MonkeyPatch
) -> None:
    config = config_store.DEFAULT_CONFIG

    def fake_chat(system_prompt: str, _user: str) -> dict[str, Any]:
        if "画像标签" in system_prompt:
            return {
                "tags": [
                    {"dimension": "role_direction", "value": "AI 产品", "confidence": 0.9, "evidence": "求职意向 AI 产品经理"},
                    {"dimension": "role_direction", "value": "不存在的标签", "confidence": 0.5, "evidence": ""},
                    {"dimension": "seniority", "value": "实习", "confidence": 0.8, "evidence": "实习经历"},
                ],
                "notes": "画像独立于岗位",
            }
        if "与具体岗位无关" in system_prompt:
            return {
                "dimensions": [
                    {"key": "achievement", "score": 5, "evidence": "量化成果", "confidence": 0.8},
                    {"key": "depth", "score": 4, "evidence": "项目深度", "confidence": 0.8},
                    {"key": "ownership", "score": 4, "evidence": "负责人", "confidence": 0.8},
                    {"key": "learning", "score": 4, "evidence": "评测集", "confidence": 0.8},
                    {"key": "clarity", "score": 4, "evidence": "表达", "confidence": 0.8},
                ],
                "summary": "综合质量高",
            }
        return {
            "dimensions": [
                {"key": "work_experience", "score": 2, "evidence": "产品实习", "confidence": 0.8},
                {"key": "project_experience", "score": 2, "evidence": "评测项目", "confidence": 0.8},
                {"key": "skills", "score": 2, "evidence": "Python/SQL", "confidence": 0.8},
                {"key": "industry_relevance", "score": 2, "evidence": "智能客服", "confidence": 0.8},
            ],
            "summary": "匹配度中等",
        }

    monkeypatch.setattr(
        screening,
        "generate_questions",
        lambda *_args, **_kwargs: {"highlight_questions": [], "risk_questions": []},
    )
    result = screening.evaluate_candidate(
        config, job, _structured_profile(), chat_fn=fake_chat
    )
    assert result["hard_result"]["status"] == "passed"
    assert result["match_score"] == 40.0
    # weighted = (5/5)*30 + (4/5)*25 + (4/5)*20 + (4/5)*15 + (4/5)*10 = 86.0
    assert result["quality_score"] == 86.0
    assert result["ai_decision"] == "talent_pool"
    assert len(result["tags"]["tags"]) == 2
    assert result["tags"]["ignored"][0]["value"] == "不存在的标签"


def test_decide_thresholds(db) -> None:
    config = config_store.DEFAULT_CONFIG
    assert screening.decide(config, 80, 50) == "passed"
    assert screening.decide(config, 40, 84) == "talent_pool"
    assert screening.decide(config, 40, 50) == "rejected"


def test_run_review_and_feishu_sync(
    db, job, monkeypatch: pytest.MonkeyPatch
) -> None:
    ingested = resumes.ingest_resume(
        db,
        "resume.txt",
        "林小满 简历".encode("utf-8"),
        chat_fn=lambda _system, _user: _structured_profile(),
    )
    assert ingested["duplicate"] is False

    monkeypatch.setattr(
        screening,
        "evaluate_candidate",
        lambda *_args, **_kwargs: {
            "hard_result": {"status": "passed", "triggered": []},
            "soft_result": {"score": 85.0, "dimensions": [], "summary": "匹配"},
            "quality_result": {"score": 80.0, "dimensions": [], "summary": "优秀"},
            "tags": {"tags": [{"dimension": "role_direction", "value": "AI 产品"}], "ignored": [], "notes": ""},
            "followups": {"highlight_questions": [], "risk_questions": []},
            "match_score": 85.0,
            "quality_score": 80.0,
            "ai_decision": "passed",
        },
    )
    run = screening.create_run(db, job)
    screening.execute_run(db, run.id)
    db.refresh(run)
    assert run.status == "completed"
    assert run.stats["total"] == 1
    evaluation = db.query(Evaluation).filter_by(run_id=run.id).first()
    assert evaluation is not None
    assert evaluation.ai_decision == "passed"
    assert evaluation.review_status == "pending"

    client = authenticated_client()
    review_items = client.get("/api/candidates?view=review").json()["items"]
    assert [item["name"] for item in review_items] == ["林小满"]
    assert client.get("/api/candidates?view=review").status_code == 200

    # Approve -> outbox item queued; internal notes never included in payload.
    screening.review_evaluation(db, evaluation, "approve", "确认通过")
    outbox = db.query(SyncOutbox).first()
    assert outbox is not None
    assert outbox.target_table == "passed"
    assert outbox.payload["候选人"] == "林小满"
    assert "内部机密" not in json.dumps(outbox.payload, ensure_ascii=False)

    # Without connector config the outbox is skipped (kept pending).
    summary = feishu.sync_pending(db)
    assert summary["skipped"] == 1
    assert summary["failed"] == 0
    assert outbox.status == "pending"

    # Configure connector state and mock lark-cli record creation.
    state = ConnectorState(
        name="feishu",
        status="connected",
        meta={"base_token": "bascnTEST", "passed_table_id": "tblPASS", "talent_table_id": "tblPOOL"},
    )
    db.add(state)
    db.commit()

    calls: list[list[str]] = []

    def fake_cli(args: list[str], timeout: int = 120) -> feishu.CliResult:
        calls.append(args)
        return feishu.CliResult(0, '{"record_id": "rec123"}', "")

    monkeypatch.setattr(feishu, "_run_cli", fake_cli)
    summary = feishu.sync_pending(db)
    assert summary["synced"] == 1
    db.refresh(outbox)
    assert outbox.status == "synced"
    assert outbox.external_record_id == "rec123"
    assert "+record-batch-create" in calls[0]


def test_talent_pool_review_creates_entry(db, job, monkeypatch: pytest.MonkeyPatch) -> None:
    candidate = Candidate(name="优秀但不匹配", phone="13900000000")
    db.add(candidate)
    db.commit()
    db.refresh(candidate)
    document = ResumeDocument(
        candidate_id=candidate.id,
        filename="resume.txt",
        sha256="abc123",
        markdown_text="## 简历",
        structured_json=_structured_profile(),
    )
    db.add(document)
    db.commit()
    run = ScreeningRun(job_id=job.id, config_version_id=1, config_snapshot={}, status="completed")
    db.add(run)
    db.commit()
    db.refresh(run)
    evaluation = Evaluation(
        run_id=run.id,
        job_id=job.id,
        candidate_id=candidate.id,
        resume_document_id=document.id,
        ai_decision="talent_pool",
        review_status="pending",
        match_score=40.0,
        quality_score=88.0,
    )
    db.add(evaluation)
    db.commit()
    db.refresh(evaluation)

    screening.review_evaluation(db, evaluation, "talent_pool", "优秀但不匹配")
    assert db.query(TalentPoolEntry).count() == 1
    outbox = db.query(SyncOutbox).first()
    assert outbox is not None and outbox.target_table == "talent_pool"


def test_feishu_bitable_creation_mocked(db, monkeypatch: pytest.MonkeyPatch) -> None:
    def fake_cli(args: list[str], timeout: int = 120) -> feishu.CliResult:
        if "+base-create" in args:
            return feishu.CliResult(
                0,
                json.dumps({"base_token": "base123", "table_id": "tblPASS"}),
                "",
            )
        if "+table-create" in args:
            return feishu.CliResult(0, json.dumps({"table_id": "tblPOOL"}), "")
        return feishu.CliResult(0, "ok", "")

    monkeypatch.setattr(feishu, "_run_cli", fake_cli)
    result = feishu.create_bitable(db, "测试多维表格")
    assert result["base_token"] == "base123"
    assert result["passed_table_id"] == "tblPASS"
    assert result["talent_table_id"] == "tblPOOL"
    state = db.query(ConnectorState).filter_by(name="feishu").first()
    assert state is not None and state.status == "connected"


def test_api_config_and_connectors(db) -> None:
    client = authenticated_client()
    config_resp = client.get("/api/config")
    assert config_resp.status_code == 200
    payload = config_resp.json()
    assert payload["published"]["data"]["match_threshold"] == 60

    draft_data = payload["published"]["data"]
    draft_data["match_threshold"] = 65
    save_resp = client.put("/api/config/draft", json={"data": draft_data, "note": "调高阈值"})
    assert save_resp.status_code == 200
    publish_resp = client.post("/api/config/publish", json={"note": "发布 v2"})
    assert publish_resp.status_code == 200
    assert publish_resp.json()["published"]["data"]["match_threshold"] == 65

    connectors_resp = client.get("/api/connectors")
    assert connectors_resp.status_code == 200
    by_id = {item["id"]: item for item in connectors_resp.json()}
    assert by_id["feishu"]["available"] is True
    assert by_id["moka"]["available"] is True
    assert by_id["beisen"]["available"] is True
    assert by_id["moka"]["status"] == "not_connected"

    assert client.get("/api/dashboard").status_code == 200
    assert client.get("/api/jobs").status_code == 200
    assert client.get("/api/candidates?view=all").status_code == 200

    plugins_resp = client.get("/api/plugins")
    assert plugins_resp.status_code == 200
    plugins = {item["id"]: item for item in plugins_resp.json()}
    assert plugins["feishu"]["icon"] == "https://www.feishu.cn/favicon.ico"
    assert plugins["feishu"]["version"] == "1.0.0"
    assert plugins["feishu"]["stats"]["pending"] == 0
    assert plugins["moka"]["icon"] == "https://www.mokahr.com/favicon.ico"
    assert plugins["moka"]["primary_action"] == "connect"
    assert plugins["beisen"]["icon"] == "https://www.beisen.com/favicon.ico"
    assert plugins["beisen"]["primary_action"] == "connect"
    sync_resp = client.post("/api/plugins/feishu/actions/sync")
    assert sync_resp.status_code == 200
    assert sync_resp.json()["processed"] == 0
    assert client.post("/api/plugins/feishu/actions/unknown").status_code == 400
    assert client.post("/api/plugins/missing/actions/sync").status_code == 404


def test_feishu_plugin_sync_action(db, job, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.plugins import registry

    candidate = Candidate(name="插件同步候选人", phone="13600000000")
    db.add(candidate)
    db.flush()
    outbox = SyncOutbox(
        evaluation_id=1,
        candidate_id=candidate.id,
        job_id=job.id,
        target_table="passed",
        payload={"候选人": "插件同步候选人"},
        status="pending",
    )
    db.add(outbox)
    db.add(
        ConnectorState(
            name="feishu",
            status="connected",
            meta={
                "base_token": "bascnPLUGIN",
                "passed_table_id": "tblPASS",
                "talent_table_id": "tblPOOL",
            },
        )
    )
    db.commit()
    monkeypatch.setattr(
        feishu,
        "_run_cli",
        lambda args, timeout=120: feishu.CliResult(0, '{"record_id": "recPlugin"}', ""),
    )
    result = registry.run_action(db, "feishu", "sync", {})
    assert result["processed"] == 1
    assert result["synced"] == 1
    db.refresh(outbox)
    assert outbox.status == "synced"
    assert outbox.external_record_id == "recPlugin"
    state = next(item for item in registry.list_plugins(db) if item["id"] == "feishu")
    assert state["stats"]["synced"] == 1
    assert state["stats"]["pending"] == 0


def test_mcp_oauth_connect_and_tool_discovery(
    db, tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from urllib.parse import parse_qs, urlparse

    from app.plugins import registry
    from app.services import mcp_oauth

    monkeypatch.setenv("LLM_CREDENTIALS_FILE", str(tmp_path / "mcp_credentials.json"))
    registrations: list[dict[str, Any]] = []

    class FakeResponse:
        def __init__(self, status: int = 200, payload: Any = None, headers: dict[str, str] | None = None):
            self.status_code = status
            self._payload = payload if payload is not None else {}
            self.headers = headers or {}
            self.text = ""

        def json(self) -> Any:
            return self._payload

    def fake_get(url: str) -> FakeResponse:
        if "italent" in url:
            return FakeResponse(payload={
                "authorization_endpoint": "https://login.italent.cn/oauth/authorize",
                "token_endpoint": "https://authserver.italent.cn/oauth/token",
                "registration_endpoint": "https://authserver.italent.cn/oauth/register",
            })
        return FakeResponse(payload={
            "authorization_endpoint": "https://mcp.mokahr.com/authorize",
            "token_endpoint": "https://mcp.mokahr.com/token",
            "registration_endpoint": "https://mcp.mokahr.com/register",
        })

    def fake_post(url: str, **kwargs: Any) -> FakeResponse:
        if url.endswith("/register"):
            registrations.append(kwargs.get("json") or {})
            return FakeResponse(status=201, payload={"client_id": "client-1", "client_secret": "client-secret"})
        if url.endswith("/token"):
            form = kwargs.get("data") or {}
            assert form["grant_type"] == "authorization_code"
            assert form["code_verifier"]
            return FakeResponse(payload={
                "access_token": "access-secret",
                "refresh_token": "refresh-secret",
                "expires_in": 3600,
                "scope": "mcp:tools people:read",
            })
        payload = kwargs.get("json") or {}
        method = payload.get("method")
        if method == "initialize":
            return FakeResponse(
                payload={"jsonrpc": "2.0", "id": 1, "result": {"protocolVersion": "2025-03-26"}},
                headers={"mcp-session-id": "session-1"},
            )
        if method == "notifications/initialized":
            return FakeResponse(status=202)
        if method == "tools/list":
            assert kwargs["headers"]["Mcp-Session-Id"] == "session-1"
            return FakeResponse(payload={
                "jsonrpc": "2.0",
                "id": 2,
                "result": {
                    "tools": [
                        {
                            "name": "search_jobs",
                            "description": "搜索招聘职位并查看 JD",
                            "inputSchema": {"type": "object", "properties": {"action": {"type": "string", "enum": ["search", "detail"]}}},
                        },
                        {
                            "name": "list_my_assigned_candidates",
                            "description": "分配给我处理的候选人",
                            "inputSchema": {"type": "object", "properties": {"action": {"type": "string", "enum": ["list", "detail"]}}},
                        },
                    ]
                },
            })
        if method == "tools/call":
            tool_name = payload["params"]["name"]
            if tool_name == "search_jobs":
                data = {"data": {"jobs": [{
                    "jobId": "J1",
                    "jobName": "AI 产品经理",
                    "departmentName": "智能产品部",
                    "city": "杭州",
                    "jobDescription": "负责 AI 产品需求分析与落地",
                    "mustHave": ["本科及以上"],
                    "status": "招聘中",
                }]}}
            elif tool_name == "list_my_assigned_candidates":
                data = {"data": {"list": [{
                    "applicationId": "A1",
                    "candidateName": "张三",
                    "mobile": "13800001111",
                    "email": "zhangsan@example.com",
                    "degree": "本科",
                    "school": "江城大学",
                    "skills": ["Python", "SQL"],
                }]}}
            else:
                return FakeResponse(status=404)
            return FakeResponse(
                payload={"jsonrpc": "2.0", "id": 3, "result": {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}]}}
            )
        return FakeResponse(status=404)

    monkeypatch.setattr(mcp_oauth, "_http_get", fake_get)
    monkeypatch.setattr(mcp_oauth, "_http_post", fake_post)

    started = registry.run_action(db, "moka", "connect", {})
    assert started["url"].startswith("https://mcp.mokahr.com/authorize?")
    assert registrations and registrations[0]["redirect_uris"] == [
        "http://localhost:8000/api/plugins/moka/oauth/callback"
    ]
    state = parse_qs(urlparse(started["url"]).query)["state"][0]
    assert parse_qs(urlparse(started["url"]).query)["code_challenge_method"] == ["S256"]

    callback = registry.handle_oauth_callback(db, "moka", "code-1", state)
    assert callback["connected"] is True
    plugin_state = next(item for item in registry.list_plugins(db) if item["id"] == "moka")
    assert plugin_state["connected"] is True
    assert plugin_state["primary_action"] == "sync"

    checked = registry.run_action(db, "moka", "check", {})
    assert checked["tool_count"] == 2
    assert "search_jobs" in checked["tools"]
    synced = registry.run_action(db, "moka", "sync", {})
    assert synced["jobs_created"] == 1
    assert synced["candidates_created"] == 1
    assert set(synced["tools_used"]) == {"search_jobs", "list_my_assigned_candidates"}
    job = db.query(JobRequirement).filter_by(title="AI 产品经理").first()
    assert job is not None
    assert job.business_unit == "智能产品部"
    assert job.structured_json["must_have"] == ["本科及以上"]
    assert job.structured_json["source"] == "moka"
    candidate = db.query(Candidate).filter_by(phone="13800001111").first()
    assert candidate is not None and candidate.name == "张三"
    document = db.query(ResumeDocument).filter_by(candidate_id=candidate.id).first()
    assert document is not None
    assert document.structured_json["source"] == "moka"
    assert document.structured_json["external_id"] == "A1"
    again = registry.run_action(db, "moka", "sync", {})
    assert again["jobs_updated"] == 1
    assert again["candidates_created"] == 0
    assert again["candidates_skipped"] == 1
    stored = (tmp_path / "mcp_credentials.json").read_text(encoding="utf-8")
    assert "access-secret" not in stored
    assert "refresh-secret" not in stored
    assert "client-secret" not in stored


def test_llm_key_is_encrypted_and_hidden(db, tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    credential_file = tmp_path / "llm_credentials.json"
    monkeypatch.setenv("LLM_CREDENTIALS_FILE", str(credential_file))
    from app.api import routes
    client = authenticated_client()
    saved = client.put("/api/llm/key", json={"provider": "deepseek", "api_key": "sk-test-secret"})
    assert saved.status_code == 200
    config_resp = client.get("/api/config")
    assert config_resp.status_code == 200
    payload = config_resp.json()
    assert payload["llm"]["api_keys"]["deepseek"] is True
    assert "sk-test-secret" not in json.dumps(payload)
    assert "sk-test-secret" not in credential_file.read_text(encoding="utf-8")
    monkeypatch.setattr(routes, "chat_json", lambda *_args, **_kwargs: {"ok": True})
    tested = client.post("/api/llm/test")
    assert tested.status_code == 200
    assert tested.json()["ok"] is True
    removed = client.delete("/api/llm/key/deepseek")
    assert removed.status_code == 200
    assert client.get("/api/config").json()["llm"]["api_keys"]["deepseek"] is False
    assert client.put("/api/llm/key", json={"provider": "unknown", "api_key": "x"}).status_code == 400


def test_feishu_status_extract_url(monkeypatch: pytest.MonkeyPatch) -> None:
    assert feishu.extract_url("open https://example.com/auth?code=1  ok") == "https://example.com/auth?code=1"
    monkeypatch.setattr(feishu, "_run_cli", lambda args, timeout=30: feishu.CliResult(0, "Logged in as HR", ""))
    status = feishu.get_status()
    assert status["installed"] is True and status["connected"] is True
    monkeypatch.setattr(
        feishu,
        "_run_cli",
        lambda args, timeout=30: (_ for _ in ()).throw(RuntimeError("未检测到 lark-cli，请先运行")),
    )
    status = feishu.get_status()
    assert status["installed"] is False and status["connected"] is False


def test_repeat_review_reuses_outbox(db, job) -> None:
    candidate = Candidate(name="重复审核", phone="13700000000")
    db.add(candidate)
    db.commit()
    db.refresh(candidate)
    document = ResumeDocument(
        candidate_id=candidate.id,
        filename="resume.txt",
        sha256="repeat123",
        markdown_text="## 简历",
        structured_json=_structured_profile(),
    )
    db.add(document)
    db.commit()
    run = ScreeningRun(job_id=job.id, config_version_id=1, config_snapshot={}, status="completed")
    db.add(run)
    db.commit()
    db.refresh(run)
    evaluation = Evaluation(
        run_id=run.id,
        job_id=job.id,
        candidate_id=candidate.id,
        resume_document_id=document.id,
        ai_decision="passed",
        review_status="pending",
        match_score=85.0,
        quality_score=80.0,
    )
    db.add(evaluation)
    db.commit()
    db.refresh(evaluation)

    screening.review_evaluation(db, evaluation, "approve", "第一次通过")
    outbox = db.query(SyncOutbox).all()
    assert len(outbox) == 1
    outbox[0].status = "synced"
    outbox[0].external_record_id = "rec-existing"
    db.commit()

    screening.review_evaluation(db, evaluation, "approve", "再次通过")
    outbox = db.query(SyncOutbox).all()
    assert len(outbox) == 1
    assert outbox[0].external_record_id == "rec-existing"
    assert outbox[0].status == "pending"


def test_config_normalization_normalizes_tags_and_rejects_bad_types() -> None:
    from copy import deepcopy

    cfg = deepcopy(config_store.DEFAULT_CONFIG)
    cfg["tags"]["dimensions"][0]["values"] = ["开发", "算法"]
    normalized = config_store.normalize_config(cfg)
    assert normalized["tags"]["dimensions"][0]["values"] == [
        {"value": "开发", "description": ""},
        {"value": "算法", "description": ""},
    ]

    bad = deepcopy(config_store.DEFAULT_CONFIG)
    bad["talent_pool"] = "yes"
    with pytest.raises(ValueError, match="talent_pool"):
        config_store.normalize_config(bad)

    bad_dimension = deepcopy(config_store.DEFAULT_CONFIG)
    bad_dimension["tags"]["dimensions"][0]["values"] = [{"description": "missing value"}]
    with pytest.raises(ValueError, match="标签维度"):
        config_store.normalize_config(bad_dimension)


def test_spawn_flow_collects_url_when_cli_exits_fast(monkeypatch: pytest.MonkeyPatch) -> None:
    class FakeStdout:
        def __iter__(self):
            return iter(["open https://example.com/login?code=1 to continue\n"])

    class FakeProc:
        stdout = FakeStdout()
        pid = 123

        def poll(self) -> int:
            return 0

        def wait(self) -> int:
            return 0

    monkeypatch.setattr(feishu.subprocess, "Popen", lambda *args, **kwargs: FakeProc())
    result = feishu._spawn_flow(["auth", "login"], wait_seconds=0.2)
    assert result["url"] == "https://example.com/login?code=1"


def test_upload_api_runs_background_job(db, monkeypatch: pytest.MonkeyPatch) -> None:
    client = authenticated_client()
    response = client.post(
        "/api/resumes/upload",
        files=[("files", ("resume.txt", "林小满\n电话：13800000000\n本科".encode("utf-8"), "text/plain"))],
    )
    assert response.status_code == 200
    jobs = response.json()["jobs"]
    assert len(jobs) == 1

    listed = client.get("/api/imports").json()
    assert listed[0]["status"] == "completed"
    assert listed[0]["candidate_id"] is not None
    assert listed[0]["document_id"] is not None


def test_upload_and_paste_validation_reject_empty_input(db) -> None:
    client = authenticated_client()
    before = len(client.get("/api/imports").json())
    empty_upload = client.post(
        "/api/resumes/upload",
        files=[("files", ("empty.txt", b"", "text/plain"))],
    )
    assert empty_upload.status_code == 400
    assert len(client.get("/api/imports").json()) == before

    empty_paste = client.post("/api/resumes/paste", json={"name": "空简历", "content": ""})
    assert empty_paste.status_code == 422


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="tesseract not installed")
def test_ocr_image_and_scanned_pdf_extract_text() -> None:
    import io

    from PIL import Image, ImageDraw

    image = Image.new("RGB", (900, 220), "white")
    draw = ImageDraw.Draw(image)
    draw.text((30, 60), "ZHANG SAN", fill="black", font_size=64)
    draw.text((30, 140), "Python Developer 13800138000", fill="black", font_size=40)
    image_buffer = io.BytesIO()
    image.save(image_buffer, format="PNG")
    image_text = resumes.extract_text("resume.png", image_buffer.getvalue())
    assert "ZHANG SAN" in image_text

    pdf_buffer = io.BytesIO()
    image.save(pdf_buffer, format="PDF")
    pdf_text = resumes.extract_text("resume.pdf", pdf_buffer.getvalue())
    assert "ZHANG SAN" in pdf_text


def test_auth_setup_login_profile_and_logout(db) -> None:
    from fastapi.testclient import TestClient

    from app.core.auth import COOKIE_NAME
    from app.main import app
    from app.models import User

    client = TestClient(app)
    state = client.get("/api/auth/state").json()
    assert state == {"setup_required": True, "authenticated": False, "user": None}
    assert client.get("/api/jobs").status_code == 401

    bad_setup = client.post("/api/auth/setup", json={"email": "not-an-email", "password": "short"})
    assert bad_setup.status_code == 422

    setup = client.post(
        "/api/auth/setup",
        json={"email": "hr_admin@example.com", "password": "S3cure-passphrase"},
    )
    assert setup.status_code == 200
    assert setup.json()["user"]["email"] == "hr_admin@example.com"
    assert setup.json()["user"]["is_superuser"] is True

    duplicate = client.post(
        "/api/auth/setup",
        json={"email": "second@example.com", "password": "Another-pass-123"},
    )
    assert duplicate.status_code == 409

    bad_login = client.post(
        "/api/auth/login", data={"username": "hr_admin@example.com", "password": "wrong-pass"}
    )
    assert bad_login.status_code == 400

    login = client.post(
        "/api/auth/login",
        data={"username": "hr_admin@example.com", "password": "S3cure-passphrase"},
    )
    assert login.status_code in (200, 204)
    assert COOKIE_NAME in client.cookies
    assert client.get("/api/jobs").status_code == 200

    user = db.query(User).filter_by(email="hr_admin@example.com").one()
    assert user.hashed_password.startswith("$argon2")
    assert "S3cure-passphrase" not in user.hashed_password

    me = client.get("/api/users/me")
    assert me.status_code == 200
    assert me.json()["email"] == "hr_admin@example.com"
    assert me.json()["created_at"]

    updated = client.patch("/api/users/me", json={"password": "N3w-passphrase"})
    assert updated.status_code == 200

    old_login = TestClient(app).post(
        "/api/auth/login",
        data={"username": "hr_admin@example.com", "password": "S3cure-passphrase"},
    )
    assert old_login.status_code == 400
    new_login = TestClient(app).post(
        "/api/auth/login",
        data={"username": "hr_admin@example.com", "password": "N3w-passphrase"},
    )
    assert new_login.status_code in (200, 204)

    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/jobs").status_code == 401


def test_invite_registration_flow_and_admin_only_management(db) -> None:
    from fastapi.testclient import TestClient

    from app.main import app
    from app.models import User

    admin = authenticated_client()
    created = admin.post(
        "/api/invites",
        json={"label": "新同事", "max_uses": 1, "expires_in_days": 7},
    )
    assert created.status_code == 200
    invite = created.json()
    assert invite["code"].startswith("HR-")
    assert invite["status"] == "active"

    listed = admin.get("/api/invites")
    assert listed.status_code == 200
    assert "code" not in listed.json()[0]
    assert listed.json()[0]["code_hint"].startswith("••••-")

    invite_id = invite["id"]

    anonymous = TestClient(app)
    bad = anonymous.post(
        "/api/auth/register",
        json={"email": "new@example.com", "password": "Strong-pass-123", "invite_code": "HR-WRONG-CODE"},
    )
    assert bad.status_code == 400

    registered = anonymous.post(
        "/api/auth/register",
        json={
            "email": "new@example.com",
            "password": "Strong-pass-123",
            "invite_code": invite["code"],
        },
    )
    assert registered.status_code == 200
    assert registered.json()["user"]["is_superuser"] is False

    login = anonymous.post(
        "/api/auth/login",
        data={"username": "new@example.com", "password": "Strong-pass-123"},
    )
    assert login.status_code in (200, 204)
    me = anonymous.get("/api/users/me")
    assert me.status_code == 200
    assert me.json()["email"] == "new@example.com"
    assert anonymous.post(
        "/api/invites", json={"label": "越权", "max_uses": 1, "expires_in_days": 1}
    ).status_code == 403

    reuse = TestClient(app).post(
        "/api/auth/register",
        json={
            "email": "second@example.com",
            "password": "Strong-pass-123",
            "invite_code": invite["code"],
        },
    )
    assert reuse.status_code == 400

    revoked_invite = admin.post(
        "/api/invites", json={"label": "可撤销", "max_uses": 5, "expires_in_days": 7}
    ).json()
    assert admin.post(f"/api/invites/{revoked_invite['id']}/revoke").json()["status"] == "revoked"
    revoked_attempt = TestClient(app).post(
        "/api/auth/register",
        json={
            "email": "third@example.com",
            "password": "Strong-pass-123",
            "invite_code": revoked_invite["code"],
        },
    )
    assert revoked_attempt.status_code == 400

    assert db.query(User).filter_by(email="admin@example.com").one().is_superuser is True
    assert invite_id > 0


def test_register_rate_limit_and_body_size_guard(db) -> None:
    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)
    for _ in range(5):
        response = client.post(
            "/api/auth/register",
            json={"email": "bot@example.com", "password": "Strong-pass-123", "invite_code": "HR-NOPE-NOPE-NOPE"},
        )
        assert response.status_code == 400
    blocked = client.post(
        "/api/auth/register",
        json={"email": "bot@example.com", "password": "Strong-pass-123", "invite_code": "HR-NOPE-NOPE-NOPE"},
    )
    assert blocked.status_code == 429

    oversized = TestClient(app).post(
        "/api/resumes/paste",
        content=b'{"name":"x","content":"' + b"a" * (600 * 1024) + b'"}',
        headers={"Content-Type": "application/json"},
    )
    assert oversized.status_code == 413


def test_chat_endpoint_uses_hr_assistant_prompt(db, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.api import chat

    captured: dict[str, Any] = {}

    def fake_chat_text(
        messages: list[dict[str, str]],
        llm_config: dict[str, Any] | None = None,
        temperature: float = 0.4,
    ) -> tuple[str, dict[str, int]]:
        captured["messages"] = messages
        captured["llm_config"] = llm_config
        captured["temperature"] = temperature
        return "建议先明确岗位核心职责。", {
            "prompt_tokens": 120,
            "completion_tokens": 18,
            "total_tokens": 138,
        }

    monkeypatch.setattr(chat, "chat_text_with_usage", fake_chat_text)
    client = authenticated_client()
    ok = client.post(
        "/api/chat",
        json={
            "messages": [{"role": "user", "content": "如何拆解 JD？"}],
            "model": "gpt-5-mini",
            "effort": "高",
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["reply"] == "建议先明确岗位核心职责。"
    assert body["model"] == "gpt-5-mini"
    assert captured["llm_config"]["model"] == "gpt-5-mini"
    assert captured["temperature"] == 0.8
    assert body["usage"]["context_limit"] == 128000
    assert body["usage"]["total_tokens"] == 138
    assert {item["key"] for item in body["usage"]["items"]} == {
        "instructions",
        "workspace",
        "conversation",
        "reply",
    }
    assert captured["messages"][0]["role"] == "system"
    assert captured["messages"][0]["content"]
    assert captured["messages"][-1]["content"] == "如何拆解 JD？"

    bad = client.post(
        "/api/chat",
        json={"messages": [{"role": "assistant", "content": "上一条不是用户"}]},
    )
    assert bad.status_code == 400
    empty = client.post("/api/chat", json={"messages": []})
    assert empty.status_code == 422

    conversation_id = body["conversation_id"]
    conversations = client.get("/api/chat/conversations").json()
    assert conversations[0]["id"] == conversation_id
    assert conversations[0]["title"].startswith("如何拆解 JD")
    detail = client.get(f"/api/chat/conversations/{conversation_id}").json()
    assert [m["role"] for m in detail["messages"]] == ["user", "assistant"]
    assert detail["messages"][1]["thought_seconds"] is not None
    assert detail["messages"][1]["usage"]["items"]
    assert detail["messages"][0]["content"] == "如何拆解 JD？"

    command_reply = client.post(
        "/api/chat",
        json={"messages": [{"role": "user", "content": "/jd 本科及以上，3 年经验"}]},
    )
    assert command_reply.status_code == 200
    assert captured["messages"][-1]["content"].startswith("请把下面的 JD 拆解为")
    command_detail = client.get(
        f"/api/chat/conversations/{command_reply.json()['conversation_id']}"
    ).json()
    assert command_detail["messages"][0]["content"] == "/jd 本科及以上，3 年经验"
    second = client.post(
        "/api/chat",
        json={
            "conversation_id": conversation_id,
            "messages": [{"role": "user", "content": "再补充一点"}],
        },
    )
    assert second.status_code == 200
    assert len(captured["messages"]) == 4  # system + first user + first reply + new user
    renamed = client.patch(
        f"/api/chat/conversations/{conversation_id}", json={"title": "JD 拆解讨论"}
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "JD 拆解讨论"
    assert client.delete(f"/api/chat/conversations/{conversation_id}").status_code == 200
    assert client.get(f"/api/chat/conversations/{conversation_id}").status_code == 404


def test_profile_display_name_avatar_and_activity(db, tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    import io

    from PIL import Image

    from app.models import Evaluation, ScreeningRun, utcnow

    monkeypatch.setenv("AVATAR_DIR", str(tmp_path / "avatars"))
    client = authenticated_client()
    names = client.get("/api/auth/state").json()["user"]
    assert names["display_name"] is None
    assert names["avatar_version"] == 0

    updated = client.patch("/api/users/me/profile", json={"display_name": "招聘官小林"})
    assert updated.status_code == 200
    assert updated.json()["display_name"] == "招聘官小林"

    image = Image.new("RGB", (600, 400), "#d9e8ff")
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    uploaded = client.post(
        "/api/users/me/avatar",
        files={"file": ("avatar.png", buf.getvalue(), "image/png")},
    )
    assert uploaded.status_code == 200
    assert uploaded.json()["avatar_version"] == 1
    avatar = client.get("/api/users/me/avatar")
    assert avatar.status_code == 200
    assert avatar.headers["content-type"].startswith("image/png")
    assert len(avatar.content) > 100

    bad = client.post(
        "/api/users/me/avatar",
        files={"file": ("avatar.txt", b"not an image", "text/plain")},
    )
    assert bad.status_code == 400
    oversized = client.post(
        "/api/users/me/avatar",
        files={"file": ("avatar.png", b"x" * (2 * 1024 * 1024 + 1), "image/png")},
    )
    assert oversized.status_code == 413

    removed = client.delete("/api/users/me/avatar")
    assert removed.status_code == 200
    assert removed.json()["avatar_version"] == 2
    assert client.get("/api/users/me/avatar").status_code == 404

    activity = client.get("/api/profile/activity?days=30").json()
    assert len(activity["days"]) == 30
    assert activity["total"] == 0

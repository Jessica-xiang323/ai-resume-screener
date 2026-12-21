"""Sync jobs and candidates from Moka / Beisen remote MCP tools."""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

from sqlalchemy.orm import Session

from app.models import Candidate, JobRequirement, ResumeDocument
from app.services import mcp_oauth
from app.services.resumes import normalize_phone

WRITE_WORDS = (
    "create", "update", "delete", "add_", "remove", "submit", "approve", "reject",
    "cancel", "offer", "write", "send", "edit", "publish", "move",
)
JOB_HINTS = ("job", "position", "requisition", "职位", "岗位")
CANDIDATE_HINTS = ("candidate", "applicant", "application", "talent", "候选人", "应聘")

JOB_TITLE_KEYS = ("jobName", "job_name", "name", "title", "positionName", "position_name", "postName", "jobTitle")
JOB_ID_KEYS = ("jobId", "job_id", "id", "jobCode", "code", "positionId", "requisitionId")
JOB_DEPT_KEYS = ("departmentName", "department", "deptName", "dept", "orgName", "organizationName", "teamName", "departmentNames")
JOB_CITY_KEYS = ("workCity", "city", "cityName", "workLocation", "location", "jobCity", "address")
JOB_JD_KEYS = ("jobDescription", "job_description", "description", "jd", "jdText", "jobResponsibility", "responsibility", "duties", "content")
JOB_REQUIREMENT_KEYS = ("mustHave", "must_have", "requirements", "qualification", "qualifications", "jobRequirement", "requirement")
JOB_RESP_KEYS = ("responsibilities", "responsibility", "jobResponsibility", "duties", "workContent")
JOB_BONUS_KEYS = ("bonus", "plus", "preferred", "niceToHave")
JOB_CORE_KEYS = ("coreRequirements", "core_requirements", "skills", "competency")
JOB_HEADCOUNT_KEYS = ("headcount", "recruitNum", "hireCount", "planCount", "number", "demandCount")
JOB_STATUS_KEYS = ("status", "jobStatus", "statusName", "state", "jobStatusName")

CANDIDATE_NAME_KEYS = ("candidateName", "candidate_name", "name", "fullName", "applicantName", "displayName", "userName")
CANDIDATE_ID_KEYS = ("candidateId", "candidate_id", "applicationId", "application_id", "id", "applicantId", "resumeId")
CANDIDATE_PHONE_KEYS = ("phone", "mobile", "phoneNumber", "mobilePhone", "tel", "contactPhone")
CANDIDATE_EMAIL_KEYS = ("email", "mail", "emailAddress")
CANDIDATE_DEGREE_KEYS = ("degree", "education", "educationLevel", "highestDegree")
CANDIDATE_SCHOOL_KEYS = ("school", "schoolName", "university", "graduationSchool")
CANDIDATE_MAJOR_KEYS = ("major", "speciality", "profession")
CANDIDATE_YEARS_KEYS = ("yearsOfExperience", "workYears", "experienceYears", "workExperienceYears")
CANDIDATE_SKILLS_KEYS = ("skills", "skillTags", "skillList")
CANDIDATE_TEXT_KEYS = ("resumeText", "resumeContent", "selfEvaluation", "summary", "description", "introduction")


def _lookup(record: Any, keys: tuple[str, ...]) -> Any:
    wanted = {key.lower() for key in keys}
    if isinstance(record, dict):
        for key, value in record.items():
            if str(key).lower() in wanted and value not in (None, "", [], {}):
                return value
        for value in record.values():
            found = _lookup(value, keys)
            if found not in (None, "", [], {}):
                return found
    elif isinstance(record, list):
        for item in record[:10]:
            found = _lookup(item, keys)
            if found not in (None, "", [], {}):
                return found
    return None


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, (int, float, bool)):
        return str(value)
    if isinstance(value, list):
        parts = [_text(item) for item in value]
        return "；".join(part for part in parts if part)
    if isinstance(value, dict):
        for key in ("name", "label", "title", "value", "text", "cityName", "deptName"):
            if value.get(key):
                return _text(value[key])
        return json.dumps(value, ensure_ascii=False)[:500]
    return str(value)


def _list_items(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [_text(item) for item in value if _text(item)]
    return [item.strip(" -•·") for item in re.split(r"[\n；;]+", _text(value)) if item.strip(" -•·")]


def _extract_records(payload: Any) -> list[dict[str, Any]]:
    preferred = ("jobs", "items", "list", "records", "data", "results", "rows", "candidates", "applications")
    if isinstance(payload, list):
        dicts = [item for item in payload if isinstance(item, dict)]
        return dicts if dicts else []
    if not isinstance(payload, dict):
        return []
    for key in preferred:
        if key in payload:
            found = _extract_records(payload[key])
            if found:
                return found
    best: list[dict[str, Any]] = []
    for value in payload.values():
        found = _extract_records(value)
        if len(found) > len(best):
            best = found
    return best


def _normalize_status(value: Any) -> str:
    raw = _text(value).lower()
    if any(token in raw for token in ("暂停", "pause", "hold")):
        return "paused"
    if any(token in raw for token in ("关闭", "结束", "closed", "close", "archive", "cancel", "停用")):
        return "closed"
    return "open"


def _preferred_enum_value(prop: str, enum: list[Any]) -> Any:
    values = [str(item) for item in enum]
    lower_map = {item.lower(): item for item in enum}
    if prop.lower() in ("action", "view", "scope", "type", "mode"):
        for preferred in ("search", "list", "all", "summary", "my_list", "default", "query"):
            for value in values:
                if preferred in value.lower():
                    return lower_map[value.lower()]
    return enum[0]


def _build_arguments(tool: dict[str, Any]) -> dict[str, Any] | None:
    schema = tool.get("inputSchema") or {}
    props = schema.get("properties") or {}
    required = schema.get("required") or []
    args: dict[str, Any] = {}
    for prop in required:
        spec = props.get(prop) or {}
        if "default" in spec:
            args[prop] = spec["default"]
            continue
        enum = spec.get("enum")
        if isinstance(enum, list) and enum:
            args[prop] = _preferred_enum_value(prop, enum)
            continue
        prop_type = spec.get("type")
        if prop_type == "boolean":
            args[prop] = False
        elif prop_type in ("integer", "number"):
            args[prop] = spec.get("minimum", 0)
        elif prop_type == "array":
            args[prop] = []
        elif prop_type == "object":
            args[prop] = {}
        elif prop_type == "string":
            # Required free-text IDs / keywords cannot be guessed safely.
            if any(token in prop.lower() for token in ("id", "code", "keyword", "name")):
                return None
            args[prop] = spec.get("default", "")
        else:
            return None
    for prop in ("action", "view", "scope"):
        spec = props.get(prop) or {}
        if prop in args or prop not in props:
            continue
        if "default" in spec:
            args[prop] = spec["default"]
        elif isinstance(spec.get("enum"), list) and spec["enum"]:
            args[prop] = _preferred_enum_value(prop, spec["enum"])
    return args


def _is_write_tool(tool: dict[str, Any]) -> bool:
    name = str(tool.get("name") or "").lower()
    return any(word in name for word in WRITE_WORDS)


def _find_tools(
    tools: list[dict[str, Any]],
    preferred: tuple[str, ...],
    hints: tuple[str, ...],
) -> list[dict[str, Any]]:
    def norm(name: str) -> str:
        return name.lower().split("__")[-1]

    by_name = {norm(str(tool.get("name") or "")): tool for tool in tools}
    ordered: list[dict[str, Any]] = []
    for name in preferred:
        tool = by_name.get(name.lower())
        if tool and not _is_write_tool(tool):
            ordered.append(tool)
    for tool in tools:
        if tool in ordered or _is_write_tool(tool):
            continue
        text = f"{tool.get('name', '')} {tool.get('description', '')}".lower()
        if any(hint.lower() in text for hint in hints):
            ordered.append(tool)
    # Prefer read/search/list tools first.
    def rank(tool: dict[str, Any]) -> int:
        name = str(tool.get("name") or "").lower()
        if any(word in name for word in ("list", "search", "query", "get")):
            return 0
        return 1

    return sorted(ordered, key=rank)


def _call_for_records(
    db: Session, plugin_id: str, tools: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], str | None, list[str]]:
    errors: list[str] = []
    for tool in tools[:4]:
        args = _build_arguments(tool)
        if args is None:
            errors.append(f"{tool['name']}：缺少必填参数，无法自动调用")
            continue
        try:
            result = mcp_oauth.call_tool(db, plugin_id, str(tool["name"]), args)
            payload = mcp_oauth.decode_tool_result(result)
        except Exception as exc:
            errors.append(f"{tool['name']}：{str(exc)[:200]}")
            continue
        records = _extract_records(payload)
        if records:
            return records[:200], str(tool["name"]), errors
        errors.append(f"{tool['name']}：未返回列表数据")
    return [], None, errors


def _evidence(value: Any, source: str, confidence: float = 0.85) -> dict[str, Any]:
    if value in (None, "", [], {}):
        return {"value": None, "evidence": None, "confidence": 0}
    return {"value": value, "evidence": source[:160], "confidence": confidence}


def _sync_jobs(
    db: Session, plugin_id: str, records: list[dict[str, Any]]
) -> dict[str, int]:
    existing: dict[str, JobRequirement] = {}
    for job in db.query(JobRequirement).all():
        data = job.structured_json or {}
        if data.get("source") == plugin_id and data.get("external_id"):
            existing[str(data["external_id"])] = job
    created = 0
    updated = 0
    for index, record in enumerate(records):
        title = _text(_lookup(record, JOB_TITLE_KEYS)) or f"ATS 职位 {index + 1}"
        external_id = _text(_lookup(record, JOB_ID_KEYS)) or title
        department = _text(_lookup(record, JOB_DEPT_KEYS)) or None
        city = _text(_lookup(record, JOB_CITY_KEYS)) or None
        status = _normalize_status(_lookup(record, JOB_STATUS_KEYS))
        jd_text = _text(_lookup(record, JOB_JD_KEYS))
        must_have = _list_items(_lookup(record, JOB_REQUIREMENT_KEYS))
        responsibilities = _list_items(_lookup(record, JOB_RESP_KEYS))
        core = _list_items(_lookup(record, JOB_CORE_KEYS))
        bonus = _list_items(_lookup(record, JOB_BONUS_KEYS))
        headcount_raw = _lookup(record, JOB_HEADCOUNT_KEYS)
        headcount: int | None = None
        match = re.search(r"\d+", _text(headcount_raw))
        if match:
            headcount = int(match.group(0))
        if not jd_text:
            jd_text = "\n".join(item for item in [*responsibilities, *must_have, *core] if item)
        structured = {
            "position": title,
            "must_have": must_have,
            "core_requirements": core or must_have,
            "bonus": bonus,
            "responsibilities": responsibilities,
            "source": plugin_id,
            "external_id": external_id,
        }
        if headcount:
            structured["headcount"] = headcount
        job = existing.get(external_id)
        if job is None:
            job = JobRequirement(
                title=title,
                business_unit=department,
                city=city,
                status=status,
                raw_jd=jd_text,
                structured_json=structured,
            )
            db.add(job)
            created += 1
        else:
            job.title = title
            job.business_unit = department
            job.city = city
            job.status = status
            job.raw_jd = jd_text or job.raw_jd
            job.structured_json = {**(job.structured_json or {}), **structured}
            updated += 1
        existing[external_id] = job
    return {"jobs_created": created, "jobs_updated": updated}


def _sync_candidates(
    db: Session, plugin_id: str, records: list[dict[str, Any]]
) -> dict[str, int]:
    imported: set[str] = set()
    for doc in db.query(ResumeDocument).all():
        data = doc.structured_json or {}
        if data.get("source") == plugin_id and data.get("external_id"):
            imported.add(str(data["external_id"]))
    created = 0
    skipped = 0
    for index, record in enumerate(records):
        external_id = _text(_lookup(record, CANDIDATE_ID_KEYS)) or f"row-{index + 1}"
        if external_id in imported:
            skipped += 1
            continue
        name = _text(_lookup(record, CANDIDATE_NAME_KEYS)) or None
        phone = normalize_phone(_text(_lookup(record, CANDIDATE_PHONE_KEYS))) or None
        email = _text(_lookup(record, CANDIDATE_EMAIL_KEYS)).lower() or None
        degree = _text(_lookup(record, CANDIDATE_DEGREE_KEYS)) or None
        school = _text(_lookup(record, CANDIDATE_SCHOOL_KEYS)) or None
        major = _text(_lookup(record, CANDIDATE_MAJOR_KEYS)) or None
        years_text = _text(_lookup(record, CANDIDATE_YEARS_KEYS))
        years_match = re.search(r"\d+(?:\.\d+)?", years_text)
        years = float(years_match.group(0)) if years_match else None
        skills = _list_items(_lookup(record, CANDIDATE_SKILLS_KEYS))
        raw_text = _text(_lookup(record, CANDIDATE_TEXT_KEYS))

        candidate = None
        if phone:
            candidate = db.query(Candidate).filter(Candidate.phone == phone).first()
        if candidate is None and email:
            candidate = db.query(Candidate).filter(Candidate.email == email).first()
        if candidate is None:
            candidate = Candidate(name=name or "ATS 候选人", phone=phone, email=email)
            db.add(candidate)
            db.flush()
        else:
            if not candidate.name and name:
                candidate.name = name
            if not candidate.phone and phone:
                candidate.phone = phone
            if not candidate.email and email:
                candidate.email = email

        record_preview = json.dumps(record, ensure_ascii=False)[:1200]
        markdown_lines = [
            f"# {name or 'ATS 候选人'}",
            "",
            f"- 来源：{plugin_id} 插件（外部 ID：{external_id}）",
            f"- 电话：{phone or '未提供'}",
            f"- 邮箱：{email or '未提供'}",
        ]
        if degree:
            markdown_lines.append(f"- 学历：{degree}")
        if school:
            markdown_lines.append(f"- 学校：{school}")
        if major:
            markdown_lines.append(f"- 专业：{major}")
        if years is not None:
            markdown_lines.append(f"- 工作年限：{years} 年")
        if skills:
            markdown_lines.append(f"- 技能：{'、'.join(skills)}")
        if raw_text:
            markdown_lines.extend(["", "## 简历摘要", raw_text[:4000]])
        markdown_lines.extend(["", "## ATS 原始记录", "```json", record_preview, "```"])
        markdown = "\n".join(markdown_lines) + "\n"
        structured = {
            "name": _evidence(name, f"{plugin_id} ATS 候选人"),
            "phone": _evidence(phone, f"{plugin_id} ATS"),
            "email": _evidence(email, f"{plugin_id} ATS"),
            "degree": _evidence(degree, f"{plugin_id} ATS"),
            "school": _evidence(school, f"{plugin_id} ATS"),
            "major": _evidence(major, f"{plugin_id} ATS"),
            "years_experience": _evidence(years, f"{plugin_id} ATS"),
            "skills": [_evidence(skill, f"{plugin_id} ATS") for skill in skills],
            "work_experiences": [],
            "projects": [],
            "candidate_summary": _evidence(
                raw_text[:200] if raw_text else f"来自 {plugin_id} 的候选人",
                f"{plugin_id} ATS",
            ),
            "source": plugin_id,
            "external_id": external_id,
        }
        digest = hashlib.sha256(markdown.encode("utf-8")).hexdigest()
        doc = ResumeDocument(
            candidate_id=candidate.id,
            filename=f"{plugin_id}-candidate-{external_id}.txt",
            sha256=digest,
            mime="text/plain",
            markdown_text=markdown,
            structured_json=structured,
            status="parsed",
            parser_version="ats-mcp",
        )
        db.add(doc)
        imported.add(external_id)
        created += 1
    return {"candidates_created": created, "candidates_skipped": skipped}


PREFERRED_TOOLS: dict[str, dict[str, tuple[str, ...]]] = {
    "moka": {
        "jobs": ("search_jobs",),
        "candidates": ("list_my_assigned_candidates", "list_pipeline_candidates"),
    },
    "beisen": {
        "jobs": (),
        "candidates": (),
    },
}


def sync_plugin_data(db: Session, plugin_id: str) -> dict[str, Any]:
    tools = mcp_oauth.list_tool_schemas(db, plugin_id)
    if not tools:
        raise ValueError("授权账号未返回任何可用 MCP 工具，请确认账号权限")
    job_tools = _find_tools(
        tools, PREFERRED_TOOLS.get(plugin_id, {}).get("jobs", ()), JOB_HINTS
    )
    candidate_tools = _find_tools(
        tools,
        PREFERRED_TOOLS.get(plugin_id, {}).get("candidates", ()),
        CANDIDATE_HINTS,
    )
    errors: list[str] = []
    tools_used: list[str] = []
    job_records, job_tool, job_errors = _call_for_records(db, plugin_id, job_tools)
    errors.extend(job_errors[:3])
    if job_tool:
        tools_used.append(job_tool)
    candidate_records, candidate_tool, candidate_errors = _call_for_records(
        db, plugin_id, candidate_tools
    )
    errors.extend(candidate_errors[:3])
    if candidate_tool:
        tools_used.append(candidate_tool)

    summary: dict[str, Any] = {
        "plugin": plugin_id,
        "tool_count": len(tools),
        "tools_used": tools_used,
        "jobs_created": 0,
        "jobs_updated": 0,
        "candidates_created": 0,
        "candidates_skipped": 0,
        "errors": errors,
    }
    if not job_records and not candidate_records:
        message = "；".join(errors) or "未查询到职位或候选人数据"
        raise ValueError(f"{plugin_id} 同步失败：{message}")
    if job_records:
        summary.update(_sync_jobs(db, plugin_id, job_records))
    if candidate_records:
        summary.update(_sync_candidates(db, plugin_id, candidate_records))
    db.commit()
    return summary

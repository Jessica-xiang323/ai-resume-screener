"""HTTP API routes for resumes, config, jobs, runs, reviews, and connectors."""

from __future__ import annotations

import html
from datetime import datetime
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import credentials
from app.core.config import PROVIDER_ENV_KEYS, settings
from app.db import SessionLocal, get_db
from app.plugins import registry as plugin_registry
from app.services.llm import chat_json
from app.models import (
    Candidate,
    ConfigVersion,
    Evaluation,
    ImportJob,
    JobRequirement,
    KnowledgeAsset,
    ResumeDocument,
    ScreeningRun,
    SyncOutbox,
    TalentPoolEntry,
)
from app.services import config_store, connectors, feishu, screening
from app.services.matcher import parse_jd
from app.services.resumes import ingest_resume

router = APIRouter()


MAX_RESUME_BYTES = 10 * 1024 * 1024
MAX_PASTE_CHARS = 200_000


class PasteResumeIn(BaseModel):
    name: str = Field(default="粘贴简历", min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=MAX_PASTE_CHARS)


class JobIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    business_unit: str | None = None
    city: str | None = None
    status: str = "open"
    raw_jd: str = ""
    structured_json: dict[str, Any] = Field(default_factory=dict)
    business_context: str | None = None
    hiring_preferences: str | None = None
    internal_notes: str | None = None
    config_overrides: dict[str, Any] = Field(default_factory=dict)


class JobUpdateIn(BaseModel):
    title: str | None = None
    business_unit: str | None = None
    city: str | None = None
    status: str | None = None
    raw_jd: str | None = None
    structured_json: dict[str, Any] | None = None
    business_context: str | None = None
    hiring_preferences: str | None = None
    internal_notes: str | None = None
    config_overrides: dict[str, Any] | None = None


class ParseJdIn(BaseModel):
    raw_jd: str


class KnowledgeIn(BaseModel):
    kind: str = "document"
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1)


class ConfigDraftIn(BaseModel):
    data: dict[str, Any]
    note: str = ""


class ConfigPublishIn(BaseModel):
    note: str = ""


class ReviewIn(BaseModel):
    action: str
    note: str | None = None


class BitableIn(BaseModel):
    name: str = "AI 简历初筛"


class PluginActionIn(BaseModel):
    payload: dict[str, Any] = Field(default_factory=dict)


class LlmKeyIn(BaseModel):
    provider: str
    api_key: str


class LlmTestIn(BaseModel):
    provider: str | None = None
    model: str | None = None
    base_url: str | None = None


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _doc_out(doc: ResumeDocument) -> dict[str, Any]:
    return {
        "id": doc.id,
        "candidate_id": doc.candidate_id,
        "filename": doc.filename,
        "sha256": doc.sha256,
        "mime": doc.mime,
        "markdown_text": doc.markdown_text,
        "structured_json": doc.structured_json,
        "status": doc.status,
        "parser_version": doc.parser_version,
        "created_at": _iso(doc.created_at),
    }


def _job_out(job: JobRequirement) -> dict[str, Any]:
    return {
        "id": job.id,
        "title": job.title,
        "business_unit": job.business_unit,
        "city": job.city,
        "status": job.status,
        "raw_jd": job.raw_jd,
        "structured_json": job.structured_json,
        "business_context": job.business_context,
        "hiring_preferences": job.hiring_preferences,
        "internal_notes": job.internal_notes,
        "config_overrides": job.config_overrides,
        "created_at": _iso(job.created_at),
        "updated_at": _iso(job.updated_at),
    }


def _config_out(version: ConfigVersion | None) -> dict[str, Any] | None:
    if version is None:
        return None
    return {
        "id": version.id,
        "version": version.version,
        "status": version.status,
        "data": version.data,
        "note": version.note,
        "created_at": _iso(version.created_at),
        "published_at": _iso(version.published_at),
    }


def _run_out(run: ScreeningRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "job_id": run.job_id,
        "config_version_id": run.config_version_id,
        "status": run.status,
        "stats": run.stats or {},
        "error": run.error,
        "created_at": _iso(run.created_at),
        "started_at": _iso(run.started_at),
        "finished_at": _iso(run.finished_at),
    }


def _eval_out(ev: Evaluation) -> dict[str, Any]:
    return {
        "id": ev.id,
        "run_id": ev.run_id,
        "job_id": ev.job_id,
        "candidate_id": ev.candidate_id,
        "resume_document_id": ev.resume_document_id,
        "ai_decision": ev.ai_decision,
        "review_status": ev.review_status,
        "hard_result": ev.hard_result,
        "soft_result": ev.soft_result,
        "quality_result": ev.quality_result,
        "tags": ev.tags,
        "match_score": ev.match_score,
        "quality_score": ev.quality_score,
        "followups": ev.followups,
        "review_note": ev.review_note,
        "created_at": _iso(ev.created_at),
        "updated_at": _iso(ev.updated_at),
    }


def _eval_with_context(db: Session, ev: Evaluation) -> dict[str, Any]:
    candidate = db.get(Candidate, ev.candidate_id)
    job = db.get(JobRequirement, ev.job_id)
    return {
        **_eval_out(ev),
        "candidate": (
            {
                "id": candidate.id,
                "name": candidate.name,
                "phone": candidate.phone,
                "email": candidate.email,
            }
            if candidate
            else None
        ),
        "job_title": job.title if job else None,
    }


def _execute_run_task(run_id: int) -> None:
    db = SessionLocal()
    try:
        screening.execute_run(db, run_id)
    finally:
        db.close()


def _import_job_out(job: ImportJob) -> dict[str, Any]:
    return {
        "id": job.id,
        "filename": job.filename,
        "status": job.status,
        "error": job.error,
        "duplicate": job.duplicate,
        "document_id": job.document_id,
        "candidate_id": job.candidate_id,
        "created_at": _iso(job.created_at),
        "updated_at": _iso(job.updated_at),
    }


def _process_import_job(job_id: int, data: bytes) -> None:
    db = SessionLocal()
    try:
        job = db.get(ImportJob, job_id)
        if job is None:
            return
        job.status = "processing"
        db.commit()
        try:
            result = ingest_resume(db, job.filename, data, job.mime)
            job = db.get(ImportJob, job_id)
            if job is None:
                return
            job.status = "completed"
            job.duplicate = bool(result.get("duplicate"))
            job.document_id = int(result["document_id"])
            job.candidate_id = int(result["candidate_id"])
            job.error = None
        except Exception as exc:
            db.rollback()
            job = db.get(ImportJob, job_id)
            if job is not None:
                job.status = "failed"
                job.error = str(exc)[:1000]
        db.commit()
    finally:
        db.close()


def _data_sources(db: Session) -> dict[str, Any]:
    published = config_store.get_published(db) or config_store.ensure_seed(db)
    return published.data.get("data_sources") or {}


def _require_source_enabled(db: Session, key: str, label: str) -> None:
    if not bool(_data_sources(db).get(key, True)):
        raise HTTPException(status_code=400, detail=f"{label}已在设置中关闭")


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db)) -> dict[str, Any]:
    return {
        "candidates": db.query(Candidate).count(),
        "jobs": db.query(JobRequirement).count(),
        "resumes": db.query(ResumeDocument).count(),
        "pending_review": db.query(Evaluation).filter(Evaluation.review_status == "pending").count(),
        "active_runs": db.query(ScreeningRun)
        .filter(ScreeningRun.status.in_(["pending", "running"]))
        .count(),
        "talent_pool": db.query(TalentPoolEntry).count(),
        "synced_feishu": db.query(SyncOutbox).filter(SyncOutbox.status == "synced").count(),
    }


# ---------------- resumes ----------------


@router.post("/resumes/upload")
async def upload_resumes(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    _require_source_enabled(db, "upload", "本地简历导入")
    prepared: list[tuple[str, str | None, bytes]] = []
    for upload in files:
        filename = upload.filename or "resume.txt"
        data = await upload.read()
        if not data:
            raise HTTPException(status_code=400, detail=f"文件为空：{filename}")
        if len(data) > MAX_RESUME_BYTES:
            raise HTTPException(status_code=413, detail=f"文件过大（上限 10MB）：{filename}")
        prepared.append((filename, upload.content_type, data))
    jobs: list[dict[str, Any]] = []
    for filename, content_type, data in prepared:
        job = ImportJob(filename=filename, mime=content_type, status="pending")
        db.add(job)
        db.commit()
        db.refresh(job)
        background_tasks.add_task(_process_import_job, job.id, data)
        jobs.append(_import_job_out(job))
    return {"jobs": jobs}


@router.get("/imports")
def list_import_jobs(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    jobs = db.query(ImportJob).order_by(ImportJob.id.desc()).limit(50).all()
    return [_import_job_out(job) for job in jobs]


@router.post("/resumes/paste")
def paste_resume(payload: PasteResumeIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    _require_source_enabled(db, "upload", "本地简历导入")
    try:
        result = ingest_resume(
            db, f"{payload.name}.txt", payload.content.encode("utf-8"), "text/plain"
        )
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"ok": True, **result}


@router.get("/resumes")
def list_resumes(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    documents = db.query(ResumeDocument).order_by(ResumeDocument.id.desc()).all()
    items = []
    for doc in documents:
        candidate = db.get(Candidate, doc.candidate_id)
        items.append(
            {
                "id": doc.id,
                "candidate_id": doc.candidate_id,
                "candidate_name": candidate.name if candidate else None,
                "filename": doc.filename,
                "status": doc.status,
                "parser_version": doc.parser_version,
                "created_at": _iso(doc.created_at),
                "structured_json": doc.structured_json,
            }
        )
    return items


@router.get("/resumes/{document_id}")
def get_resume(document_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    doc = db.get(ResumeDocument, document_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="简历不存在")
    return _doc_out(doc)


# ---------------- config ----------------


@router.get("/config")
def get_config(db: Session = Depends(get_db)) -> dict[str, Any]:
    published = config_store.ensure_seed(db)
    draft = config_store.get_draft(db)
    effective = (draft.data if draft else published.data).get("llm") or {}
    provider = str(effective.get("provider") or "zhipu")
    return {
        "draft": _config_out(draft),
        "published": _config_out(published),
        "versions": [_config_out(v) for v in config_store.list_versions(db)],
        "audits": [
            {
                "id": audit.id,
                "action": audit.action,
                "config_version_id": audit.config_version_id,
                "detail": audit.detail,
                "created_at": _iso(audit.created_at),
            }
            for audit in config_store.list_audits(db)
        ],
        "llm": {
            "api_key_configured": bool(settings.resolve_llm_api_key(provider)),
            "provider": provider,
            "api_keys": settings.provider_api_key_status(),
            "model": str(effective.get("model") or settings.llm_model),
            "base_url": str(effective.get("base_url") or settings.llm_base_url),
        },
    }


@router.put("/config/draft")
def save_config_draft(payload: ConfigDraftIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        draft = config_store.save_draft(db, payload.data, payload.note)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"draft": _config_out(draft)}


@router.post("/config/publish")
def publish_config(payload: ConfigPublishIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        published = config_store.publish_draft(db, payload.note)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"published": _config_out(published)}


@router.post("/config/rollback/{version_id}")
def rollback_config(version_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    try:
        published = config_store.rollback_to(db, version_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"published": _config_out(published)}


# ---------------- jobs ----------------


@router.get("/jobs")
def list_jobs(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return [
        _job_out(job)
        for job in db.query(JobRequirement).order_by(JobRequirement.id.desc()).all()
    ]


@router.post("/jobs")
def create_job(payload: JobIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    job = JobRequirement(**payload.model_dump())
    db.add(job)
    db.commit()
    db.refresh(job)
    return _job_out(job)


@router.get("/jobs/{job_id}")
def get_job(job_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    job = db.get(JobRequirement, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="岗位需求不存在")
    return _job_out(job)


@router.put("/jobs/{job_id}")
def update_job(
    job_id: int, payload: JobUpdateIn, db: Session = Depends(get_db)
) -> dict[str, Any]:
    job = db.get(JobRequirement, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="岗位需求不存在")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(job, key, value)
    db.commit()
    db.refresh(job)
    return _job_out(job)


@router.post("/jobs/parse-jd")
def parse_job_jd(payload: ParseJdIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    published = config_store.ensure_seed(db)
    draft = config_store.get_draft(db)
    effective = draft.data if draft else published.data
    llm_config = effective.get("llm") if isinstance(effective.get("llm"), dict) else None
    try:
        return parse_jd(payload.raw_jd, llm_config=llm_config)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/jobs/{job_id}/knowledge")
def add_knowledge(
    job_id: int, payload: KnowledgeIn, db: Session = Depends(get_db)
) -> dict[str, Any]:
    job = db.get(JobRequirement, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="岗位需求不存在")
    latest = (
        db.query(KnowledgeAsset)
        .filter_by(job_id=job_id, title=payload.title)
        .order_by(KnowledgeAsset.version.desc())
        .first()
    )
    asset = KnowledgeAsset(
        job_id=job_id,
        kind=payload.kind,
        title=payload.title,
        content=payload.content,
        version=(latest.version + 1) if latest else 1,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return {
        "id": asset.id,
        "job_id": asset.job_id,
        "kind": asset.kind,
        "title": asset.title,
        "content": asset.content,
        "version": asset.version,
        "created_at": _iso(asset.created_at),
    }


@router.get("/jobs/{job_id}/knowledge")
def list_knowledge(job_id: int, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    assets = (
        db.query(KnowledgeAsset)
        .filter_by(job_id=job_id)
        .order_by(KnowledgeAsset.id.desc())
        .all()
    )
    return [
        {
            "id": asset.id,
            "job_id": asset.job_id,
            "kind": asset.kind,
            "title": asset.title,
            "content": asset.content,
            "version": asset.version,
            "created_at": _iso(asset.created_at),
        }
        for asset in assets
    ]


# ---------------- runs & evaluations ----------------


@router.post("/jobs/{job_id}/runs")
def create_run(
    job_id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_db)
) -> dict[str, Any]:
    job = db.get(JobRequirement, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="岗位需求不存在")
    run = screening.create_run(db, job)
    background_tasks.add_task(_execute_run_task, run.id)
    return _run_out(run)


@router.get("/runs")
def list_runs(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return [
        _run_out(run)
        for run in db.query(ScreeningRun).order_by(ScreeningRun.id.desc()).all()
    ]


@router.get("/runs/{run_id}")
def get_run(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    run = db.get(ScreeningRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="筛选任务不存在")
    evaluations = (
        db.query(Evaluation).filter(Evaluation.run_id == run_id).order_by(Evaluation.id).all()
    )
    return {
        **_run_out(run),
        "evaluations": [_eval_with_context(db, ev) for ev in evaluations],
    }


@router.get("/evaluations")
def list_evaluations(
    run_id: int | None = None,
    job_id: int | None = None,
    review_status: str | None = None,
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    query = db.query(Evaluation)
    if run_id is not None:
        query = query.filter(Evaluation.run_id == run_id)
    if job_id is not None:
        query = query.filter(Evaluation.job_id == job_id)
    if review_status:
        query = query.filter(Evaluation.review_status == review_status)
    items = query.order_by(Evaluation.id.desc()).all()
    return [_eval_with_context(db, ev) for ev in items]


@router.get("/evaluations/{evaluation_id}")
def get_evaluation(evaluation_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    ev = db.get(Evaluation, evaluation_id)
    if ev is None:
        raise HTTPException(status_code=404, detail="评估记录不存在")
    return _eval_with_context(db, ev)


@router.post("/evaluations/{evaluation_id}/review")
def review_evaluation(
    evaluation_id: int, payload: ReviewIn, db: Session = Depends(get_db)
) -> dict[str, Any]:
    ev = db.get(Evaluation, evaluation_id)
    if ev is None:
        raise HTTPException(status_code=404, detail="评估记录不存在")
    try:
        screening.review_evaluation(db, ev, payload.action, payload.note)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if bool(_data_sources(db).get("feishu", True)):
        try:
            sync_summary = feishu.sync_evaluation(db, ev.id)
        except Exception as exc:
            sync_summary = {"error": str(exc)}
    else:
        sync_summary = {
            "processed": 0,
            "synced": 0,
            "failed": 0,
            "skipped": 0,
            "disabled": True,
        }
    return {"evaluation": _eval_with_context(db, ev), "sync": sync_summary}


# ---------------- candidates ----------------


@router.get("/candidates")
def list_candidates(
    view: str = "all",
    job_id: int | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    query = db.query(Evaluation)
    if job_id is not None:
        query = query.filter(Evaluation.job_id == job_id)
    latest_by_candidate: dict[int, Evaluation] = {}
    for ev in query.order_by(Evaluation.created_at.desc(), Evaluation.id.desc()).all():
        latest_by_candidate.setdefault(ev.candidate_id, ev)

    candidates = db.query(Candidate).order_by(Candidate.created_at.desc()).all()
    items: list[dict[str, Any]] = []
    for candidate in candidates:
        ev = latest_by_candidate.get(candidate.id)
        if job_id is not None and ev is None:
            continue
        if view == "review":
            if ev is None or ev.review_status != "pending":
                continue
        elif view == "passed":
            if ev is None or not (
                ev.review_status == "approved"
                or (ev.review_status == "pending" and ev.ai_decision == "passed")
            ):
                continue
        elif view == "talent_pool":
            if ev is None or not (
                ev.review_status == "talent_pool"
                or (ev.review_status == "pending" and ev.ai_decision == "talent_pool")
            ):
                continue
        doc_count = db.query(ResumeDocument).filter_by(candidate_id=candidate.id).count()
        items.append(
            {
                "id": candidate.id,
                "name": candidate.name,
                "phone": candidate.phone,
                "email": candidate.email,
                "document_count": doc_count,
                "latest_evaluation": _eval_out(ev) if ev else None,
            }
        )
    return {"items": items}


@router.get("/candidates/{candidate_id}")
def get_candidate(candidate_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    candidate = db.get(Candidate, candidate_id)
    if candidate is None:
        raise HTTPException(status_code=404, detail="候选人不存在")
    documents = list(candidate.documents)
    documents.sort(key=lambda d: (d.created_at, d.id), reverse=True)
    evaluations = (
        db.query(Evaluation)
        .filter(Evaluation.candidate_id == candidate_id)
        .order_by(Evaluation.id.desc())
        .all()
    )
    return {
        "id": candidate.id,
        "name": candidate.name,
        "phone": candidate.phone,
        "email": candidate.email,
        "documents": [_doc_out(d) for d in documents],
        "evaluations": [_eval_with_context(db, ev) for ev in evaluations],
    }


# ---------------- feishu & connectors ----------------


@router.get("/feishu/status")
def feishu_status(db: Session = Depends(get_db)) -> dict[str, Any]:
    status = feishu.get_status()
    state = feishu.get_connector_state(db)
    return {
        **status,
        "connector_status": state.status if state else "not_configured",
        "meta": (state.meta if state else {}) or {},
    }


@router.post("/feishu/init")
def feishu_init() -> dict[str, Any]:
    try:
        return feishu.start_config_init()
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/feishu/auth/start")
def feishu_auth_start() -> dict[str, Any]:
    try:
        return feishu.start_login()
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/feishu/bitable")
def feishu_bitable(payload: BitableIn, db: Session = Depends(get_db)) -> dict[str, Any]:
    _require_source_enabled(db, "feishu", "飞书同步")
    try:
        return feishu.create_bitable(db, payload.name)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/feishu/sync")
def feishu_sync(db: Session = Depends(get_db)) -> dict[str, Any]:
    if not bool(_data_sources(db).get("feishu", True)):
        return {
            "processed": 0,
            "synced": 0,
            "failed": 0,
            "skipped": 0,
            "disabled": True,
        }
    return feishu.sync_pending(db)


@router.get("/feishu/outbox")
def feishu_outbox(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.query(SyncOutbox).order_by(SyncOutbox.id.desc()).limit(50).all()
    return [
        {
            "id": item.id,
            "evaluation_id": item.evaluation_id,
            "candidate_id": item.candidate_id,
            "job_id": item.job_id,
            "target_table": item.target_table,
            "status": item.status,
            "attempts": item.attempts,
            "last_error": item.last_error,
            "external_record_id": item.external_record_id,
            "updated_at": _iso(item.updated_at),
        }
        for item in items
    ]


@router.get("/connectors")
def list_connectors(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return connectors.list_connectors(db)


# ---------------- plugins ----------------


@router.put("/llm/key")
def save_llm_key(payload: LlmKeyIn) -> dict[str, Any]:
    provider = payload.provider.strip().lower()
    if provider not in PROVIDER_ENV_KEYS:
        raise HTTPException(status_code=400, detail="不支持的模型厂商")
    api_key = payload.api_key.strip()
    if not api_key:
        raise HTTPException(status_code=400, detail="API Key 不能为空")
    credentials.set_api_key(provider, api_key)
    return {"ok": True, "provider": provider, "configured": True}


@router.delete("/llm/key/{provider}")
def remove_llm_key(provider: str) -> dict[str, Any]:
    name = provider.strip().lower()
    if name not in PROVIDER_ENV_KEYS:
        raise HTTPException(status_code=400, detail="不支持的模型厂商")
    credentials.delete_api_key(name)
    return {"ok": True, "provider": name, "configured": False}


@router.post("/llm/test")
def test_llm_connection(
    db: Session = Depends(get_db), payload: LlmTestIn | None = None
) -> dict[str, Any]:
    published = config_store.ensure_seed(db)
    draft = config_store.get_draft(db)
    config = draft.data if draft else published.data
    llm_config = dict(config.get("llm") or {})
    if payload is not None:
        for field in ("provider", "model", "base_url"):
            value = getattr(payload, field)
            if value and value.strip():
                llm_config[field] = value.strip()
    try:
        result = chat_json(
            "You are a connection health check. Reply with JSON only.",
            'Return {"ok": true}.',
            llm_config=llm_config,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)[:500]) from exc
    return {
        "ok": True,
        "provider": llm_config.get("provider"),
        "model": llm_config.get("model"),
        "result": result,
    }



@router.get("/plugins")
def list_plugins(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return plugin_registry.list_plugins(db)


def _oauth_html(title: str, message: str, ok: bool) -> str:
    color = "#1d8338" if ok else "#c9140c"
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title></head>
<body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;background:#f5f5f7;display:flex;align-items:center;justify-content:center;min-height:100vh">
<div style="background:#fff;border:1px solid #e5e5ea;border-radius:12px;padding:28px 32px;max-width:420px;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.06)">
<h2 style="margin:0 0 8px;font-size:18px;color:{color}">{html.escape(title)}</h2>
<p style="margin:0;color:#515154;font-size:13px;line-height:1.6">{html.escape(message)}</p>
</div></body></html>"""


@router.get("/plugins/{plugin_id}/oauth/callback", response_class=HTMLResponse)
def plugin_oauth_callback(
    plugin_id: str,
    code: str = "",
    state: str = "",
    error: str = "",
    error_description: str = "",
    db: Session = Depends(get_db),
) -> HTMLResponse:
    if error:
        message = error_description or error
        return HTMLResponse(_oauth_html("授权失败", message, False), status_code=400)
    try:
        plugin_registry.handle_oauth_callback(db, plugin_id, code, state)
    except Exception as exc:
        return HTMLResponse(
            _oauth_html("授权失败", str(exc)[:300], False), status_code=400
        )
    return HTMLResponse(
        _oauth_html("授权成功", "已完成连接，请关闭此页面并返回设置页。", True)
    )


@router.post("/plugins/{plugin_id}/actions/{action}")
def run_plugin_action(
    plugin_id: str,
    action: str,
    db: Session = Depends(get_db),
    body: PluginActionIn | None = None,
) -> dict[str, Any]:
    try:
        return plugin_registry.run_action(db, plugin_id, action, body.payload if body else {})
    except plugin_registry.PluginNotFound as exc:
        raise HTTPException(status_code=404, detail="插件不存在") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)[:500]) from exc

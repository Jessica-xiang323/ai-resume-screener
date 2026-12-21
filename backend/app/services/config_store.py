"""Versioned configuration store: draft -> publish -> snapshot -> rollback."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import ConfigAudit, ConfigVersion, utcnow

DEFAULT_CONFIG: dict[str, Any] = {
    "hard_filters": {
        "groups": [
            {
                "logic": "and",
                "conditions": [
                    {
                        "field": "degree",
                        "operator": "in",
                        "values": ["本科", "硕士", "博士"],
                        "label": "学历层次",
                        "enabled": True,
                    },
                    {
                        "field": "age",
                        "operator": "lte",
                        "value": 35,
                        "label": "年龄上限",
                        "enabled": False,
                    },
                ],
            }
        ]
    },
    "soft_weights": [
        {"key": "work_experience", "label": "工作经历契合度", "weight": 35},
        {"key": "project_experience", "label": "项目经验", "weight": 25},
        {"key": "skills", "label": "技能匹配", "weight": 25},
        {"key": "industry_relevance", "label": "行业/业务相关性", "weight": 15},
    ],
    "match_threshold": 60,
    "quality_rubric": [
        {"key": "achievement", "label": "成果与影响力", "weight": 30},
        {"key": "depth", "label": "专业深度", "weight": 25},
        {"key": "ownership", "label": "主动性与 ownership", "weight": 20},
        {"key": "learning", "label": "学习与成长", "weight": 15},
        {"key": "clarity", "label": "表达与结构化", "weight": 10},
    ],
    "quality_threshold": 70,
    "talent_pool": {"min_quality": 70, "max_match": 60},
    "tags": {
        "dimensions": [
            {
                "key": "role_direction",
                "label": "岗位方向",
                "values": [
                    {"value": "开发", "description": "工程研发/后端/前端等开发方向"},
                    {"value": "算法", "description": "算法/机器学习/数据科学方向"},
                    {"value": "售前", "description": "售前解决方案/技术支持方向"},
                    {"value": "产品", "description": "产品经理/产品运营方向"},
                    {"value": "AI 产品", "description": "AI 产品经理/大模型产品方向"},
                    {"value": "测试", "description": "测试开发/质量保障方向"},
                    {"value": "运维", "description": "运维/DevOps/SRE 方向"},
                ],
            },
            {
                "key": "seniority",
                "label": "资历层级",
                "values": [
                    {"value": "实习", "description": "在校实习/实习经历为主"},
                    {"value": "校招", "description": "应届毕业生"},
                    {"value": "初级", "description": "1-3 年经验"},
                    {"value": "中级", "description": "3-5 年经验"},
                    {"value": "高级", "description": "5 年以上经验或高级岗位"},
                ],
            },
            {
                "key": "industry",
                "label": "行业领域",
                "values": [
                    {"value": "互联网", "description": ""},
                    {"value": "人工智能", "description": ""},
                    {"value": "企业服务", "description": ""},
                    {"value": "金融", "description": ""},
                    {"value": "制造业", "description": ""},
                    {"value": "其他", "description": ""},
                ],
            },
            {
                "key": "skills",
                "label": "核心技能",
                "values": [
                    {"value": "Python", "description": ""},
                    {"value": "Java", "description": ""},
                    {"value": "Go", "description": ""},
                    {"value": "前端", "description": ""},
                    {"value": "SQL", "description": ""},
                    {"value": "数据分析", "description": ""},
                    {"value": "大模型", "description": ""},
                    {"value": "产品设计", "description": ""},
                ],
            },
        ]
    },
    "llm": {
        "provider": "zhipu",
        "model": "glm-4-flash",
        "base_url": "https://open.bigmodel.cn/api/paas/v4/",
    },
    "field_mapping": {
        "feishu": {
            "name": "候选人",
            "phone": "电话",
            "email": "邮箱",
            "job_title": "来源岗位",
            "match_score": "匹配分",
            "quality_score": "质量分",
            "tags": "标签",
            "decision": "状态",
            "ai_decision": "AI建议",
        }
    },
    "data_sources": {
        "upload": True,
        "feishu": True,
        "moka": False,
        "beisen": False,
        "talent_pool": False,
    },
}

REQUIRED_KEYS = (
    "hard_filters",
    "soft_weights",
    "match_threshold",
    "quality_rubric",
    "quality_threshold",
    "talent_pool",
    "tags",
    "llm",
    "field_mapping",
    "data_sources",
)


def deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    """Recursively merge ``override`` into a deep copy of ``base``."""
    result = deepcopy(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = deep_merge(result[key], value)
        else:
            result[key] = deepcopy(value)
    return result


def _as_number(value: Any, label: str) -> float:
    try:
        return float(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{label} 必须是数字") from exc


def normalize_config(data: dict[str, Any]) -> dict[str, Any]:
    """Merge user config over defaults and validate/normalize its structure."""
    if not isinstance(data, dict):
        raise ValueError("配置必须是 JSON 对象")
    merged = deep_merge(DEFAULT_CONFIG, data)
    for key in REQUIRED_KEYS:
        if key not in merged:
            raise ValueError(f"配置缺少字段: {key}")
    for key in ("hard_filters", "tags", "llm", "field_mapping", "data_sources", "talent_pool"):
        if not isinstance(merged.get(key), dict):
            raise ValueError(f"{key} 必须是 JSON 对象")

    groups = merged["hard_filters"].get("groups", [])
    if not isinstance(groups, list):
        raise ValueError("hard_filters.groups 必须是数组")
    for group in groups:
        if not isinstance(group, dict) or not isinstance(group.get("conditions", []), list):
            raise ValueError("硬筛规则组格式不正确")
        for condition in group.get("conditions", []):
            if not isinstance(condition, dict) or not condition.get("field") or not condition.get("operator"):
                raise ValueError("硬筛条件必须包含 field 与 operator")

    for name in ("soft_weights", "quality_rubric"):
        items = merged[name]
        if not isinstance(items, list) or not items:
            raise ValueError(f"{name} 必须是非空数组")
        for item in items:
            if not isinstance(item, dict) or not item.get("key"):
                raise ValueError(f"{name} 条目必须包含 key")
            item["weight"] = _as_number(item.get("weight", 0), f"{name}.{item.get('key')}.weight")
            if item["weight"] <= 0:
                raise ValueError(f"权重必须大于 0: {item.get('key')}")

    merged["match_threshold"] = _as_number(merged.get("match_threshold"), "match_threshold")
    merged["quality_threshold"] = _as_number(merged.get("quality_threshold"), "quality_threshold")
    for key in ("min_quality", "max_match"):
        merged["talent_pool"][key] = _as_number(
            merged["talent_pool"].get(key), f"talent_pool.{key}"
        )

    if not isinstance(merged["tags"].get("dimensions"), list):
        raise ValueError("tags.dimensions 必须是数组")
    for dimension in merged["tags"]["dimensions"]:
        if not isinstance(dimension, dict) or not dimension.get("key"):
            raise ValueError("标签维度必须包含 key")
        values = dimension.get("values")
        if not isinstance(values, list):
            raise ValueError(f"标签维度 {dimension.get('key')} 必须包含 values 数组")
        normalized_values: list[dict[str, str]] = []
        for value in values:
            if isinstance(value, str):
                if value.strip():
                    normalized_values.append({"value": value.strip(), "description": ""})
            elif isinstance(value, dict) and isinstance(value.get("value"), str) and value["value"].strip():
                normalized_values.append(
                    {
                        "value": value["value"].strip(),
                        "description": str(value.get("description") or ""),
                    }
                )
            else:
                raise ValueError(
                    f"标签维度 {dimension.get('key')} 的值必须是字符串或 {{value, description}} 对象"
                )
        dimension["values"] = normalized_values

    llm = merged["llm"]
    for key in ("provider", "model", "base_url"):
        if not isinstance(llm.get(key), str) or not llm.get(key, "").strip():
            raise ValueError(f"llm.{key} 必须是非空字符串")

    for connector, fields in merged["field_mapping"].items():
        if not isinstance(fields, dict) or not all(
            isinstance(k, str) and isinstance(v, str) and v.strip() for k, v in fields.items()
        ):
            raise ValueError(f"field_mapping.{connector} 必须是字段名到列名的映射")

    for key, enabled in merged["data_sources"].items():
        if not isinstance(enabled, bool):
            raise ValueError(f"data_sources.{key} 必须是布尔值")
    return merged


def _audit(db: Session, action: str, version_id: int | None, detail: str = "") -> None:
    db.add(ConfigAudit(action=action, config_version_id=version_id, detail=detail))


def ensure_seed(db: Session) -> ConfigVersion:
    """Ensure at least one published config version exists and return it."""
    published = get_published(db)
    if published is not None:
        return published
    version = ConfigVersion(
        version=1,
        status="published",
        data=deepcopy(DEFAULT_CONFIG),
        note="系统默认种子配置",
        published_at=utcnow(),
    )
    db.add(version)
    db.flush()
    _audit(db, "seed_publish", version.id, "初始化种子配置 v1")
    db.commit()
    db.refresh(version)
    return version


def get_draft(db: Session) -> ConfigVersion | None:
    return (
        db.query(ConfigVersion)
        .filter(ConfigVersion.status == "draft")
        .order_by(ConfigVersion.version.desc())
        .first()
    )


def get_published(db: Session) -> ConfigVersion | None:
    return (
        db.query(ConfigVersion)
        .filter(ConfigVersion.status == "published")
        .order_by(ConfigVersion.version.desc())
        .first()
    )


def _next_version(db: Session) -> int:
    current = db.query(func.max(ConfigVersion.version)).scalar() or 0
    return int(current) + 1


def save_draft(db: Session, data: dict[str, Any], note: str = "") -> ConfigVersion:
    """Create or update the single pending draft."""
    normalized = normalize_config(data)
    draft = get_draft(db)
    if draft is None:
        draft = ConfigVersion(
            version=_next_version(db),
            status="draft",
            data=normalized,
            note=note[:500],
        )
        db.add(draft)
    else:
        draft.data = normalized
        draft.note = note[:500]
    db.flush()
    _audit(db, "save_draft", draft.id, note[:500])
    db.commit()
    db.refresh(draft)
    return draft


def publish_draft(db: Session, note: str = "") -> ConfigVersion:
    """Publish the current draft and archive any previous published version."""
    draft = get_draft(db)
    if draft is None:
        raise ValueError("当前没有可发布的草稿")
    for item in db.query(ConfigVersion).filter(ConfigVersion.status == "published").all():
        item.status = "archived"
    draft.status = "published"
    draft.published_at = utcnow()
    if note:
        draft.note = note[:500]
    db.flush()
    _audit(db, "publish", draft.id, note[:500])
    db.commit()
    db.refresh(draft)
    return draft


def rollback_to(db: Session, version_id: int) -> ConfigVersion:
    """Publish a copy of a historical version as a new version."""
    target = db.get(ConfigVersion, version_id)
    if target is None:
        raise ValueError("配置版本不存在")
    for item in db.query(ConfigVersion).filter(ConfigVersion.status == "published").all():
        item.status = "archived"
    draft = get_draft(db)
    if draft is not None:
        draft.status = "archived"
    version = ConfigVersion(
        version=_next_version(db),
        status="published",
        data=deepcopy(target.data),
        note=f"回滚自 v{target.version}",
        published_at=utcnow(),
    )
    db.add(version)
    db.flush()
    _audit(db, "rollback", version.id, f"回滚自 v{target.version}")
    db.commit()
    db.refresh(version)
    return version


def list_versions(db: Session) -> list[ConfigVersion]:
    return db.query(ConfigVersion).order_by(ConfigVersion.version.desc()).all()


def list_audits(db: Session, limit: int = 50) -> list[ConfigAudit]:
    return db.query(ConfigAudit).order_by(ConfigAudit.id.desc()).limit(limit).all()


def effective_config(published_data: dict[str, Any], overrides: dict[str, Any] | None) -> dict[str, Any]:
    """Merge job-specific overrides onto the published config."""
    return deep_merge(published_data, overrides or {})

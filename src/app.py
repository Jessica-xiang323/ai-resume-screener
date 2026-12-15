"""app.py - Streamlit 中文单页应用「AI 简历初筛助手」。

布局：
- 侧边栏：JD 输入（粘贴文本或上传 txt）
- 主区域两个模式：单个筛选（解析 + 打分 + 面试题）、批量筛选（多文件 + 导出 CSV）
- 用 st.session_state 缓存已解析结果，避免重复调用 API

启动命令：
    streamlit run src/app.py
"""

import hashlib
import sys
import time
from pathlib import Path

import pandas as pd
import streamlit as st

# 保证直接 / streamlit 运行时都能导入同目录模块
sys.path.insert(0, str(Path(__file__).resolve().parent))

from interviewer import generate_questions  # noqa: E402
from matcher import match, parse_jd  # noqa: E402
from parser import parse_resume, read_resume_text  # noqa: E402

# 每份候选人之间的间隔（秒），避免限流
SLEEP_INTERVAL = 1


# ---------- 带缓存的分析步骤（key = 内容哈希，内容不变不重复调用 API） ----------

def _hash(text: str) -> str:
    return hashlib.md5(text.encode("utf-8")).hexdigest()


def get_jd(jd_text: str) -> dict:
    key = _hash(jd_text)
    cache = st.session_state.setdefault("jd_cache", {})
    if key not in cache:
        cache[key] = parse_jd(jd_text)
    return cache[key]


def get_resume(resume_text: str) -> dict:
    key = _hash(resume_text)
    cache = st.session_state.setdefault("resume_cache", {})
    if key not in cache:
        cache[key] = parse_resume(resume_text)
    return cache[key]


def get_match(jd: dict, jd_key: str, resume: dict, resume_key: str) -> dict:
    cache = st.session_state.setdefault("match_cache", {})
    if resume_key not in cache:
        cache[resume_key] = match(jd, resume)
    return cache[resume_key]


def get_questions(jd: dict, resume: dict, match_result: dict, resume_key: str) -> dict:
    cache = st.session_state.setdefault("question_cache", {})
    if resume_key not in cache:
        cache[resume_key] = generate_questions(jd, resume, match_result)
    return cache[resume_key]


# ---------- 展示组件 ----------

def render_score(score: int) -> None:
    """大号分数展示：>=7 绿色，4-6 橙色，<=3 红色。"""
    if score >= 7:
        color = "#1e9e50"
    elif score >= 4:
        color = "#e67e22"
    else:
        color = "#d63031"
    st.markdown(
        f"""
        <div style="display:flex;align-items:baseline;gap:8px;">
            <span style="font-size:72px;font-weight:700;color:{color};">{score}</span>
            <span style="font-size:24px;color:#666;">/ 10</span>
        </div>
        """,
        unsafe_allow_html=True,
    )


def render_parse_result(resume: dict) -> None:
    st.subheader("简历解析结果")
    col1, col2 = st.columns(2)
    with col1:
        st.write(f"**姓名：** {resume.get('name') or '未识别'}")
        st.write(f"**电话：** {resume.get('phone') or '未提供'}")
    with col2:
        edu = resume.get("education") or {}
        st.write(
            f"**教育：** {edu.get('school') or '未识别'} · "
            f"{edu.get('major') or '未识别'} · {edu.get('degree') or '未识别'}"
        )

    skills = resume.get("skills") or []
    if skills:
        st.write("**技能：** " + "、".join(skills))

    highlights = resume.get("highlights") or []
    if highlights:
        st.markdown("**候选人亮点**")
        for h in highlights:
            st.markdown(f"- {h}")

    risks = resume.get("risks") or []
    if risks:
        st.markdown("**风险点**")
        for r in risks:
            st.markdown(f"- {r}")


def render_questions(questions: dict) -> None:
    st.subheader("面试题")
    with st.expander("亮点深挖问题", expanded=True):
        for i, q in enumerate(questions.get("highlight_questions", []), 1):
            st.markdown(f"**{i}. {q.get('question')}**")
            st.caption(f"考察点：{q.get('focus')}")
    with st.expander("风险验证问题", expanded=True):
        for i, q in enumerate(questions.get("risk_questions", []), 1):
            st.markdown(f"**{i}. {q.get('question')}**")
            st.caption(f"考察点：{q.get('focus')}")


# ---------- 页面 ----------

st.title("AI 简历初筛助手")
st.caption("粘贴岗位描述与候选人简历，一键完成简历解析、人岗匹配打分与面试题生成。")

# 侧边栏：JD 输入
with st.sidebar:
    st.header("岗位描述（JD）")
    jd_mode = st.radio("输入方式", ["直接粘贴", "上传 txt 文件"], label_visibility="collapsed")
    jd_text = ""
    if jd_mode == "直接粘贴":
        jd_text = st.text_area("粘贴 JD 原文", height=220, placeholder="把岗位描述粘贴到这里 ...")
    else:
        jd_file = st.file_uploader("上传 JD（txt）", type=["txt"])
        if jd_file is not None:
            jd_text = jd_file.read().decode("utf-8")
            st.success(f"已读取: {jd_file.name}")

tab_single, tab_batch = st.tabs(["单个筛选", "批量筛选"])

# ---------- 单个筛选 ----------
with tab_single:
    uploaded_resume = st.file_uploader("上传简历文件（txt / pdf）", type=["txt", "pdf"])
    resume_text = st.text_area("或粘贴候选人简历文本", height=260, placeholder="把简历内容粘贴到这里 ...")
    if uploaded_resume is not None:
        try:
            resume_text = read_resume_text(uploaded_resume)
            st.caption(f"已读取: {uploaded_resume.name}（提取文本 {len(resume_text)} 字）")
        except Exception as e:
            st.error(f"读取文件失败：{e}")

    if st.button("开始分析", type="primary", disabled=not (jd_text.strip() and resume_text.strip())):
        try:
            jd_key = _hash(jd_text)
            resume_key = _hash(resume_text)
            jd = get_jd(jd_text)
            resume = get_resume(resume_text)
            match_result = get_match(jd, jd_key, resume, resume_key)
            questions = get_questions(jd, resume, match_result, resume_key)
            st.session_state.single_result = {
                "resume": resume,
                "match": match_result,
                "questions": questions,
            }
        except Exception as e:
            st.error(f"分析失败：{e}")

    result = st.session_state.get("single_result")
    if result:
        m = result["match"]
        st.divider()
        render_score(int(m.get("score") or 0))
        if m.get("summary"):
            st.write(f"**总体评价：** {m['summary']}")

        render_parse_result(result["resume"])

        st.subheader("匹配 / 不匹配理由")
        col_m, col_u = st.columns(2)
        with col_m:
            st.markdown("**匹配点**")
            for item in m.get("matched", []):
                st.markdown(f"- ✅ {item}")
        with col_u:
            st.markdown("**不匹配 / 待核实**")
            for item in m.get("unmatched", []):
                st.markdown(f"- ⚠️ {item}")

        st.divider()
        render_questions(result["questions"])

# ---------- 批量筛选 ----------
with tab_batch:
    files = st.file_uploader("上传多个简历文件（txt / pdf）", type=["txt", "pdf"], accept_multiple_files=True)
    run_batch = st.button("批量处理", type="primary", disabled=not (jd_text.strip() and files))

    if run_batch and files:
        jd = get_jd(jd_text)
        rows, errors = [], []
        progress = st.progress(0.0, text="准备处理 ...")
        status = st.empty()

        for i, f in enumerate(files):
            status.write(f"正在处理 {f.name}（{i + 1}/{len(files)}）...")
            try:
                resume_text = read_resume_text(f)
                resume_key = _hash(resume_text)
                resume = get_resume(resume_text)
                m = get_match(jd, _hash(jd_text), resume, resume_key)
                qs = get_questions(jd, resume, m, resume_key)
                rows.append({
                    "姓名": resume.get("name") or f.stem,
                    "分数": m.get("score"),
                    "summary": m.get("summary"),
                    "matched": "\n".join(m.get("matched", [])),
                    "unmatched": "\n".join(m.get("unmatched", [])),
                    "亮点问题": "\n".join(
                        f"{q.get('question')}（考察点：{q.get('focus')}）"
                        for q in qs.get("highlight_questions", [])
                    ),
                    "风险问题": "\n".join(
                        f"{q.get('question')}（考察点：{q.get('focus')}）"
                        for q in qs.get("risk_questions", [])
                    ),
                })
            except Exception as e:
                errors.append(f"{f.name}: {e}")

            progress.progress((i + 1) / len(files), text=f"已完成 {i + 1}/{len(files)}")
            if i < len(files) - 1:
                time.sleep(SLEEP_INTERVAL)

        df = pd.DataFrame(rows)
        if not df.empty:
            df = df.sort_values("分数", ascending=False).reset_index(drop=True)
            st.session_state.batch_df = df

        for err in errors:
            st.warning(f"跳过失败文件：{err}")

    df = st.session_state.get("batch_df")
    if df is not None and not df.empty:
        st.subheader("批量结果（按分数降序）")
        st.dataframe(
            df,
            use_container_width=True,
            column_config={
                "matched": st.column_config.TextColumn("matched", width="large"),
                "unmatched": st.column_config.TextColumn("unmatched", width="large"),
                "亮点问题": st.column_config.TextColumn("亮点问题", width="large"),
                "风险问题": st.column_config.TextColumn("风险问题", width="large"),
            },
            height=420,
        )
        st.download_button(
            "下载 results.csv",
            data=df.to_csv(index=False, encoding="utf-8-sig").encode("utf-8-sig"),
            file_name="results.csv",
            mime="text/csv",
        )

"""batch.py - 批量处理与结果导出。

职责：
- 读取文件夹内所有 .txt 简历，逐份执行：解析 → 匹配 → 生成面试题
- 单份失败不中断批处理，记录错误并跳过
- 汇总为 DataFrame（按分数降序），导出 results.csv（utf-8-sig，防 Excel 乱码）
- 打印统计：总耗时、平均每份耗时、成功/失败份数

测试入口：
    python src/batch.py
"""

import json
import sys
import time
from pathlib import Path

import pandas as pd

from interviewer import generate_questions
from matcher import match, parse_jd
from parser import parse_resume, read_resume_text

# 每份候选人之间的间隔（秒），避免触发限流
SLEEP_INTERVAL = 1


def process_folder(jd_text: str, folder_path: str) -> pd.DataFrame:
    """批量处理文件夹中的所有 .txt 简历。

    Args:
        jd_text: 岗位描述原文。
        folder_path: 存放简历 .txt 文件的目录。

    Returns:
        pd.DataFrame: 汇总结果，列包括
            姓名 / 分数 / summary / matched / unmatched / 亮点问题 / 风险问题，
            按分数降序排列。
    """
    folder = Path(folder_path)
    resume_files = sorted(
        p for p in folder.iterdir()
        if p.suffix.lower() in (".txt", ".pdf") and p.is_file()
    )
    if not resume_files:
        raise FileNotFoundError(f"目录中没有 .txt / .pdf 简历: {folder}")

    jd = parse_jd(jd_text)
    rows: list[dict] = []
    errors: list[str] = []
    start = time.perf_counter()

    for i, file in enumerate(resume_files):
        print(f"[{i + 1}/{len(resume_files)}] 处理 {file.name} ...")
        try:
            resume_text = read_resume_text(file)
            resume = parse_resume(resume_text)
            match_result = match(jd, resume)
            questions = generate_questions(jd, resume, match_result)

            rows.append({
                "姓名": resume.get("name") or file.stem,
                "分数": match_result.get("score"),
                "summary": match_result.get("summary"),
                "matched": "\n".join(match_result.get("matched", [])),
                "unmatched": "\n".join(match_result.get("unmatched", [])),
                "亮点问题": _format_questions(questions.get("highlight_questions", [])),
                "风险问题": _format_questions(questions.get("risk_questions", [])),
            })
        except Exception as e:
            errors.append(f"{file.name}: {e}")
            print(f"  [跳过] 处理失败: {e}")

        # 份与份之间间隔，最后一份后不再等待
        if i < len(resume_files) - 1:
            time.sleep(SLEEP_INTERVAL)

    elapsed = time.perf_counter() - start
    success = len(rows)
    fail = len(errors)
    print("\n=== 批处理统计 ===")
    print(f"总耗时: {elapsed:.1f} 秒")
    if success:
        print(f"平均每份耗时: {elapsed / success:.1f} 秒")
    print(f"成功: {success} 份, 失败: {fail} 份")
    for err in errors:
        print(f"  [失败] {err}")

    df = pd.DataFrame(rows)
    if not df.empty:
        df = df.sort_values("分数", ascending=False).reset_index(drop=True)
    return df


def _format_questions(questions: list[dict]) -> str:
    """把问题列表格式化为多行文本：问题（考察点：xxx）。"""
    return "\n".join(
        f"{q.get('question')}（考察点：{q.get('focus')}）"
        for q in questions
        if q.get("question")
    )


def export_results(df: pd.DataFrame, output_path: str = "results.csv") -> None:
    """导出结果为 CSV，utf-8-sig 编码防止 Excel 打开乱码。

    Args:
        df: process_folder 的返回结果。
        output_path: 输出文件路径。
    """
    df.to_csv(output_path, index=False, encoding="utf-8-sig")
    print(f"结果已导出: {output_path}")


def _main() -> None:
    """测试入口：读取 sample_jd.txt 和 resumes/，运行批处理并导出 results.csv。"""
    root = Path(__file__).resolve().parent.parent
    jd_path = root / "sample_jd.txt"
    resumes_dir = root / "resumes"
    if not jd_path.exists():
        print(f"[错误] 未找到: {jd_path}", file=sys.stderr)
        sys.exit(1)

    jd_text = jd_path.read_text(encoding="utf-8")
    df = process_folder(jd_text, str(resumes_dir))

    print("\n=== 匹配结果一览 ===")
    if not df.empty:
        print(df[["姓名", "分数", "summary"]].to_string(index=False))

    export_results(df, str(root / "results.csv"))


if __name__ == "__main__":
    try:
        _main()
    except Exception as e:
        print(f"[错误] {e}", file=sys.stderr)
        sys.exit(1)

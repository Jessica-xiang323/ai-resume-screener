"""llm.py - 封装智谱 GLM 的调用。

职责：
- 从 .env 读取 ZHIPU_API_KEY（通过 python-dotenv 加载）
- 基于 openai SDK 调用智谱开放平台接口
- 提供 chat_json：以 JSON 模式调用并把返回解析为 dict
- 简易重试：失败自动重试 2 次，间隔 2 秒

验证 API key：
    python src/llm.py
"""

import json
import os
import sys
import time

from dotenv import load_dotenv
from openai import OpenAI

# 模型名：集中在顶部方便更换
MODEL = "glm-4-flash"

# 智谱开放平台的 OpenAI 兼容接口地址（官方文档地址）
BASE_URL = "https://open.bigmodel.cn/api/paas/v4/"

# 重试配置
MAX_RETRIES = 2      # 失败后额外重试次数
RETRY_INTERVAL = 2   # 重试间隔（秒）

_client: OpenAI | None = None


def _extract_text(resp) -> str:
    """从 API 响应中提取模型回复文本。

    防御检查：如果返回的不是 ChatCompletion 对象（例如接口地址配置错误时
    会返回 HTML 页面字符串），直接报出明确错误而不是抛 'str' object has
    no attribute 'choices' 这类难懂的错误。
    """
    from openai.types.chat import ChatCompletion

    if not isinstance(resp, ChatCompletion):
        raise RuntimeError(
            f"API 返回了非预期类型 {type(resp).__name__}，"
            "请检查 BASE_URL 是否为官方接口地址 https://open.bigmodel.cn/api/paas/v4/"
        )
    return resp.choices[0].message.content


def get_client() -> OpenAI:
    """创建并返回 OpenAI 客户端（单例复用）。API key 缺失时直接报错提示。"""
    global _client
    if _client is None:
        load_dotenv()
        api_key = os.getenv("ZHIPU_API_KEY")
        if not api_key or "请替换" in api_key:
            raise RuntimeError(
                "未检测到有效的 ZHIPU_API_KEY，请先在 .env 中填入真实 key"
            )
        _client = OpenAI(api_key=api_key, base_url=BASE_URL)
    return _client


def chat_json(system_prompt: str, user_content: str) -> dict:
    """以 JSON 模式调用模型，并把返回解析为 Python dict。

    Args:
        system_prompt: 系统提示词。
        user_content: 用户输入内容。

    Returns:
        dict: 模型返回的 JSON 解析结果。

    Raises:
        RuntimeError: 重试后仍失败。
    """
    client = get_client()
    last_error: Exception | None = None

    for attempt in range(MAX_RETRIES + 1):
        try:
            resp = client.chat.completions.create(
                model=MODEL,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
                response_format={"type": "json_object"},
                temperature=0.2,
            )
            return json.loads(_extract_text(resp))
        except Exception as e:  # 网络、限流、JSON 解析等统一按失败重试
            last_error = e
            if attempt < MAX_RETRIES:
                time.sleep(RETRY_INTERVAL)

    raise RuntimeError(f"chat_json 调用失败（已重试 {MAX_RETRIES} 次）: {last_error}")


def _main() -> None:
    """测试入口：验证 API key 与连通性。"""
    client = get_client()
    print(f"使用模型: {MODEL}")
    print("正在调用 ...")
    resp = client.chat.completions.create(
        model=MODEL,
        messages=[
            {"role": "user", "content": "用一句话介绍你自己"},
        ],
    )
    print("模型回复:", _extract_text(resp))


if __name__ == "__main__":
    try:
        _main()
    except Exception as e:
        print(f"[错误] {e}", file=sys.stderr)
        sys.exit(1)

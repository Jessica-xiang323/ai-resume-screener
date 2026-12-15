# AI 简历初筛助手（hr_ai_screener）

基于智谱 GLM 大模型的 HR 招聘初筛工具：解析中文简历、对照 JD 匹配打分、自动生成面试题，并提供 Streamlit 网页界面。

## 功能特性

- **简历智能解析**：从中文简历文本中提取姓名、联系方式、教育经历、实习经历、技能、亮点与风险点，只提取不编造
- **人岗匹配打分**：自动解析 JD 中的硬性要求、核心要求与加分项，按评分规则输出 1-10 分及匹配/缺口理由，评分严格且前后一致
- **面试题生成**：针对候选人亮点生成深挖追问，针对风险点生成验证性问题，每个问题附"考察点"说明
- **批量处理**：一键处理整个文件夹的简历，自动按分数排序，单份失败不影响整体
- **结果导出**：导出 `results.csv`（utf-8-sig 编码，Excel 打开不乱码）
- **Web 界面**：Streamlit 中文单页应用，单个筛选 / 批量筛选双模式，结果本地缓存避免重复调用 API

## 技术栈

- **Python 3.10+**
- **Streamlit**：Web 界面
- **智谱 GLM API**（`glm-4-flash`）：大模型能力，通过 OpenAI 兼容接口调用
- **openai SDK + python-dotenv**：接口调用与环境变量管理
- **pandas**：批量结果汇总与导出

## 安装与运行

### 1. 创建并激活虚拟环境

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS / Linux
```

### 2. 安装依赖

```bash
pip install -r requirements.txt
```

### 3. 配置 .env

在项目根目录创建（或编辑已有的）`.env` 文件：

```ini
ZHIPU_API_KEY=你的key请替换
```

- API key 在[智谱开放平台](https://open.bigmodel.cn/)注册后获取
- **注意：`.env` 已在 `.gitignore` 中，请勿把真实 key 提交到 GitHub 或其他公开仓库**；如果不小心提交了，请立即在平台上重置 key

### 4. 验证 API 配置

```bash
python src/llm.py
```

打印出模型回复即说明配置正确。

### 5. 命令行使用 / 启动 Web 界面

```bash
# 单份简历解析测试
python src/parser.py

# JD 解析 + 人岗匹配打分测试
python src/matcher.py

# 全流程测试（JD → 简历 → 匹配 → 面试题）
python src/interviewer.py

# 批量处理 resumes/ 目录并导出 results.csv
python src/batch.py

# 启动 Streamlit Web 界面
streamlit run src/app.py
```

## 目录结构

```
hr_ai_screener/
├── .env                # API key 配置（已被 .gitignore 忽略，不提交）
├── .gitignore          # 忽略 .env、__pycache__、.venv、简历数据等
├── requirements.txt    # 依赖清单
├── README.md
├── sample_resume.txt   # 示例简历（虚构）
├── sample_jd.txt       # 示例 JD（虚构）
├── resumes/            # 批量处理示例简历（5 份虚构简历）
├── results.csv         # 批量处理导出结果（运行 batch.py / 界面后生成）
└── src/
    ├── __init__.py
    ├── llm.py          # 智谱 GLM 调用封装（JSON 模式、失败重试）
    ├── parser.py       # 简历智能解析
    ├── matcher.py      # JD 解析与人岗匹配打分
    ├── interviewer.py  # 面试题生成
    ├── batch.py        # 批量处理与结果导出
    └── app.py          # Streamlit Web 界面
```

## 功能截图

![整体界面](images/overview.png)
![单个筛选结果页](images/single_screening.png)
![批量处理结果页](images/batch_screening.png)

## 数据说明

本项目中的所有简历样本（`resumes/`、`sample_resume.txt`、`sample_resume.pdf`、`weak_resume.txt`）及岗位描述（`sample_jd.txt`）均为 AI 生成的虚构数据，公司、姓名、学校、联系方式等信息均为占位内容，不含任何真实个人信息。

**格式说明**：简历文件支持 `.txt` 与 `.pdf` 两种格式；其中 PDF 仅支持文字版（可直接选中复制文字），扫描件 / 图片版 PDF 暂不支持 OCR 识别。

## 许可证

本项目基于 [MIT License](LICENSE) 开源。

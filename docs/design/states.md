---
kind: design
id: design:states
status: current
owner: design
review_triggers: [interaction, accessibility]
verified_by: [frontend/src/ui, frontend/src/pages]
---

# 状态与反馈

状态分为三类：用户驱动状态、系统驱动状态、代理 / 异步状态。所有状态必须保留元素原有几何与身份，且不依赖颜色单独传达含义。

## 用户驱动状态

| 状态 | 表现 | 约束 |
| --- | --- | --- |
| rest | 默认外观 | 可交互元素有清晰边界或明确文本 |
| hover | 轻量染底 / 描边变化 | 不改变布局尺寸；触屏不依赖 hover |
| press | 轻微缩放或深色叠加 | 只作用于触发元素；禁用时无效 |
| focus-visible | 3px 系统蓝 ring 或 Astryx 焦点轮廓 | 键盘可见、鼠标点击不突兀 |
| selected | 中性底色 + 加重文字或主色标记 | 与 hover 可区分；状态不仅靠底色 |
| disabled | 中性灰、不可交互 | 需提供原因时使用 tooltip 或辅助文字 |

## 系统驱动状态

| 状态 | 表现 | 约束 |
| --- | --- | --- |
| loading | 骨架 / spinner / 按钮 loading | 保持布局尺寸，避免跳动；加载按钮阻止重复提交 |
| empty | 居中说明 + 可选行动按钮 | 说明为什么为空以及下一步 |
| error | 内联 Banner 或字段错误 | 说明原因与重试 / 修复动作；不泄露内部堆栈或凭据 |
| success | toast 或成功 Banner | 短暂反馈用 toast；需要持续可见的结果用 Banner |
| status | `Tag` / `Token` / 状态点 | 结合文字或形状，不只用颜色 |

## 代理 / 异步状态（AI 助手）

| 状态 | 表现 | 约束 |
| --- | --- | --- |
| thinking | `ThoughtLine` 呼吸、阶段步骤、计时 | 保留消息区位置；完成后折叠为耗时摘要 |
| streaming / busy | PromptBar 发送按钮变为停止按钮 | 停止按钮中止请求；当前实现非流式 |
| stopped | 可关闭错误 Banner「已停止本次回复」 | 不丢失已输入内容 |
| context usage | `ContextMeter` 折叠胶囊 / 展开明细 | 默认折叠；展开浮层向下覆盖，不裁切、不改变顶栏高度 |
| error | 可关闭错误 Banner | 模型未配置 Key、限流、网络失败都使用具体可读文案 |

## 反馈层级

- **持久、在流内**：字段错误、Banner、空态说明 —— 最高可读性，不遮挡内容。
- **紧凑、高优先级**：实心 `Tag` / `Token`、主按钮禁用态。
- **短暂、全局**：toast —— 位于页面顶部居中，用于保存、复制、切换、审核结果等瞬时确认。
- **浮层**：下拉 / 弹出菜单 / ContextMeter 展开 —— 必须 portal 或绝对定位且不被顶栏裁切；点击外部或 Esc 关闭（组件自身契约）。

## 文案与无障碍意图

- 错误消息使用「原因 + 动作」：如「未检测到有效的 LLM API key（zhipu），请在设置页填写 API Key」。
- loading 状态保留内容几何；`aria-busy` 或可读文本告知读屏用户。
- 状态变化（审核结果、复制、保存）通过 toast 或 live region 宣布。
- 颜色不是唯一信号：icon / 文案 / 形状至少出现一种。

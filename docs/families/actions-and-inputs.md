---
kind: family
id: family:actions-and-inputs
status: current
owner: frontend
verified_by: [frontend/src/ui/Button.doc.mjs, frontend/src/ui/TextField.doc.mjs, frontend/src/ui/Select.doc.mjs, frontend/src/ui/Table.doc.mjs]
---

# 动作与输入控件族

本族覆盖业务表单与数据展示控件。成员统一走 `src/ui` 封装，底层为 Astryx 或自研；页面不得直接依赖 Astryx 子路径（助手 / 个人中心 / 登录门布局组件除外）。

## 成员

| 成员 | 底层 | 职责 |
| --- | --- | --- |
| `Button` | Astryx `Button` | 触发动作；主 / 次 / 幽灵 / 危险；28/34/38px；loading 阻止重复触发 |
| `TextField` | Astryx `TextInput` | 单行输入；可见或隐藏标签；清除按钮；数字类型映射文本 + 输入模式 |
| `TextArea` | Astryx `TextArea` | 多行输入；行数、占位符、可访问标签 |
| `Select` | Astryx `Selector` / `MultiSelector` | 单选 / 多选下拉；选项提示映射为 description；浮层由组件管理 |
| `Switch` | Astryx `Switch` | 即时开关；受控 checked/value |
| `SegmentedControl` | Astryx `SegmentedControl` | 互斥分段选择；泛型值 |
| `Tag` | Astryx `Token` | 小型状态 / 分类标签；语义 tone 映射颜色 |
| `NumberField` | 自研 input | 数字输入；`min/max/step`；聚焦全选；右对齐等宽数字 |
| `Table` | 自研 table | 语义表格；列排序（`aria-sort`）、整行点击、空态、可访问名称 |
| `toast` | 自研 | 全局瞬时反馈；`toast()` / `toast.error()` / `toast.info()`，由 `ToastViewport` 挂载 |

## 共享约定

- **命名与属性**：保持 `src/ui` 既有 props API 稳定；新增能力优先扩展封装而不是改页面调用方式。布尔状态使用 `disabled/loading/checked/showClear` 等既有命名。
- **尺寸**：控件高度遵循 28 / 34 / 38px（sm/md/lg），输入框 36px；圆角 8px（Tag 小圆角），不使用任意高度。
- **标签与错误**：每个输入必须有可访问名称（`label` 或 `aria-label`）；校验错误用 inline Banner / toast 说明原因与下一步，不写死占位错误。
- **加载与禁用**：异步操作按钮使用 `loading` 防止重复提交；禁用态保持可识别；按钮加载保持可聚焦。
- **焦点**：键盘焦点可见（Astryx 焦点环 / 3px 系统蓝 ring）；不使用 `outline: none` 而无替代。
- **浮层**：Select 等弹出层必须 Portal / fixed 定位，不能被卡片、抽屉或顶栏裁切；点击外部与 Esc 关闭。
- **布局类**：封装保留 `.ui-field` / `.ui-select` / `.ui-textarea` / `.ui-segmented` 容器类供 `workspace.css` 控制布局宽度；不要删除这些类。
- **样式边界**：仅 `src/components/react-bits/` 可使用 Tailwind utilities；本族控件使用 `app.css` / `workspace.css` 与 Astryx 主题 token，不写死颜色。
- **表格**：排序按钮表达当前 `aria-sort`；空态文本说明原因与下一步；整行可点击时提供键盘可达交互或子按钮。

## 不变量

- **INV-F1 — 单一导出入口。** 业务页面从 `src/ui` 导入；不得复制第二份 Button / 输入框样式。
- **INV-F2 — 可访问名。** 任何没有可见文本的交互控件必须有 `aria-label` / `label`。
- **INV-F3 — 状态完整。** 列表与抽屉提供 loading / 空 / 错误 / 重试；异步按钮有 loading。
- **INV-F4 — 主题一致。** 新组件的颜色、圆角、间距必须引用既有 token 或 Astryx props。

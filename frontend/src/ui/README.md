# UI 组件参考

业务页面统一从 `src/ui` 导入组件；底层为 Astryx（`@astryxdesign/core`）或少量自研控件，主题为 `src/themes/apple`。每个组件旁边有同名 `.doc.mjs` 结构化文档（字段与 Astryx `ComponentDoc` 对齐），供人和 AI 代理共同读取。

```ts
import { Button, Select, Tag, TextField, toast } from "../ui";
```

## 组件一览

| 组件 | 底层 | 文档 |
| --- | --- | --- |
| Button | Astryx `Button` | [Button.doc.mjs](Button.doc.mjs) |
| TextField / TextArea | Astryx `TextInput` / `TextArea` | [TextField.doc.mjs](TextField.doc.mjs) |
| Select | Astryx `Selector` / `MultiSelector` | [Select.doc.mjs](Select.doc.mjs) |
| Switch | Astryx `Switch` | [Switch.doc.mjs](Switch.doc.mjs) |
| Tag | Astryx `Token` | [Tag.doc.mjs](Tag.doc.mjs) |
| SegmentedControl | Astryx `SegmentedControl` | [SegmentedControl.doc.mjs](SegmentedControl.doc.mjs) |
| NumberField | 自研数字输入 | [NumberField.doc.mjs](NumberField.doc.mjs) |
| Table | 自研语义表格 | [Table.doc.mjs](Table.doc.mjs) |
| toast | 自研全局轻提示 | [toast.doc.mjs](toast.doc.mjs) |

## 使用原则

- 页面只从 `src/ui` 导入业务控件；登录门、个人中心、AI 助手可直接组合 Astryx 布局 / 展示组件（`Center`、`Stack`、`Section`、`Card`、`TextInput`、`Button`、`Banner`、`Avatar`、`Token`、`Divider`、`List`、`ChatLayout` 等）。
- 保持 `src/ui` 既有 props API 稳定；需要新能力时扩展封装而不是改页面调用方式。
- 每个输入控件必须有可访问名称（可见 `label` 或 `aria-label`）；错误信息说明原因与下一步。
- 颜色、圆角、间距引用 Astryx 主题 token 或 `app.css` 变量，不写死任意值。
- 不要引入其他 UI / 图标 / 状态 / 表单库；仅 `src/components/react-bits/` 的聊天组件可使用 Tailwind utilities。
- 保留 `.ui-field` / `.ui-select` / `.ui-textarea` / `.ui-segmented` 容器类，`workspace.css` 依赖它们控制页面布局宽度。

## 关键契约

### Button

触发动作，`variant: primary | secondary | ghost | danger`，`size: sm 28px / md 34px / lg 38px`；`danger` 映射 Astryx `destructive`；`loading` 显示 spinner 并阻止重复触发；`block` 占满整行。无障碍：可见文字即标签；图标按钮传 `aria-label`；加载保留焦点（`aria-busy`）。键盘：Enter / Space 激活，Tab 移入/离开。

### TextField / TextArea

受控 `value` + `onChange(value)`；`label` 未传时使用 `aria-label` 并视觉隐藏；`prefixIcon` → `startIcon`；`showClear` → `hasClear`；`type="number"` 映射为 `text + inputMode=numeric`。无障碍：每个字段必须有 `label` 或 `aria-label`。

### Select

单选基于 `Selector`，多选基于 `MultiSelector`；`options[].hint` 映射为选项说明。浮层由 Astryx Portal / fixed 管理，不要改回 absolute；`ariaLabel` 作为组名称。

### Switch / Tag / SegmentedControl

- `Switch`：`checked` / `onChange(checked)`，缺省 label 视觉隐藏但保持可访问。
- `Tag`：`tone` 将语义色映射到 Astryx `Token` 的 `color`；内容为简短文本，颜色不单独表达状态。
- `SegmentedControl`：泛型单选分段；提供 `ariaLabel`，键盘方向键切换。

### NumberField / Table / toast

- `NumberField`：`min/max/step`，聚焦全选，等宽数字右对齐；提供 `ariaLabel`。
- `Table`：列 `render / sortValue / width / align`；`aria-sort` 表达排序；整行点击场景需保证键盘可达；空态文本可读。
- `toast`：`toast(message)` / `toast.error()` / `toast.info()`；`ToastViewport` 已在 `App.tsx` 挂载。持久错误用 Banner，不用 toast。

## 校验

```bash
cd frontend && npm run typecheck && npm run build
cd frontend && npx astryx doctor --built dist
cd backend && .venv/bin/pytest tests/test_docs.py -q
```

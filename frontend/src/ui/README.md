# UI 组件

业务统一从 `src/ui` 引入组件；底层使用 Astryx（`@astryxdesign/core`），主题为 `src/themes/apple`。页面不要直接引入 Astryx 子路径。

```ts
import { Button, Select, Tag, TextField, toast } from "../ui";
```

## Button

触发操作。基于 Astryx `Button`。

| Prop | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `variant` | `primary` / `secondary` / `ghost` / `danger` | `secondary` | `danger` 映射到 Astryx `destructive` |
| `size` | `sm` / `md` / `lg` | `md` | 28 / 34 / 38px |
| `icon` | `ReactNode` | — | 前置图标 |
| `loading` | `boolean` | `false` | 显示 spinner 并阻止重复触发 |
| `block` | `boolean` | `false` | 占满整行 |
| `disabled` / `onClick` / `type` | 原生按钮属性 | — | 透传 |

```tsx
<Button variant="primary" size="sm" loading={saving} onClick={save}>保存</Button>
```

无障碍：文字标签即按钮文本；加载中保留焦点（`aria-busy`）；图标按钮需传 `aria-label`。

## TextField / TextArea

单行与多行输入。基于 Astryx `TextInput` / `TextArea`。

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `value` / `onChange(value)` | `string` | 受控值 |
| `label` | `string` | 可见标签；未传时使用 `aria-label` 并视觉隐藏 |
| `placeholder` | `string` | 占位提示 |
| `prefixIcon` | `ReactNode` | 输入框前置图标 |
| `showClear` | `boolean` | 有值时显示清除按钮 |
| `type` | `text` / `password` / `email` / `search` / `tel` / `url` / `number` | `number` 映射为 `text + inputMode=numeric` |
| `rows`（TextArea） | `number` | 默认 3 |

无障碍：每个字段必须有 `label` 或 `aria-label`；错误状态通过 toast / 外部提示展示。

## Select

下拉选择。单选基于 Astryx `Selector`，多选基于 `MultiSelector`（Portal 浮层）。

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `options` | `{ value, label, hint? }[]` | `hint` 作为选项说明 |
| `value` / `onChange` | `string \| string[]` | 单选字符串，多选字符串数组 |
| `multiple` | `boolean` | 是否多选 |
| `placeholder` | `string` | 默认「请选择」 |
| `ariaLabel` | `string` | 可访问名称 |

无障碍：键盘可操作；焦点由 Astryx 管理；标签始终传给组件并视觉隐藏。

## SegmentedControl

互斥选项分段切换。基于 Astryx `SegmentedControl` + `SegmentedControlItem`。

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `options` | `{ value, label }[]` | 选项 |
| `value` / `onChange(value)` | `T extends string` | 当前值 |
| `ariaLabel` | `string` | 组名称 |

## Tag

小型状态 / 分类标签。基于 Astryx `Token`。

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `tone` | `neutral` / `blue` / `green` / `orange` / `red` / `purple` / `teal` / `yellow` | 语义色 |
| `size` | `sm` / `md` | 尺寸 |
| `children` | 文本 | 标签内容 |

## Switch

开关。基于 Astryx `Switch`。

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `checked` / `onChange(checked)` | `boolean` | 受控状态 |
| `disabled` | `boolean` | 禁用 |
| `label` | `string` | 可访问名称（未传时视觉隐藏） |

## NumberField

数字输入（自研）。支持 `min` / `max` / `step`，聚焦全选，`ariaLabel` 必填。

## Table

数据表（自研）。支持列渲染、`sortValue` 排序、整行点击、空态与 `ariaLabel`；`th` 输出 `aria-sort`。

## toast

全局轻提示：`toast("已保存")` / `toast("失败原因", "error")`；配合 `ToastViewport`（已在 `App.tsx` 挂载）。

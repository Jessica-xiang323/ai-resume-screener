/** @type {Record<string, unknown>} */
export const docs = {
  name: "TextField / TextArea",
  category: "Input",
  description: "单行与多行受控输入。基于 Astryx TextInput / TextArea，保留业务 props 名称并强制可访问标签。",
  import: 'import { TextField, TextArea } from "../ui";',
  features: [
    "value + onChange(value) 受控",
    "label 可见；未传时使用 aria-label 并视觉隐藏",
    "prefixIcon 映射 startIcon；showClear 映射 hasClear",
    "type=number 映射为 text + inputMode=numeric",
  ],
  props: [
    { name: "value", type: "string", required: true },
    { name: "onChange", type: "(value: string) => void", required: true },
    { name: "label", type: "string", description: "可见标签；缺省时隐藏并使用 aria-label/placeholder" },
    { name: "placeholder", type: "string" },
    { name: "prefixIcon", type: "ReactNode", description: "TextField 专用" },
    { name: "showClear", type: "boolean", default: false },
    { name: "type", type: "'text' | 'password' | 'email' | 'search' | 'tel' | 'url' | 'number'" },
    { name: "rows", type: "number", default: 3, description: "TextArea 专用" },
    { name: "id / name / disabled / readOnly / autoComplete / spellCheck", type: "透传属性" },
  ],
  examples: [
    '<TextField label="邮箱" type="email" value={email} onChange={setEmail} />',
    '<TextArea label="JD 原文" value={rawJd} onChange={setRawJd} rows={6} />',
  ],
  accessibility: ["每个字段必须有可见 label 或 aria-label", "清除按钮与输入状态由 Astryx 管理"],
  keyboard: "标准输入键盘行为；清除按钮可 Tab 到达。",
  notes: ["封装保留 .ui-field / .ui-textarea 容器类，供 workspace.css 控制布局宽度"],
};

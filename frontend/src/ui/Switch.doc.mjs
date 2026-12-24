/** @type {Record<string, unknown>} */
export const docs = {
  name: "Switch",
  category: "Input",
  description: "即时开关。基于 Astryx Switch，受控 checked 状态。",
  import: 'import { Switch } from "../ui";',
  features: ["checked / onChange(checked)", "disabled 映射 isDisabled", "label 缺省时视觉隐藏"],
  props: [
    { name: "checked", type: "boolean", required: true },
    { name: "onChange", type: "(checked: boolean) => void", required: true },
    { name: "disabled", type: "boolean", default: false },
    { name: "label", type: "string" },
  ],
  examples: ['<Switch label="启用插件" checked={enabled} onChange={setEnabled} />'],
  accessibility: ["始终提供 label；状态通过 role/aria 语义传达"],
  keyboard: "Space 切换；Tab 聚焦。",
  notes: ["用于即时生效的设置；需要表单提交的布尔值优先 Checkbox"],
};

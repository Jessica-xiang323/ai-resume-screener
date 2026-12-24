/** @type {Record<string, unknown>} */
export const docs = {
  name: "NumberField",
  category: "Input",
  description: "数字输入（自研），支持范围/步进、聚焦全选与等宽数字右对齐。",
  import: 'import { NumberField } from "../ui";',
  features: ["min / max / step", "空值按 0 处理", "聚焦自动全选"],
  props: [
    { name: "value", type: "number", required: true },
    { name: "onChange", type: "(value: number) => void", required: true },
    { name: "min / max / step", type: "number", default: "step=1" },
    { name: "disabled", type: "boolean" },
    { name: "id / ariaLabel / className", type: "string" },
  ],
  examples: ['<NumberField ariaLabel="匹配通过分" min={0} max={100} value={score} onChange={setScore} />'],
  accessibility: ["必须提供 ariaLabel 或 id 关联标签"],
  keyboard: "浏览器原生 number 键盘行为；上下键调整步进。",
  notes: ["保留 .ui-number-input 样式类"],
};

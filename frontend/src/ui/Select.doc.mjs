/** @type {Record<string, unknown>} */
export const docs = {
  name: "Select",
  category: "Input",
  description: "单选 / 多选下拉选择。单选基于 Astryx Selector，多选基于 MultiSelector（Portal 浮层）。",
  import: 'import { Select } from "../ui";',
  features: ["单选 value: string，多选 value: string[]", "options.hint 映射为选项 description", "浮层由 Astryx 负责，不被卡片/抽屉裁切"],
  props: [
    { name: "options", type: "{ value: string; label: string; hint?: string }[]", required: true },
    { name: "value", type: "string | string[]", required: true },
    { name: "onChange", type: "(value: string | string[]) => void", required: true },
    { name: "multiple", type: "boolean", default: false },
    { name: "placeholder", type: "string", default: "请选择" },
    { name: "ariaLabel", type: "string", description: "可访问名称" },
  ],
  examples: [
    '<Select ariaLabel="学历要求" value={degree} onChange={setDegree} options={OPTIONS} />',
    '<Select multiple value={selected} onChange={setSelected} options={OPTIONS} />',
  ],
  accessibility: ["标签始终传给 Astryx 并视觉隐藏；ariaLabel 提供可访问名称"],
  keyboard: "方向键/Enter 选择，Esc 关闭；输入可 typeahead。",
  notes: ["不要改回 absolute 定位；保留 .ui-select 容器类用于布局"],
};

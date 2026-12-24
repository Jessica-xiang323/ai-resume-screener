/** @type {Record<string, unknown>} */
export const docs = {
  name: "SegmentedControl",
  category: "Selection",
  description: "互斥选项分段切换。基于 Astryx SegmentedControl + SegmentedControlItem。",
  import: 'import { SegmentedControl } from "../ui";',
  features: ["泛型 value 约束选项值", "单选 radio group 语义", "ariaLabel 必填组名"],
  props: [
    { name: "options", type: "{ value: T; label: string }[]", required: true },
    { name: "value", type: "T extends string", required: true },
    { name: "onChange", type: "(value: T) => void", required: true },
    { name: "ariaLabel", type: "string" },
    { name: "className", type: "string" },
  ],
  examples: ['<SegmentedControl ariaLabel="列表视图" options={VIEWS} value={view} onChange={setView} />'],
  accessibility: ["提供 ariaLabel；选中态由 radio 语义与视觉共同表达"],
  keyboard: "方向键切换选项；Tab 进入/离开组。",
  notes: ["保留 .ui-segmented 容器类供布局样式使用"],
};

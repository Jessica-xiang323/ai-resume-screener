/** @type {Record<string, unknown>} */
export const docs = {
  name: "Tag",
  category: "Display",
  description: "小型状态 / 分类标签。基于 Astryx Token，映射语义 tone 到 Token color。",
  import: 'import { Tag } from "../ui";',
  features: ["tone: neutral / blue / green / orange / red / purple / teal / yellow", "size: sm / md", "内容为简短文本"],
  props: [
    { name: "tone", type: "TagTone", default: "'neutral'" },
    { name: "size", type: "'sm' | 'md'", default: "'sm'" },
    { name: "children", type: "string | number", required: true },
    { name: "className", type: "string" },
  ],
  examples: ['<Tag tone="green">已通过</Tag>', '<Tag tone="orange">待审核</Tag>'],
  accessibility: ["颜色与文本同时出现；不只用颜色表达状态"],
  keyboard: "非交互元素，不参与 Tab 顺序。",
  notes: ["Token 的 label 接收字符串；如需要复杂内容请改用自定义元素"],
};

/** @type {Record<string, unknown>} */
export const docs = {
  name: "Button",
  category: "Action",
  description: "触发操作。基于 Astryx Button，封装业务 variant/size 并保持加载与禁用状态可访问。",
  import: 'import { Button } from "../ui";',
  features: [
    "variant: primary / secondary / ghost / danger（映射 Astryx destructive）",
    "size: sm 28px / md 34px / lg 38px",
    "loading 显示 spinner 并通过 isLoading 阻止重复触发",
    "block 映射 width=100%",
  ],
  props: [
    { name: "variant", type: "'primary' | 'secondary' | 'ghost' | 'danger'", default: "'secondary'" },
    { name: "size", type: "'sm' | 'md' | 'lg'", default: "'md'" },
    { name: "icon", type: "ReactNode" },
    { name: "block", type: "boolean", default: false },
    { name: "loading", type: "boolean", default: false },
    { name: "disabled / onClick / type / id / name / form / value", type: "原生按钮属性" },
  ],
  examples: [
    '<Button variant="primary" size="sm" loading={saving} onClick={save}>保存</Button>',
    '<Button variant="danger" onClick={remove}>删除</Button>',
  ],
  accessibility: ["可见文本即无障碍名；图标按钮需传 aria-label", "加载状态保留焦点并使用 aria-busy"],
  keyboard: "Enter / Space 激活；Tab 移动焦点。",
  notes: ["页面不直接 import @astryxdesign/core/Button，统一走 src/ui"],
};

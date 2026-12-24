/** @type {Record<string, unknown>} */
export const docs = {
  name: "toast",
  category: "Feedback",
  description: "全局轻提示（自研）。展示短暂的操作结果或错误，自动消失。",
  import: 'import { toast } from "../ui";',
  features: ["toast(message) / toast.success / toast.error / toast.info", "ToastViewport 在 App 根部挂载"],
  props: [
    { name: "message", type: "string", required: true },
    { name: "kind", type: "'default' | 'success' | 'error' | 'info'", default: "'default'" },
  ],
  examples: ['toast.success("设置已保存");', 'toast.error(getErrorMessage(cause));'],
  accessibility: ["提示以可见文本表达，不只依赖颜色圆点"],
  keyboard: "非阻塞提示；不抢占焦点。",
  notes: ["持久错误使用 Banner 或字段错误，不用 toast 替代"],
};

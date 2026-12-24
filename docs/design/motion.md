---
kind: design
id: design:motion
status: current
owner: design
review_triggers: [motion, accessibility, performance]
verified_by: [frontend/src/lib/gsap.ts, frontend/src/components/react-bits]
---

# 动效

动效用于解释层级与因果关系，而非装饰。页面动效轻量、克制；组件动效由 Astryx 与 React Bits 提供。

## 原则

- **DR-MOTION-1 — 动效服务于理解。** 页面揭示解释内容出现顺序；按钮与浮层动效确认交互；不为了炫技增加重复动画。
- **DR-MOTION-2 — 只用合成属性。** 优先 `transform`、`opacity`；避免动画布局属性（width/height/top/left）。
- **DR-MOTION-3 — 减少动态优先。** `prefers-reduced-motion: reduce` 时跳过页面揭示与流动光效动画；React Bits 组件与 Astryx 内置 reduced-motion 逻辑必须保留。
- **DR-MOTION-4 — 时长克制。** 小反馈 ≤ 200ms，页面揭示 0.25–0.45s，缓动使用 `power2.out` / `power3.out` / `cubic-bezier(0.23, 1, 0.32, 1)`；不堵住交互。
- **DR-MOTION-5 — 连续动效只出现在代理活动。** 流动光效只用于 PromptBar 最高推理强度等明确状态，其他区域保持静态；上下文仪表展开约 200ms。

## 实现分布

| 区域 | 动效 | 来源 |
| --- | --- | --- |
| 页面进入 | 标题、卡片、表格逐段淡入上移 | `usePageAnimations` + GSAP ScrollTrigger |
| 抽屉 | backdrop 淡入、面板从右侧滑入、内容 stagger | `Drawer` + GSAP |
| 按钮 / 控件 | 状态过渡、press 缩放、focus ring | Astryx 组件 + 本地主题 |
| 助手输入栏 | PromptBar 箭头/停止变形、按压回弹、最高强度流动光效 | React Bits PromptBar（保留原始动效时长） |
| 思考态 | ThoughtLine 呼吸、shimmer、步骤折叠、计时 | React Bits ThoughtLine |
| 上下文仪表 | 展开/收起宽度与高度过渡 | React Bits ContextMeter |
| 侧栏 | 260px ↔ 0 的 grid 过渡与透明度 | `workspace.css` |

## 性能约束

- WebGL / 高开销动效仅在明确组件状态中运行，且交互动画应使用 transform/opacity。
- 列表滚动容器避免 backdrop-filter 大范围覆盖；助手工作区无外层卡片阴影。
- Vite 构建的 chunk 体积警告保持可见；新增重依赖前评估 bundle 影响。

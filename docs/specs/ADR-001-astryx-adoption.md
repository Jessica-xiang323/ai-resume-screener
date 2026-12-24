---
kind: spec
id: spec:ADR-001
status: current
owner: frontend
decides: [frontend:ui-stack, frontend:theme, frontend:tailwind-boundary]
verified_by: [frontend/src/main.tsx, frontend/src/themes/apple/appleTheme.ts, frontend/src/ui]
---

# ADR-001：采用 Astryx 设计系统与本地 Apple 主题

## 背景

项目原先使用自研 UI 与自研组件样式，视觉一致但缺少统一组件契约、可访问性保证与 Agent 友好的组件文档。Meta 开源的 Astryx 提供 React 19 + 预编译 CSS、CSS 变量主题、150+ 可访问组件与组件 `.doc.mjs` 文档。

## 决策

1. 使用 `@astryxdesign/core`、`@astryxdesign/theme-neutral`、`@stylexjs/stylex` 作为 UI 基础，通过 `src/themes/apple/appleTheme.ts` extend neutral 主题并覆盖为本项目 Apple HIG × Linear token。
2. `src/ui` 保留既有业务 API，内部替换为 Astryx 组件；页面调用方式保持稳定。
3. 登录门、个人中心、AI 助手直接组合 Astryx 布局 / 展示组件（`Center`、`Stack`、`Section`、`Card`、`ChatLayout`、`Avatar`、`Token` 等）。
4. 仅 `src/components/react-bits/` 的 vendored 组件使用 Tailwind utilities；后者通过 `@tailwindcss/vite` 只编译 `theme.css` + `utilities.css` 到 `@layer`，**不引入 preflight**，基础元素规则包在 `@layer base`，避免重置 Astryx / 项目样式。
5. 不引入其他 UI / 图标 / 状态 / 表单库；唯一图标外部依赖是 React Bits 所需的 `@hugeicons/*`。

## 后果

- 前端依赖增加：Astryx 3 个运行时包、React Bits 3 个运行时包（motion / hugeicons）、Tailwind 2 个开发包；构建 chunk 约 1.3MB（gzip 约 440KB），Vite 保留 >500KB 警告。
- 升级 Astryx 时需重新执行 `npx astryx theme build src/themes/apple/appleTheme.ts`，并检查 `frontend/AGENTS.md`。
- Tailwind 边界必须保持：除 `react-bits/` 外的页面不得混用 Tailwind 工具类。
- Astryx 0.7 仍为 Beta，组件行为与 CSS 选择器升级前需回归。

## 被否决方案

- 引入 Arco Design：视觉偏企业中后台、依赖重、需要 Vite 按需插件，与现有 Apple HIG 语言冲突。
- 保留纯自研 UI：缺少统一组件契约与文档体系，维护成本高。

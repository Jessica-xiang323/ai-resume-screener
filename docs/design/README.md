---
kind: design-map
id: design:map
status: current
owner: design
verified_by: [backend/tests/test_docs.py]
---

# 设计规范

设计规范记录由人拥有的视觉与交互意图：层级、状态表达、允许的变体与代表示例。它们不拥有组件 props 语法或实现机制。

## 状态分类

| 记录 | 拥有 |
| --- | --- |
| [states.md](states.md) | 用户驱动状态（rest / hover / press / focus / selected）与系统驱动状态（disabled / loading / empty / error / status）以及代理状态（thinking / streaming / stopped） |
| [visual-language.md](visual-language.md) | 颜色、表面、层次、圆角、字体、布局与控件比例 |
| [motion.md](motion.md) | 动效意图、时长层级、缓动与 reduced-motion |
| [accessibility.md](accessibility.md) | 焦点、标签、键盘、对比度、语义与非颜色信号 |

## 约定

- 设计规则使用 **DR** 编号（如 `DR-STATE-1`）以便实现与评审引用；它们只描述意图与必须保证的可观察行为。
- 公开组件的确切语法在 `frontend/src/ui/*.doc.mjs` 与 `frontend/src/components/react-bits/README.md`；共享行为在 `docs/families/`。
- 实现机制、当前审计结果与临时实现细节不写进本目录。

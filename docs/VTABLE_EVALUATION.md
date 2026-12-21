# 候选人列表表格方案评估（Semi Table vs VTable）

## 背景

候选人列表预计在接入 ATS 后增长到数千条。按你的要求，评估是否需要把 Semi Table 换成 VTable，但遵循“不要为了用 VTable 而迁移，只在有明确性能收益时才替换”的原则。

## 方案对比

| 维度 | Semi Table（当前采用） | VTable（`@visactor/vtable` + `@visactor/react-vtable`） |
| --- | --- | --- |
| 渲染方式 | DOM 表格 + React 组件 | Canvas 绘制 + 虚拟滚动 |
| 当前列表策略 | 分页，默认每页 8 条 | 需自建分页或依赖虚拟滚动 |
| 1000+ 行数据 | 数据全量在内存；每次只渲染当前页 8 行 DOM（另有分页器等少量节点） | 只绘制可视区域，初始 DOM 节点少 |
| 标签渲染 | 直接使用 Semi `Tag` React 组件，样式/可访问性一致 | 需自定义 canvas cell renderer 或 `@visactor/react-vtable` 的 React 渲染适配，复杂度更高 |
| 依赖与体积 | 已随 Semi UI 提供，零新增依赖 | 新增两个运行时包及 canvas 引擎，安装体积与 bundle 明显增大 |
| 可访问性/交互 | 原生表格语义、键盘/复制/搜索友好 | Canvas 文本不可选、读屏支持弱，需要额外适配 |

## 结论与决策

**暂不迁移到 VTable，保留 Semi Table 分页方案；同时从依赖中移除 `@visactor/vtable` 与 `@visactor/react-vtable`。**

理由：
1. 当前候选人列表使用分页（`pageSize: 8`），首次渲染与翻页时 DOM 行数恒定，不随总数据量增长，1000 行数据下不会出现 DOM 爆炸。
2. 迁移 VTable 需要重写标签 Tag 渲染、搜索筛选与详情交互，并引入两个较重的运行时依赖，与“依赖下载太多无用内容”的诉求相悖。
3. 如未来业务改为一次性无分页展示 1000+ 行，或需要冻结列、单元格合并、复杂图表等能力，再重新评估迁移；届时可通过 `npm i @visactor/vtable @visactor/react-vtable` 引入并做基准对比。

> 说明：完整的 1000 行浏览器基准数值需在依赖安装完成后补充记录；本次先基于渲染架构与现有分页策略给出“不迁移”结论，并按依赖精简要求移除了这两个包。

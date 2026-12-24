/** @type {Record<string, unknown>} */
export const docs = {
  name: "Table",
  category: "Data",
  description: "数据表（自研）。支持列渲染、排序、整行点击、空态与可访问名称。",
  import: 'import { Table } from "../ui";',
  features: ["列配置 render / sortValue / width / align", "点击整行触发 onRowClick", "th 输出 aria-sort", "无数据时显示 empty 节点"],
  props: [
    { name: "columns", type: "TableColumn<T>[]", required: true },
    { name: "rows", type: "T[]", required: true },
    { name: "rowKey", type: "(row: T) => string", required: true },
    { name: "onRowClick", type: "(row: T) => void" },
    { name: "empty", type: "ReactNode", default: "暂无数据" },
    { name: "ariaLabel", type: "string" },
  ],
  examples: ['<Table ariaLabel="候选人列表" columns={columns} rows={rows} rowKey={(r) => String(r.id)} onRowClick={open} />'],
  accessibility: ["语义 table/th/td；可排序列按钮表达 aria-sort；空态文本可读"],
  keyboard: "可排序列按钮可 Tab/Enter 触发；整行点击场景应同时提供可聚焦操作入口。",
  notes: ["外层 .ui-table-wrap 提供横向滚动；保留现有类名"],
};

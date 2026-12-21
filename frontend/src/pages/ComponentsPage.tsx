import { useState } from "react";
import {
  Button,
  NumberField,
  SegmentedControl,
  Select,
  Switch,
  Table,
  Tag,
  TextField,
  toast,
} from "../ui";
import type { TableColumn, TagTone } from "../ui";
import { IconPlus, IconSearch, IconSettings } from "../components/Icons";
import { usePageAnimations } from "../hooks/usePageAnimations";

interface DemoRow {
  key: string;
  name: string;
  role: string;
  score: number;
  tone: TagTone;
}

const DEMO_ROWS: DemoRow[] = [
  { key: "1", name: "林小满", role: "AI 产品经理实习生", score: 92, tone: "green" },
  { key: "2", name: "周予安", role: "大模型应用工程师", score: 88, tone: "blue" },
  { key: "3", name: "苏晚晴", role: "售前解决方案顾问", score: 76, tone: "orange" },
];

const TONES: TagTone[] = ["neutral", "blue", "green", "orange", "red", "purple", "teal", "yellow"];

export function ComponentsPage() {
  const scopeRef = usePageAnimations();
  const [text, setText] = useState("");
  const [number, setNumber] = useState(4);
  const [checked, setChecked] = useState(true);
  const [selectValue, setSelectValue] = useState("all");
  const [multiValue, setMultiValue] = useState<string[]>(["AI 产品", "开发"]);
  const [view, setView] = useState<"all" | "review" | "passed">("all");

  const columns: TableColumn<DemoRow>[] = [
    { key: "name", header: "姓名", render: (row) => <strong>{row.name}</strong> },
    { key: "role", header: "岗位", render: (row) => row.role },
    {
      key: "score",
      header: "匹配分",
      width: 100,
      sortValue: (row) => row.score,
      render: (row) => row.score,
    },
    {
      key: "status",
      header: "状态",
      width: 100,
      render: (row) => <Tag tone={row.tone}>{row.score >= 85 ? "通过" : "待审核"}</Tag>,
    },
  ];

  return (
    <div className="components-page" ref={scopeRef}>
      <div className="page-heading-row" data-reveal>
        <div>
          <div className="eyebrow">DESIGN SYSTEM</div>
          <h1 className="page-title">组件规范</h1>
          <p className="page-desc">
            Apple HIG 自研组件：统一尺寸、圆角、色板、焦点环与交互状态，不依赖第三方 UI 默认外观。
          </p>
        </div>
        <Tag size="md" tone="blue">
          Apple HIG · Light
        </Tag>
      </div>

      <div className="spec-grid">
        <section className="spec-block" data-reveal>
          <h2>Buttons 按钮</h2>
          <div className="spec-row">
            <Button variant="primary" icon={<IconPlus size={14} />}>
              主要操作
            </Button>
            <Button variant="secondary">次要操作</Button>
            <Button variant="ghost">幽灵按钮</Button>
            <Button variant="danger">危险操作</Button>
            <Button variant="secondary" loading>
              处理中
            </Button>
            <Button variant="primary" disabled>
              禁用
            </Button>
          </div>
          <div className="spec-row">
            <Button variant="primary" size="sm">
              小号 28
            </Button>
            <Button variant="primary" size="md">
              中号 32
            </Button>
            <Button variant="primary" size="lg">
              大号 40
            </Button>
          </div>
        </section>

        <section className="spec-block" data-reveal>
          <h2>Tags 标签</h2>
          <div className="spec-row">
            {TONES.map((tone) => (
              <Tag key={tone} tone={tone}>
                {tone}
              </Tag>
            ))}
          </div>
        </section>

        <section className="spec-block" data-reveal>
          <h2>Inputs 输入控件</h2>
          <div className="spec-form">
            <TextField
              value={text}
              onChange={setText}
              prefixIcon={<IconSearch size={15} />}
              placeholder="搜索候选人、岗位或技能"
              showClear
              aria-label="搜索示例"
            />
            <div className="spec-number-row">
              <span>学历阈值（正整数）</span>
              <NumberField value={number} min={1} max={10} onChange={setNumber} ariaLabel="学历阈值示例" />
            </div>
            <div className="spec-number-row">
              <span>启用飞书同步</span>
              <Switch checked={checked} onChange={setChecked} label="启用示例" />
            </div>
            <Select
              ariaLabel="状态下拉示例"
              value={selectValue}
              onChange={(value) => setSelectValue(String(value))}
              options={[
                { value: "all", label: "全部状态" },
                { value: "review", label: "待审核", hint: "等待人工确认" },
                { value: "passed", label: "已通过" },
              ]}
            />
            <Select
              multiple
              ariaLabel="多选示例"
              value={multiValue}
              onChange={(value) => setMultiValue(Array.isArray(value) ? value : [String(value)])}
              options={["AI 产品", "产品", "开发", "算法"].map((item) => ({
                value: item,
                label: item,
              }))}
            />
          </div>
        </section>

        <section className="spec-block" data-reveal>
          <h2>Segmented Control 分段控件</h2>
          <SegmentedControl
            options={[
              { value: "all", label: "全部" },
              { value: "review", label: "待审核" },
              { value: "passed", label: "已通过" },
            ]}
            value={view}
            onChange={setView}
            ariaLabel="分段控件示例"
          />
          <p className="spec-note">当前值：{view}</p>
        </section>

        <section className="spec-block spec-wide" data-reveal>
          <h2>Table 表格</h2>
          <Table columns={columns} rows={DEMO_ROWS} rowKey={(row) => row.key} ariaLabel="组件示例表格" />
        </section>

        <section className="spec-block" data-reveal>
          <h2>Toast 轻提示</h2>
          <div className="spec-row">
            <Button variant="secondary" icon={<IconSettings size={14} />} onClick={() => toast.success("保存成功")}>
              成功 Toast
            </Button>
            <Button variant="secondary" onClick={() => toast.info("这是一条提示")}>
              信息 Toast
            </Button>
            <Button variant="secondary" onClick={() => toast.error("表单校验失败")}>
              错误 Toast
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

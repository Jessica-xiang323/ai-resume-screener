import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Table, Tag, TextField, toast } from "../../ui";
import type { TableColumn } from "../../ui";
import { IconPlug } from "../../components/Icons";
import {
  feishuAuthStart,
  feishuCreateBitable,
  feishuInit,
  feishuSync,
  getConnectors,
  getFeishuOutbox,
  getFeishuStatus,
} from "../../lib/api";
import type { Connector, FeishuStatus, SyncOutboxItem } from "../../lib/api";
import { formatTime, getErrorMessage, statusLabel } from "../../lib/format";

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function connectionTone(status: string | undefined): "green" | "blue" | "red" | "neutral" {
  if (status === "connected" || status === "synced") return "green";
  if (status === "pending" || status === "running") return "blue";
  if (status === "failed") return "red";
  return "neutral";
}

export function IntegrationsSection() {
  const [status, setStatus] = useState<FeishuStatus | null>(null);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [outbox, setOutbox] = useState<SyncOutboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [bitableName, setBitableName] = useState("AI 简历初筛");
  const [flowUrl, setFlowUrl] = useState<string | null>(null);
  const [flowOutput, setFlowOutput] = useState("");
  const [syncResult, setSyncResult] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [feishuStatus, connectorList, outboxItems] = await Promise.all([
        getFeishuStatus(),
        getConnectors(),
        getFeishuOutbox(),
      ]);
      setStatus(feishuStatus);
      setConnectors(connectorList);
      setOutbox(outboxItems);
      setError(null);
    } catch (cause) {
      if (!silent) setError(getErrorMessage(cause));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(key: string, action: () => Promise<void>) {
    setBusy(key);
    try {
      await action();
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  function handleInit() {
    void runAction("init", async () => {
      const result = await feishuInit();
      const url = safeHttpUrl(result.url);
      setFlowUrl(url);
      setFlowOutput(result.output ?? "");
      toast.info(url ? "已生成应用配置链接，请在新标签页完成授权" : "配置初始化已启动");
    });
  }

  function handleAuth() {
    void runAction("auth", async () => {
      const result = await feishuAuthStart();
      const url = safeHttpUrl(result.url);
      setFlowUrl(url);
      setFlowOutput(result.output ?? "");
      toast.info(url ? "已生成飞书授权链接，请在新标签页完成登录" : "授权流程已启动");
      window.setTimeout(() => void load(true), 2500);
    });
  }

  function handleBitable() {
    if (bitableName.trim().length < 2) {
      toast.error("多维表格名称至少 2 个字符");
      return;
    }
    void runAction("bitable", async () => {
      const result = await feishuCreateBitable(bitableName.trim());
      toast.success(
        result.reused ? "已复用现有飞书多维表格" : "飞书多维表格与双数据表创建成功",
      );
      await load(true);
    });
  }

  function handleSync() {
    void runAction("sync", async () => {
      const result = await feishuSync();
      if (result.disabled) {
        toast.info("飞书同步已在数据源设置中关闭");
      } else {
        const message = `同步完成：处理 ${result.processed}，成功 ${result.synced}，失败 ${result.failed}，跳过 ${result.skipped}`;
        setSyncResult(message);
        toast.success(message);
      }
      await load(true);
    });
  }

  const outboxColumns = useMemo<TableColumn<SyncOutboxItem>[]>(
    () => [
      {
        key: "evaluation",
        header: "评估 / 候选人",
        render: (item) => (
          <div>
            <div className="table-person-name">
              评估 #{item.evaluation_id} · 候选人 #{item.candidate_id}
            </div>
            <div className="table-person-sub">
              岗位 #{item.job_id} · 更新 {formatTime(item.updated_at)}
            </div>
          </div>
        ),
      },
      {
        key: "target",
        header: "目标表",
        width: 130,
        render: (item) => (
          <Tag tone={item.target_table === "passed" ? "green" : "orange"}>
            {item.target_table === "passed" ? "初筛通过跟进" : "人才池"}
          </Tag>
        ),
      },
      {
        key: "status",
        header: "状态",
        width: 100,
        render: (item) => <Tag tone={connectionTone(item.status)}>{statusLabel(item.status)}</Tag>,
      },
      {
        key: "detail",
        header: "详情",
        render: (item) => (
          <div>
            <div className="table-person-sub">
              尝试 {item.attempts} 次
              {item.external_record_id ? ` · 记录 ${item.external_record_id}` : ""}
            </div>
            {item.last_error && <div className="error-text">{item.last_error}</div>}
          </div>
        ),
      },
    ],
    [],
  );

  const meta = status?.meta ?? {};
  const metaEntries = Object.entries(meta).filter(
    ([key]) => key === "base_name" || key === "base_token" || key === "passed_table_id" || key === "talent_table_id",
  );

  return (
    <div className="integrations-layout">
      <section className="form-section">
        <div className="form-section-head">
          <h3>飞书多维表格</h3>
          <p>
            使用官方 lark-cli 完成浏览器授权，一键创建「初筛通过跟进」与「人才池」两张数据表；审核后自动写入待同步队列。
          </p>
        </div>

        {error && (
          <div className="state-panel error">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              重试
            </Button>
          </div>
        )}

        <div className="config-card feishu-card">
          <div className="feishu-status-row">
            <div className="feishu-status-main">
              <span className="feishu-logo">飞</span>
              <div>
                <div className="form-label">飞书连接器</div>
                <div className="form-hint">
                  lark-cli {status?.installed ? "已安装" : "未检测到"} · 登录
                  {status?.connected ? "已连接" : "未连接"} · 状态{" "}
                  {statusLabel(status?.connector_status)}
                </div>
              </div>
            </div>
            <div className="feishu-status-tags">
              <Tag tone={status?.connected ? "green" : "orange"}>
                {status?.connected ? "已授权" : "未授权"}
              </Tag>
              <Tag tone={connectionTone(status?.connector_status)}>
                {statusLabel(status?.connector_status)}
              </Tag>
              <Button
                variant="ghost"
                size="sm"
                loading={loading}
                onClick={() => void load()}
              >
                刷新
              </Button>
            </div>
          </div>

          {metaEntries.length > 0 && (
            <dl className="feishu-meta">
              {metaEntries.map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="feishu-actions">
            <Button variant="secondary" size="sm" loading={busy === "init"} onClick={handleInit}>
              初始化应用配置
            </Button>
            <Button variant="secondary" size="sm" loading={busy === "auth"} onClick={handleAuth}>
              授权登录飞书
            </Button>
            <Button variant="primary" size="sm" loading={busy === "sync"} onClick={handleSync}>
              立即同步待处理记录
            </Button>
          </div>

          {flowUrl && (
            <div className="flow-link-row">
              <a className="flow-link" href={flowUrl} target="_blank" rel="noopener noreferrer">
                打开飞书授权页面 ↗
              </a>
              <Button variant="ghost" size="sm" onClick={() => setFlowUrl(null)}>
                收起
              </Button>
            </div>
          )}
          {flowOutput && (
            <details className="flow-output">
              <summary>查看 CLI 输出</summary>
              <pre className="code-block">{flowOutput}</pre>
            </details>
          )}
          {status?.output && (
            <details className="flow-output">
              <summary>查看 lark-cli 状态输出</summary>
              <pre className="code-block">{status.output}</pre>
            </details>
          )}
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <h3>创建多维表格</h3>
          <p>首次连接后点击创建；系统会创建多维表格及两张同步目标表并保存到连接器状态。</p>
        </div>
        <div className="config-card bitable-card">
          <TextField
            value={bitableName}
            onChange={setBitableName}
            placeholder="多维表格名称"
            aria-label="多维表格名称"
          />
          <Button
            variant="secondary"
            loading={busy === "bitable"}
            onClick={handleBitable}
          >
            一键创建多维表格
          </Button>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <h3>同步队列</h3>
          <p>
            审核通过或加入人才池的评估会出现在这里；自动同步失败时可在此查看错误并重试。
          </p>
        </div>
        {syncResult && <div className="sync-result">{syncResult}</div>}
        <div className="table-panel">
          <div className="table-toolbar">
            <div className="table-toolbar-left">
              <strong className="toolbar-title">最近 50 条</strong>
            </div>
            <Button variant="ghost" size="sm" loading={loading} onClick={() => void load()}>
              刷新队列
            </Button>
          </div>
          <Table
            ariaLabel="飞书同步队列"
            columns={outboxColumns}
            rows={outbox}
            rowKey={(item) => String(item.id)}
            empty="暂无同步记录；审核通过候选人后会产生待同步任务"
          />
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <h3>连接器</h3>
          <p>飞书已可用；Moka、北森与外部人才库已预留适配器，需企业开放平台授权后接入。</p>
        </div>
        <div className="connector-grid">
          {connectors.map((connector) => (
            <div className="connector-card" key={connector.id}>
              <div className="connector-head">
                <span className="connector-icon" aria-hidden="true">
                  <IconPlug size={12} />
                </span>
                <span>{connector.name}</span>
                <Tag tone={connector.available ? connectionTone(connector.status) : "neutral"}>
                  {connector.available ? statusLabel(connector.status) : "未接入"}
                </Tag>
              </div>
              <p>{connector.description}</p>
            </div>
          ))}
          {connectors.length === 0 && !loading && (
            <div className="config-empty">暂无连接器信息</div>
          )}
        </div>
      </section>
    </div>
  );
}

import { useState } from "react";
import { Button, Table, Tag, toast } from "../../ui";
import type { TableColumn } from "../../ui";
import type { ConfigResponse, ConfigVersion } from "../../lib/api";
import { formatTime, getErrorMessage, statusLabel } from "../../lib/format";

interface VersionsSectionProps {
  config: ConfigResponse;
  onRollback: (versionId: number) => Promise<void>;
  onLoadVersion: (version: ConfigVersion) => void;
}

function versionTone(status: string): "blue" | "green" | "neutral" {
  if (status === "published") return "green";
  if (status === "draft") return "blue";
  return "neutral";
}

export function VersionsSection({ config, onRollback, onLoadVersion }: VersionsSectionProps) {
  const [busyId, setBusyId] = useState<number | null>(null);

  async function handleRollback(version: ConfigVersion) {
    const confirmed = window.confirm(
      `确定回滚到 v${version.version} 吗？当前已发布配置会归档，并生成新的已发布版本。`,
    );
    if (!confirmed) return;
    setBusyId(version.id);
    try {
      await onRollback(version.id);
      toast.success(`已回滚到 v${version.version} 并发布`);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  const columns: TableColumn<ConfigVersion>[] = [
    {
      key: "version",
      header: "版本",
      width: 90,
      render: (version) => <strong className="table-person-name">v{version.version}</strong>,
    },
    {
      key: "status",
      header: "状态",
      width: 90,
      render: (version) => (
        <Tag tone={versionTone(version.status)}>{statusLabel(version.status)}</Tag>
      ),
    },
    {
      key: "note",
      header: "说明",
      render: (version) => (
        <div>
          <div className="table-person-name">{version.note || "—"}</div>
          <div className="table-person-sub">
            匹配阈值 {version.data.match_threshold} · 质量阈值 {version.data.quality_threshold} ·{" "}
            {version.data.soft_weights.length} 项权重
          </div>
        </div>
      ),
    },
    {
      key: "time",
      header: "时间",
      width: 130,
      render: (version) => (
        <div>
          <div className="table-person-sub">创建 {formatTime(version.created_at)}</div>
          {version.published_at && (
            <div className="table-person-sub">发布 {formatTime(version.published_at)}</div>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      width: 190,
      align: "right",
      render: (version) => (
        <div className="row-actions">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onLoadVersion(version);
              toast.info(`已将 v${version.version} 载入编辑区，保存草稿后生效`);
            }}
          >
            载入编辑
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busyId === version.id}
            disabled={version.id === config.published.id}
            onClick={() => void handleRollback(version)}
          >
            回滚发布
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <section className="form-section">
        <div className="form-section-head">
          <h3>配置版本历史</h3>
          <p>
            每次保存草稿、发布或回滚都会记录版本。回滚会基于历史版本生成新的已发布版本，不会删除历史。
          </p>
        </div>
        <div className="table-panel">
          <Table
            ariaLabel="配置版本历史"
            columns={columns}
            rows={config.versions}
            rowKey={(version) => String(version.id)}
            empty="暂无配置版本"
          />
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <h3>操作审计</h3>
          <p>最近 50 条配置操作记录。</p>
        </div>
        <div className="config-card audit-list">
          {config.audits.length === 0 && <div className="config-empty">暂无审计记录</div>}
          {config.audits.map((audit) => (
            <div className="audit-row" key={audit.id}>
              <Tag tone="neutral">{audit.action}</Tag>
              <div className="audit-copy">
                <div>{audit.detail || "—"}</div>
                <div className="table-person-sub">
                  {formatTime(audit.created_at)}
                  {audit.config_version_id ? ` · 版本 #${audit.config_version_id}` : ""}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

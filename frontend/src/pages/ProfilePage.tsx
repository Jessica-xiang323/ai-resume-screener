import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { Stack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { IconPlus, IconSpark } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import {
  API_BASE,
  createInvite,
  getDashboard,
  getInvites,
  getJobs,
  getProfileActivity,
  removeAvatar,
  revokeInvite,
  updateDisplayName,
  updateProfile,
  uploadAvatar,
} from "../lib/api";
import type {
  DashboardData,
  InviteCodeInfo,
  JobRequirement,
  ProfileActivityDay,
} from "../lib/api";
import { formatTime, getErrorMessage } from "../lib/format";
import { SegmentedControl, toast } from "../ui";

const INVITE_STATUS: Record<string, { label: string; color: "green" | "gray" | "orange" | "red" }> = {
  active: { label: "可用", color: "green" },
  used: { label: "已用完", color: "gray" },
  expired: { label: "已过期", color: "orange" },
  revoked: { label: "已撤销", color: "red" },
};

type ActivityMode = "day" | "week" | "total";

interface HeatCell {
  date: string;
  count: number;
  value: number;
  level: number;
  empty: boolean;
}

function buildHeatmap(days: ProfileActivityDay[], mode: ActivityMode) {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const lastDate = days.at(-1)?.date ?? new Date().toISOString().slice(0, 10);
  const [year, month, day] = lastDate.split("-").map(Number);
  const end = new Date(Date.UTC(year, month - 1, day));
  const weekday = end.getUTCDay();
  const first = new Date(end);
  first.setUTCDate(end.getUTCDate() - (52 * 7 + weekday));

  const raw: Array<{ date: string; count: number; empty: boolean }> = [];
  for (let col = 0; col < 53; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const date = new Date(first);
      date.setUTCDate(first.getUTCDate() + col * 7 + row);
      const iso = date.toISOString().slice(0, 10);
      const empty = date > end;
      raw.push({ date: iso, count: empty ? 0 : (counts.get(iso) ?? 0), empty });
    }
  }

  const values = raw.map((item) => item.count);
  if (mode === "week") {
    for (let col = 0; col < 53; col += 1) {
      let sum = 0;
      for (let row = 0; row < 7; row += 1) sum += raw[col * 7 + row].count;
      for (let row = 0; row < 7; row += 1) values[col * 7 + row] = raw[col * 7 + row].empty ? 0 : sum;
    }
  } else if (mode === "total") {
    let running = 0;
    for (let index = 0; index < raw.length; index += 1) {
      if (!raw[index].empty) running += raw[index].count;
      values[index] = running;
    }
  }
  const max = Math.max(0, ...values);
  const cells: HeatCell[] = raw.map((item, index) => {
    const value = item.empty ? 0 : values[index];
    let level = 0;
    if (value > 0 && max > 0) {
      const ratio = value / max;
      level = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
    }
    return { ...item, value, level };
  });
  const rawLabels: Array<{ col: number; label: string }> = [];
  let previousMonth = -1;
  for (let col = 0; col < 53; col += 1) {
    const cellDate = cells[col * 7].date;
    const cellMonth = Number(cellDate.slice(5, 7));
    if (cellMonth !== previousMonth) {
      rawLabels.push({ col, label: `${cellMonth}月` });
      previousMonth = cellMonth;
    }
  }
  const labels = rawLabels.filter((item, index) => {
    const next = rawLabels[index + 1];
    return !next || next.col - item.col >= 3;
  });
  const months: string[] = Array(53).fill("");
  for (const item of labels) months[item.col] = item.label;
  return { cells, months };
}

export function ProfilePage() {
  const navigate = useNavigate();
  const { user, refresh, logout } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const displayName = user.display_name?.trim() || user.email.split("@")[0];
  const handle = `@${user.email.split("@")[0]}`;
  const avatarSrc = user.has_avatar
    ? `${API_BASE}/api/users/me/avatar?v=${user.avatar_version ?? 0}`
    : undefined;

  const [summary, setSummary] = useState<DashboardData | null>(null);
  const [jobs, setJobs] = useState<JobRequirement[]>([]);
  const [activity, setActivity] = useState<ProfileActivityDay[]>([]);
  const [activityMode, setActivityMode] = useState<ActivityMode>("day");

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameBusy, setNameBusy] = useState(false);

  const [email, setEmail] = useState(user.email);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const [invites, setInvites] = useState<InviteCodeInfo[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteLabel, setInviteLabel] = useState("");
  const [inviteMaxUses, setInviteMaxUses] = useState("1");
  const [inviteDays, setInviteDays] = useState("7");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [createdCode, setCreatedCode] = useState("");

  useEffect(() => {
    let cancelled = false;
    getDashboard()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch(() => undefined);
    getJobs()
      .then((items) => {
        if (!cancelled) setJobs(items);
      })
      .catch(() => undefined);
    getProfileActivity()
      .then((data) => {
        if (!cancelled) setActivity(data.days);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const loadInvites = useCallback(async () => {
    if (!user.is_superuser) return;
    setInvitesLoading(true);
    setInviteError("");
    try {
      setInvites(await getInvites());
    } catch (cause) {
      setInviteError(getErrorMessage(cause));
    } finally {
      setInvitesLoading(false);
    }
  }, [user.is_superuser]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const heatmap = useMemo(() => buildHeatmap(activity, activityMode), [activity, activityMode]);
  const featuredJobs = jobs.slice(0, 3);

  async function handleAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setAvatarError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setAvatarError("头像仅支持 PNG / JPG / WEBP 图片");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("头像图片不能超过 2MB");
      return;
    }
    setAvatarBusy(true);
    try {
      await uploadAvatar(file);
      await refresh();
      toast.success("头像已更新");
    } catch (cause) {
      setAvatarError(getErrorMessage(cause));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarError("");
    setAvatarBusy(true);
    try {
      await removeAvatar();
      await refresh();
      toast.success("头像已移除");
    } catch (cause) {
      setAvatarError(getErrorMessage(cause));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleSaveName() {
    setNameBusy(true);
    try {
      await updateDisplayName(nameDraft.trim());
      await refresh();
      setEditingName(false);
      toast.success("名称已更新");
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setNameBusy(false);
    }
  }

  async function handleEmailSave() {
    setEmailError("");
    const nextEmail = email.trim().toLowerCase();
    if (!nextEmail) {
      setEmailError("请输入邮箱");
      return;
    }
    setEmailBusy(true);
    try {
      await updateProfile({ email: nextEmail });
      await refresh();
      toast.success("登录邮箱已更新");
    } catch (cause) {
      setEmailError(getErrorMessage(cause));
    } finally {
      setEmailBusy(false);
    }
  }

  async function handlePasswordSave() {
    setPasswordError("");
    if (newPassword.length < 8) {
      setPasswordError("新密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("两次输入的新密码不一致");
      return;
    }
    setPasswordBusy(true);
    try {
      await updateProfile({ password: newPassword });
      await refresh();
      setNewPassword("");
      setConfirmPassword("");
      toast.success("密码已更新");
    } catch (cause) {
      setPasswordError(getErrorMessage(cause));
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleCreateInvite() {
    setInviteError("");
    const maxUses = Number(inviteMaxUses);
    const days = Number(inviteDays);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 100) {
      setInviteError("可用次数需为 1–100 的整数");
      return;
    }
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      setInviteError("有效天数需为 1–90 的整数");
      return;
    }
    setInviteBusy(true);
    try {
      const created = await createInvite({
        label: inviteLabel.trim(),
        max_uses: maxUses,
        expires_in_days: days,
      });
      setCreatedCode(created.code ?? "");
      setInviteLabel("");
      await loadInvites();
      toast.success("邀请码已生成");
    } catch (cause) {
      setInviteError(getErrorMessage(cause));
    } finally {
      setInviteBusy(false);
    }
  }

  async function handleRevokeInvite(id: number) {
    setInviteError("");
    try {
      await revokeInvite(id);
      await loadInvites();
      toast.success("邀请码已撤销");
    } catch (cause) {
      setInviteError(getErrorMessage(cause));
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("邀请码已复制");
    } catch {
      toast.error("复制失败，请手动选择邀请码复制");
    }
  }

  const stats = [
    { label: "候选人", value: summary?.candidates ?? "—" },
    { label: "岗位", value: summary?.jobs ?? "—" },
    { label: "待审核", value: summary?.pending_review ?? "—" },
    { label: "人才池", value: summary?.talent_pool ?? "—" },
    { label: "已同步飞书", value: summary?.synced_feishu ?? "—" },
  ];

  return (
    <div className="profile-page-wrap">
      <Section width="100%" maxWidth={960} padding={8}>
        <Stack gap={6}>
          <div className="profile-hero">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="visually-hidden"
              aria-label="上传头像"
              onChange={(event) => void handleAvatarFile(event)}
            />
            <button
              type="button"
              className="profile-avatar-wrap"
              aria-label={avatarBusy ? "正在上传头像" : "更换头像"}
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Avatar
                name={displayName}
                src={avatarSrc}
                size={96}
                tooltip={false}
              />
              <span className="profile-avatar-edit" aria-hidden="true">
                <IconPlus size={13} />
              </span>
            </button>
            {editingName ? (
              <Stack direction="horizontal" gap={2} vAlign="end" wrap="wrap">
                <TextInput
                  label="显示名称"
                  value={nameDraft}
                  onChange={(value) => setNameDraft(value.slice(0, 64))}
                  placeholder="输入显示名称"
                  width={220}
                />
                <Button
                  variant="primary"
                  size="sm"
                  label="保存"
                  isLoading={nameBusy}
                  onClick={() => void handleSaveName()}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  label="取消"
                  onClick={() => setEditingName(false)}
                />
              </Stack>
            ) : (
              <Stack direction="horizontal" gap={2} vAlign="center" wrap="wrap">
                <Heading level={1}>{displayName}</Heading>
                <Button
                  variant="ghost"
                  size="sm"
                  label="编辑名称"
                  onClick={() => {
                    setNameDraft(user.display_name ?? "");
                    setEditingName(true);
                  }}
                />
              </Stack>
            )}
            <span className="profile-handle">{handle}</span>
            <Text type="supporting" color="secondary">
              点击头像更换（PNG / JPG / WEBP，≤ 2MB）
            </Text>
            {user.has_avatar && (
              <Button
                variant="ghost"
                size="sm"
                label="移除头像"
                isDisabled={avatarBusy}
                onClick={() => void handleRemoveAvatar()}
              />
            )}
            {avatarError && <Banner status="error" title={avatarError} />}
          </div>

          <div className="profile-stats">
            {stats.map((item) => (
              <div className="profile-stat" key={item.label}>
                <span className="profile-stat-value">{String(item.value)}</span>
                <span className="profile-stat-label">{item.label}</span>
              </div>
            ))}
          </div>

          <Stack gap={3}>
            <h2 className="profile-section-title">精选岗位</h2>
            <div className="profile-featured">
              {featuredJobs.length === 0 ? (
                <>
                  <span className="profile-featured-icon">
                    <IconSpark size={24} />
                  </span>
                  <Text type="supporting" color="secondary">
                    还没有岗位，创建岗位后即可开始筛选候选人
                  </Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    label="新建岗位"
                    onClick={() => navigate("/?new=1")}
                  />
                </>
              ) : (
                <div className="profile-featured-list">
                  {featuredJobs.map((job) => (
                    <div
                      key={job.id}
                      className="profile-featured-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/?edit=${job.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") navigate(`/?edit=${job.id}`);
                      }}
                    >
                      <Stack gap={1}>
                        <Text type="body" weight="semibold">
                          {job.title}
                        </Text>
                        <Text type="supporting" color="secondary">
                          {[job.business_unit, job.city].filter(Boolean).join(" · ") || "未填写部门与城市"}
                        </Text>
                      </Stack>
                      <Token
                        label={job.status === "open" ? "招聘中" : job.status === "paused" ? "已暂停" : "已关闭"}
                        color={job.status === "open" ? "green" : "default"}
                        size="sm"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Stack>

          <Stack gap={3}>
            <div className="profile-activity-head">
              <h2 className="profile-section-title">筛选活动</h2>
              <SegmentedControl
                ariaLabel="活动统计方式"
                value={activityMode}
                onChange={setActivityMode}
                options={[
                  { value: "day", label: "每天" },
                  { value: "week", label: "每周" },
                  { value: "total", label: "累计" },
                ]}
              />
            </div>
            <div className="profile-heatmap">
              <div className="profile-heatmap-inner">
                <div className="profile-heatmap-months">
                  {heatmap.months.map((label, index) => (
                    <span key={index} className="profile-heatmap-month">
                      {label}
                    </span>
                  ))}
                </div>
                <div
                  className="profile-heatmap-grid"
                  role="img"
                  aria-label={`过去一年筛选活动，共 ${activity.reduce((sum, item) => sum + item.count, 0)} 条评估`}
                >
                  {heatmap.cells.map((cell, index) => (
                    <span
                      key={`${cell.date}-${index}`}
                      className={`profile-heat-cell${cell.empty ? "" : ` level-${cell.level}`}`}
                      title={cell.empty ? undefined : `${cell.date} · ${cell.value} 次`}
                    />
                  ))}
                </div>
                <div className="profile-heatmap-legend" style={{ marginTop: 8, justifyContent: "flex-end" }}>
                  <span>少</span>
                  {[0, 1, 2, 3, 4].map((level) => (
                    <span key={level} className={`profile-heat-cell level-${level}`} />
                  ))}
                  <span>多</span>
                </div>
              </div>
            </div>
          </Stack>

          <Divider />

          <Stack gap={3}>
            <Stack gap={1}>
              <Heading level={3} accessibilityLevel={2}>
                登录邮箱
              </Heading>
              <Text type="supporting" color="secondary">
                修改后使用新邮箱登录。
              </Text>
            </Stack>
            {emailError && <Banner status="error" title={emailError} />}
            <Stack direction="horizontal" gap={2} vAlign="end" wrap="wrap">
              <TextInput
                label="邮箱"
                type="email"
                value={email}
                onChange={setEmail}
                autoComplete="email"
                width={320}
              />
              <Button
                variant="primary"
                label="保存邮箱"
                isLoading={emailBusy}
                isDisabled={!email.trim() || email.trim() === user.email}
                onClick={() => void handleEmailSave()}
              />
            </Stack>
          </Stack>

          <Divider />

          <Stack gap={3}>
            <Stack gap={1}>
              <Heading level={3} accessibilityLevel={2}>
                修改密码
              </Heading>
              <Text type="supporting" color="secondary">
                至少 8 位，建议包含字母与数字。
              </Text>
            </Stack>
            {passwordError && <Banner status="error" title={passwordError} />}
            <Stack direction="horizontal" gap={2} vAlign="end" wrap="wrap">
              <TextInput
                label="新密码"
                type="password"
                placeholder="至少 8 位"
                value={newPassword}
                onChange={setNewPassword}
                autoComplete="new-password"
                width={220}
              />
              <TextInput
                label="确认新密码"
                type="password"
                placeholder="再次输入新密码"
                value={confirmPassword}
                onChange={setConfirmPassword}
                autoComplete="new-password"
                width={220}
              />
              <Button
                variant="primary"
                label="更新密码"
                isLoading={passwordBusy}
                isDisabled={!newPassword || !confirmPassword}
                onClick={() => void handlePasswordSave()}
              />
            </Stack>
          </Stack>

          {user.is_superuser && (
            <>
              <Divider />
              <Stack gap={3}>
                <Stack gap={1}>
                  <Heading level={3} accessibilityLevel={2}>
                    邀请码
                  </Heading>
                  <Text type="supporting" color="secondary">
                    新账号凭邀请码注册；完整邀请码只在生成时显示一次。
                  </Text>
                </Stack>
                {inviteError && <Banner status="error" title={inviteError} />}
                {createdCode && (
                  <Banner
                    status="success"
                    title="新邀请码已生成（仅显示一次）"
                    description={createdCode}
                    endContent={
                      <Button
                        variant="secondary"
                        size="sm"
                        label="复制"
                        onClick={() => void handleCopyCode(createdCode)}
                      />
                    }
                  />
                )}
                <Stack direction="horizontal" gap={2} vAlign="end" wrap="wrap">
                  <TextInput
                    label="用途"
                    value={inviteLabel}
                    onChange={setInviteLabel}
                    placeholder="例如：新同事入职"
                    width={200}
                  />
                  <TextInput
                    label="可用次数"
                    inputMode="numeric"
                    value={inviteMaxUses}
                    onChange={setInviteMaxUses}
                    width={100}
                  />
                  <TextInput
                    label="有效天数"
                    inputMode="numeric"
                    value={inviteDays}
                    onChange={setInviteDays}
                    width={100}
                  />
                  <Button
                    variant="primary"
                    label="生成"
                    isLoading={inviteBusy}
                    onClick={() => void handleCreateInvite()}
                  />
                </Stack>
                <List hasDividers density="compact">
                  {invitesLoading ? (
                    <ListItem label="正在加载邀请码…" />
                  ) : invites.length === 0 ? (
                    <ListItem label="还没有邀请码" description="生成一个即可邀请新成员注册。" />
                  ) : (
                    invites.map((item) => {
                      const meta = INVITE_STATUS[item.status] ?? {
                        label: item.status,
                        color: "gray" as const,
                      };
                      return (
                        <ListItem
                          key={item.id}
                          label={item.label || "未命名邀请码"}
                          description={`${item.code_hint} · ${item.used_count}/${item.max_uses} 次 · 到期 ${
                            item.expires_at ? formatTime(item.expires_at) : "永久"
                          }`}
                          endContent={
                            <Stack direction="horizontal" gap={2} vAlign="center">
                              <Token label={meta.label} color={meta.color} size="sm" />
                              {item.status === "active" && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  label="撤销"
                                  onClick={() => void handleRevokeInvite(item.id)}
                                />
                              )}
                            </Stack>
                          }
                        />
                      );
                    })
                  )}
                </List>
              </Stack>
            </>
          )}

          <Divider />

          <Stack direction="horizontal" justify="between" vAlign="center" gap={3} wrap="wrap">
            <Text type="supporting" color="secondary">
              ID {user.id} · 创建于 {formatTime(user.created_at)} · 最近登录{" "}
              {formatTime(user.last_login_at)}
            </Text>
            <Button variant="secondary" label="退出登录" onClick={() => void logout()} />
          </Stack>
        </Stack>
      </Section>
    </div>
  );
}

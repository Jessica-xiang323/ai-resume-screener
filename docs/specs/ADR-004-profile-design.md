---
kind: spec
id: spec:ADR-004
status: current
owner: frontend
decides: [frontend:profile-layout, backend:profile-avatar-activity]
verified_by: [frontend/src/pages/ProfilePage.tsx, backend/app/api/profile.py, backend/tests/test_workflow.py]
---

# ADR-004：个人中心采用个人主页布局与头像上传

## 背景

个人中心曾过于简陋（仅表单）或过于繁琐（多卡片堆叠），缺少用户参考的个人主页视觉与头像能力。

## 决策

1. 页面采用参考图的个人主页布局：居中 96px 头像（点击上传 / 移除）、显示名称（可编辑）与 `@handle`、5 项工作台统计条、精选岗位面板（空态新建，点击跳转 `/?edit=<id>` 编辑）、筛选活动热力图（每天 / 每周 / 累计）以及账号设置分区（邮箱 / 密码 / 邀请码 / 退出）。
2. 后端新增 `display_name`、`avatar_version` 字段与启动补列迁移；头像接口仅接受 PNG/JPG/WEBP、≤2MB，Pillow 裁切 256×256 PNG 存 `backend/data/avatars/`，`has_avatar` 控制前端展示。
3. `GET /api/profile/activity` 聚合 `Evaluation.created_at` 生成近一年每日筛选数，热力图月份标签在首月过近时跳过以避免重叠。
4. 邀请码管理保留在个人中心超管可见；普通用户看不到该分区。

## 后果

- 新增 `backend/data/avatars/` 数据目录（gitignore）。
- 热力图依赖 `Evaluation` 数据，空数据时显示空白网格；统计条依赖 dashboard 的 `jobs` 字段。
- 头像读取需要登录 Cookie；跨站或不同源部署需确认 Cookie 属性（SameSite / Secure）。

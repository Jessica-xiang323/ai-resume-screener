import { useRef } from "react";
import type { MouseEvent, ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { useDirtyContext } from "../context/DirtyContext";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import {
  IconBell,
  IconBriefcase,
  IconCheckCircle,
  IconHome,
  IconImport,
  IconList,
  IconPlus,
  IconSearch,
  IconSettings,
  IconUsers,
} from "./Icons";

interface NavItem {
  to: string;
  label: string;
  caption: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "工作台", caption: "Overview", icon: <IconHome size={19} /> },
  { to: "/import", label: "简历导入", caption: "Import", icon: <IconImport size={19} /> },
  { to: "/jobs", label: "岗位需求", caption: "Jobs", icon: <IconBriefcase size={19} /> },
  { to: "/runs", label: "筛选任务", caption: "Runs", icon: <IconList size={19} /> },
  { to: "/candidates", label: "候选人", caption: "Candidates", icon: <IconUsers size={19} /> },
  { to: "/review", label: "审核队列", caption: "Review", icon: <IconCheckCircle size={19} /> },
  { to: "/settings", label: "设置", caption: "Settings", icon: <IconSettings size={19} /> },
];

const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  "/": { title: "工作台", subtitle: "招聘筛选概览" },
  "/import": { title: "简历导入", subtitle: "上传、解析与查看简历" },
  "/jobs": { title: "岗位需求", subtitle: "JD、知识库与岗位配置" },
  "/runs": { title: "筛选任务", subtitle: "批量评估与进度跟踪" },
  "/candidates": { title: "候选人", subtitle: "候选池与评估画像" },
  "/review": { title: "审核队列", subtitle: "人工确认与飞书同步" },
  "/settings": { title: "设置", subtitle: "版本化筛选配置与集成" },
  "/components": { title: "组件规范", subtitle: "Apple HIG 自研组件" },
};

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isDirty } = useDirtyContext();
  const { open: openPalette } = useCommandPalette();
  const meta = PAGE_META[location.pathname] ?? PAGE_META["/"];
  const shellRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const targets = gsap.utils.toArray<HTMLElement>(
        ".brand, .nav-item, .sidebar-bottom, .topbar-heading, .topbar-actions",
        shellRef.current,
      );
      gsap.fromTo(
        targets,
        { autoAlpha: 0, y: 8 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.45,
          ease: "power3.out",
          stagger: 0.045,
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: shellRef },
  );

  function navigateWithGuard(to: string, event?: MouseEvent) {
    if (to === location.pathname) return;
    if (isDirty) {
      const ok = window.confirm("当前有未保存的设置修改，确定要离开此页面吗？");
      if (!ok) {
        event?.preventDefault();
        return;
      }
    }
    event?.preventDefault();
    navigate(to);
  }

  return (
    <div className="app-shell" ref={shellRef}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-logo-wrap">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="AI 初筛工作台"
              className="brand-logo"
            />
          </span>
          <div className="brand-copy">
            <div className="brand-name">AI 初筛工作台</div>
            <div className="brand-sub">Resume Intelligence</div>
          </div>
        </div>

        <div className="nav-label">工作空间</div>
        <nav className="sidebar-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={(event) => navigateWithGuard(item.to, event)}
              className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-text">
                <span className="nav-title">{item.label}</span>
                <span className="nav-caption">{item.caption}</span>
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="new-screening-btn"
            onClick={() => navigateWithGuard("/runs")}
          >
            <IconPlus size={15} />
            <span>开始新筛选</span>
          </button>
          <div className="sidebar-footer">
            <div className="sidebar-footer-title">
              <span className="status-dot" />
              本地后端已连接
            </div>
            <div className="sidebar-footer-desc">
              配置与筛选数据写入 FastAPI 后端，飞书通过 lark-cli 同步。
            </div>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-heading">
            <span className="topbar-kicker">PERSONAL HR WORKSPACE</span>
            <h2>{meta.title}</h2>
            <span className="topbar-sub">{meta.subtitle}</span>
          </div>
          <div className="topbar-actions">
            <button type="button" className="command-trigger" onClick={openPalette}>
              <IconSearch size={14} />
              <span>搜索或跳转</span>
              <kbd>⌘K</kbd>
            </button>
            <span className="status-pill">
              <span className="status-dot" />
              本地后端
            </span>
            <button
              type="button"
              className="icon-button"
              aria-label="查看审核队列"
              onClick={() => navigateWithGuard("/review")}
            >
              <IconBell size={18} />
            </button>
            <div className="user-chip">
              <span className="user-avatar">HR</span>
              <span>招聘官</span>
            </div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

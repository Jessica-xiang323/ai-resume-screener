import { useRef } from "react";
import type { MouseEvent, ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { useAuth } from "../context/AuthContext";
import { useDirtyContext } from "../context/DirtyContext";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import { Avatar } from "@astryxdesign/core/Avatar";
import { IconChat, IconHome, IconSearch, IconSettings, IconUsers } from "./Icons";

interface NavTab {
  key: "home" | "candidates" | "assistant" | "settings";
  to: string;
  label: string;
  icon: ReactNode;
}

const NAV_TABS: NavTab[] = [
  { key: "home", to: "/", label: "工作台", icon: <IconHome size={16} /> },
  { key: "candidates", to: "/candidates", label: "候选人", icon: <IconUsers size={16} /> },
  { key: "assistant", to: "/assistant", label: "助手", icon: <IconChat size={16} /> },
  { key: "settings", to: "/settings", label: "设置", icon: <IconSettings size={16} /> },
];

function activeTab(pathname: string): NavTab["key"] | null {
  if (pathname.startsWith("/candidates")) return "candidates";
  if (pathname.startsWith("/assistant")) return "assistant";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname === "/" || pathname.startsWith("/import") || pathname.startsWith("/runs")) {
    return "home";
  }
  return null;
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isDirty } = useDirtyContext();
  const { user, logout } = useAuth();
  const { open: openPalette } = useCommandPalette();
  const shellRef = useRef<HTMLDivElement>(null);
  const currentTab = activeTab(location.pathname);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const targets = gsap.utils.toArray<HTMLElement>(
        ".app-brand, .top-nav-item, .app-nav-right",
        shellRef.current,
      );
      gsap.fromTo(
        targets,
        { autoAlpha: 0, y: -6 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.4,
          ease: "power3.out",
          stagger: 0.04,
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
    <div className="top-shell" ref={shellRef}>
      <header className="app-nav">
        <div className="app-nav-inner">
          <Link
            to="/"
            className="brand app-brand"
            onClick={(event) => navigateWithGuard("/", event)}
          >
            <span className="brand-logo-wrap app-icon">
              <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" width={28} height={28} />
            </span>
            <span className="brand-name">AI 初筛工作台</span>
          </Link>

          <nav className="top-nav" aria-label="主导航">
            {NAV_TABS.map((tab) => (
              <Link
                key={tab.key}
                to={tab.to}
                className={`top-nav-item${currentTab === tab.key ? " active" : ""}`}
                aria-current={currentTab === tab.key ? "page" : undefined}
                onClick={(event) => navigateWithGuard(tab.to, event)}
              >
                <span className="top-nav-icon">{tab.icon}</span>
                {tab.label}
              </Link>
            ))}
          </nav>

          <div className="app-nav-right">
            <button type="button" className="command-trigger" onClick={openPalette}>
              <IconSearch size={14} />
              <span>搜索</span>
              <kbd>⌘K</kbd>
            </button>
            <Link to="/profile" className="app-user" title={user.email}>
              <Avatar name={user.email} size={20} tooltip={false} />
              <span>{user.email}</span>
            </Link>
            <button type="button" className="nav-logout" onClick={() => void logout()}>
              退出
            </button>
          </div>
        </div>
      </header>

      <main
        className={
          location.pathname.startsWith("/assistant")
            ? "page-content page-content-flush"
            : "page-content"
        }
      >
        <Outlet />
      </main>
    </div>
  );
}

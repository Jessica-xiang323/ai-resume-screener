import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import {
  IconChat,
  IconHome,
  IconImport,
  IconPlus,
  IconSearch,
  IconSettings,
  IconUser,
  IconUsers,
} from "./Icons";

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  icon: ReactNode;
  action: () => void;
}

export function CommandPalette() {
  const { isOpen, close } = useCommandPalette();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<CommandItem[]>(() => {
    const go = (to: string) => {
      navigate(to);
      close();
    };
    return [
      {
        id: "home",
        label: "工作台",
        hint: "待审核候选人与岗位进度",
        icon: <IconHome size={16} />,
        action: () => go("/"),
      },
      {
        id: "candidates",
        label: "候选人",
        hint: "待审核、已通过、人才池与评估画像",
        icon: <IconUsers size={16} />,
        action: () => go("/candidates"),
      },
      {
        id: "import",
        label: "导入简历",
        hint: "上传文件或粘贴简历文本",
        icon: <IconImport size={16} />,
        action: () => go("/import"),
      },
      {
        id: "new-job",
        label: "新建岗位",
        hint: "在工作台打开新建岗位表单",
        icon: <IconPlus size={16} />,
        action: () => go("/?new=1"),
      },
      {
        id: "assistant",
        label: "AI 助手",
        hint: "对话咨询 JD 拆解、筛选标准与面试问题",
        icon: <IconChat size={16} />,
        action: () => go("/assistant"),
      },
      {
        id: "profile",
        label: "个人中心",
        hint: "账号、密码与邀请码管理",
        icon: <IconUser size={16} />,
        action: () => go("/profile"),
      },
      {
        id: "settings",
        label: "设置",
        hint: "筛选分数与飞书同步",
        icon: <IconSettings size={16} />,
        action: () => go("/settings"),
      },
    ];
  }, [navigate, close]);

  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      commands.filter(
        (item) =>
          !normalized ||
          item.label.toLowerCase().includes(normalized) ||
          item.hint.toLowerCase().includes(normalized),
      ),
    [commands, normalized],
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useGSAP(
    () => {
      if (!isOpen || prefersReducedMotion()) return;
      gsap.fromTo(
        ".palette-overlay",
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.2, ease: "power2.out" },
      );
      gsap.fromTo(
        ".palette-panel",
        { autoAlpha: 0, y: -10, scale: 0.98 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.3,
          ease: "power3.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { dependencies: [isOpen], scope: rootRef, revertOnUpdate: true },
  );

  if (!isOpen) return null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (filtered.length ? (index + 1) % filtered.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        filtered.length ? (index - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      filtered[activeIndex]?.action();
    } else if (event.key === "Escape") {
      close();
    }
  }

  return (
    <div className="palette-root" ref={rootRef} role="dialog" aria-modal="true" aria-label="命令面板">
      <div className="palette-overlay" onClick={close} />
      <div className="palette-panel" onKeyDown={handleKeyDown}>
        <div className="palette-search">
          <IconSearch size={17} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索页面或命令…"
            aria-label="搜索命令"
          />
          <kbd>esc</kbd>
        </div>
        <div className="palette-list">
          {filtered.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={`palette-item${index === activeIndex ? " active" : ""}`}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={item.action}
            >
              <span className="palette-item-icon">{item.icon}</span>
              <span className="palette-item-copy">
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </span>
              <kbd>↵</kbd>
            </button>
          ))}
          {filtered.length === 0 && <div className="palette-empty">没有匹配的命令</div>}
        </div>
        <div className="palette-footer">
          <span>↑↓ 选择</span>
          <span>↵ 确认</span>
          <span>esc 关闭</span>
        </div>
      </div>
    </div>
  );
}

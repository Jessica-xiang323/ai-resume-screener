import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { toast } from "../ui";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import {
  IconCheck,
  IconHome,
  IconPlus,
  IconSearch,
  IconSettings,
  IconSpark,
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

  const commands = useMemo<CommandItem[]>(
    () => [
      {
        id: "home",
        label: "工作台",
        hint: "总览与快捷入口",
        icon: <IconHome size={16} />,
        action: () => {
          navigate("/");
          close();
        },
      },
      {
        id: "candidates",
        label: "候选人",
        hint: "浏览候选池、筛选与画像标签",
        icon: <IconUsers size={16} />,
        action: () => {
          navigate("/candidates");
          close();
        },
      },
      {
        id: "settings",
        label: "设置",
        hint: "硬筛规则、软筛权重、标签体系、外部集成",
        icon: <IconSettings size={16} />,
        action: () => {
          navigate("/settings");
          close();
        },
      },
      {
        id: "components",
        label: "组件规范",
        hint: "Apple HIG 自研组件展示",
        icon: <IconSpark size={16} />,
        action: () => {
          navigate("/components");
          close();
        },
      },
      {
        id: "review",
        label: "快速审核",
        hint: "查看待审核候选人",
        icon: <IconCheck size={16} />,
        action: () => {
          close();
          toast.info("审核队列将在接入后端后开放");
        },
      },
      {
        id: "new-job",
        label: "新建岗位需求",
        hint: "界面骨架阶段占位",
        icon: <IconPlus size={16} />,
        action: () => {
          close();
          toast.info("岗位创建将在后续版本接入");
        },
      },
    ],
    [navigate, close],
  );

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
            placeholder="搜索页面、候选人或命令…"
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

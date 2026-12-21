import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useCommandPalette } from "../context/CommandPaletteContext";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import {
  IconBriefcase,
  IconCheckCircle,
  IconHome,
  IconImport,
  IconList,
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

  const commands = useMemo<CommandItem[]>(() => {
    const go = (to: string) => {
      navigate(to);
      close();
    };
    return [
      {
        id: "home",
        label: "工作台",
        hint: "总览、待审核与岗位进度",
        icon: <IconHome size={16} />,
        action: () => go("/"),
      },
      {
        id: "import",
        label: "简历导入",
        hint: "上传或粘贴简历、查看解析结果",
        icon: <IconImport size={16} />,
        action: () => go("/import"),
      },
      {
        id: "jobs",
        label: "岗位需求",
        hint: "维护 JD、结构化要求与岗位知识库",
        icon: <IconBriefcase size={16} />,
        action: () => go("/jobs"),
      },
      {
        id: "new-job",
        label: "新建岗位需求",
        hint: "打开新建岗位表单",
        icon: <IconPlus size={16} />,
        action: () => go("/jobs?new=1"),
      },
      {
        id: "runs",
        label: "筛选任务",
        hint: "运行筛选并查看评估明细",
        icon: <IconList size={16} />,
        action: () => go("/runs"),
      },
      {
        id: "candidates",
        label: "候选人",
        hint: "浏览候选池、画像标签与评估证据",
        icon: <IconUsers size={16} />,
        action: () => go("/candidates"),
      },
      {
        id: "review",
        label: "审核队列",
        hint: "人工确认待审核评估并同步飞书",
        icon: <IconCheckCircle size={16} />,
        action: () => go("/review"),
      },
      {
        id: "settings",
        label: "设置",
        hint: "版本化筛选规则、模型与飞书连接器",
        icon: <IconSettings size={16} />,
        action: () => go("/settings"),
      },
      {
        id: "components",
        label: "组件规范",
        hint: "Apple HIG 自研组件展示",
        icon: <IconSpark size={16} />,
        action: () => go("/components"),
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

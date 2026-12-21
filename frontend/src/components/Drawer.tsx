import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { gsap, prefersReducedMotion, useGSAP } from "../lib/gsap";
import { IconX } from "./Icons";

interface DrawerProps {
  title: string;
  subtitle?: ReactNode;
  leading?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  ariaLabel?: string;
}

export function Drawer({
  title,
  subtitle,
  leading,
  onClose,
  children,
  footer,
  wide = false,
  ariaLabel,
}: DrawerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        ".drawer-backdrop",
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.25, ease: "power2.out" },
      );
      gsap.fromTo(
        panelRef.current,
        { xPercent: 100 },
        { xPercent: 0, duration: 0.44, ease: "power3.out", clearProps: "transform" },
      );
      gsap.fromTo(
        ".drawer-head, .drawer-reveal",
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.35,
          ease: "power2.out",
          stagger: 0.05,
          delay: 0.1,
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: rootRef },
  );

  return (
    <div
      className="drawer-root"
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? title}
    >
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className={`drawer-panel${wide ? " wide" : ""}`} ref={panelRef}>
        <header className="drawer-head">
          {leading}
          <div className="drawer-head-copy">
            <div className="drawer-name">{title}</div>
            {subtitle && <div className="candidate-sub">{subtitle}</div>}
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭">
            <IconX size={15} />
          </button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer className="drawer-actions">{footer}</footer>}
      </aside>
    </div>
  );
}

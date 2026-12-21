import { useLayoutEffect, useRef } from "react";
import { gsap, prefersReducedMotion } from "../lib/gsap";

interface CountUpProps {
  value: number;
  duration?: number;
  className?: string;
}

export function CountUp({ value, duration = 1.1, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (prefersReducedMotion()) {
      element.textContent = String(value);
      return;
    }
    const state = { current: 0 };
    element.textContent = "0";
    const tween = gsap.to(state, {
      current: value,
      duration,
      ease: "power3.out",
      onUpdate: () => {
        element.textContent = String(Math.round(state.current));
      },
      onComplete: () => {
        element.textContent = String(value);
      },
    });
    return () => {
      tween.kill();
    };
  }, [value, duration]);

  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}

import { useRef } from "react";
import type { RefObject } from "react";
import { gsap, ScrollTrigger, prefersReducedMotion, useGSAP } from "../lib/gsap";

/**
 * Shared page motion: staggered section reveal, table row stagger, and
 * scroll-triggered reveals for lower sections. Automatically skipped when
 * the user prefers reduced motion.
 */
export function usePageAnimations<T extends HTMLElement = HTMLDivElement>(
  dependencies: unknown[] = [],
): RefObject<T | null> {
  const scopeRef = useRef<T>(null);

  useGSAP(
    () => {
      const scope = scopeRef.current;
      if (!scope || prefersReducedMotion()) return;

      const reveals = gsap.utils.toArray<HTMLElement>("[data-reveal]", scope);
      if (reveals.length > 0) {
        gsap.fromTo(
          reveals,
          { autoAlpha: 0, y: 16 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.55,
            ease: "power3.out",
            stagger: 0.07,
            delay: 0.02,
            clearProps: "opacity,visibility,transform",
          },
        );
      }

      const rows = gsap.utils.toArray<HTMLElement>(".semi-table-tbody .semi-table-row", scope);
      if (rows.length > 0) {
        gsap.fromTo(
          rows,
          { autoAlpha: 0, y: 8 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.35,
            ease: "power2.out",
            stagger: 0.03,
            delay: 0.14,
            clearProps: "opacity,visibility,transform",
          },
        );
      }

      const scrollReveals = gsap.utils.toArray<HTMLElement>("[data-scroll-reveal]", scope);
      if (scrollReveals.length > 0) {
        gsap.set(scrollReveals, { autoAlpha: 0, y: 22 });
        ScrollTrigger.batch(scrollReveals, {
          start: "top 92%",
          once: true,
          onEnter: (batch) => {
            gsap.to(batch, {
              autoAlpha: 1,
              y: 0,
              duration: 0.6,
              ease: "power3.out",
              stagger: 0.08,
              overwrite: true,
              clearProps: "opacity,visibility,transform",
            });
          },
        });
      }

      gsap.delayedCall(0.15, () => ScrollTrigger.refresh());
    },
    { scope: scopeRef, dependencies, revertOnUpdate: true },
  );

  return scopeRef;
}

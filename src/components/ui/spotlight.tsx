"use client";

import { useEffect, useRef } from "react";

/**
 * A soft glow that follows the pointer across its parent card. Drop it inside any element that has
 * `relative overflow-hidden group/spot`. It only appears on devices that can hover, so touch screens stay clean.
 */
export function SpotlightGlow({ tone = "brand" }: { tone?: "brand" | "ai" }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const move = (e: PointerEvent) => {
      const r = parent.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    parent.addEventListener("pointermove", move, { passive: true });
    return () => parent.removeEventListener("pointermove", move);
  }, []);
  const c = tone === "ai" ? "--c-ai-500" : "--c-brand-600";
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 [@media(hover:hover)]:group-hover/spot:opacity-100"
      style={{ background: `radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), rgb(var(${c}) / 0.13), transparent 70%)` }}
    />
  );
}

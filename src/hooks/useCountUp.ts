import { useEffect, useRef, useState } from "react";

/**
 * Animate a number from 0 → target once, when the element first scrolls into
 * view. Returns [displayValue, ref]. Non-numeric suffixes (%, +) are preserved.
 * Honors prefers-reduced-motion by snapping straight to the target.
 */
export function useCountUp(target: string, durationMs = 1100) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [text, setText] = useState("0");
  const done = useRef(false);

  // split "100%" → 100 + "%", "19" → 19 + ""
  const match = target.match(/^(\d+(?:\.\d+)?)(.*)$/);
  const end = match ? parseFloat(match[1]) : NaN;
  const suffix = match ? match[2] : "";
  const decimals = match && match[1].includes(".") ? 1 : 0;

  useEffect(() => {
    if (!match || Number.isNaN(end)) {
      setText(target);
      return;
    }
    const el = ref.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = () => {
      if (done.current) return;
      done.current = true;
      if (reduce) {
        setText(end.toFixed(decimals) + suffix);
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / durationMs);
        // easeOutCubic
        const e = 1 - Math.pow(1 - p, 3);
        setText((e * end).toFixed(decimals) + suffix);
        if (p < 1) requestAnimationFrame(tick);
        else setText(end.toFixed(decimals) + suffix);
      };
      requestAnimationFrame(tick);
    };

    const main = document.getElementById("scroll-main");
    const oy = main ? getComputedStyle(main).overflowY : "visible";
    const scrollRoot =
      main && (oy === "auto" || oy === "scroll") &&
      main.scrollHeight > main.clientHeight + 4
        ? main
        : null;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          io.disconnect();
        }
      },
      { root: scrollRoot, threshold: 0.4 }
    );
    io.observe(el);
    // Fallback: if it never intersects (e.g. very short page), reveal shortly.
    const t = window.setTimeout(run, 900);
    return () => {
      io.disconnect();
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return [text, ref] as const;
}

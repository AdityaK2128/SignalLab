import { useEffect, useRef } from "react";

export type DrawFn = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  dt: number
) => void;

/**
 * A self-sizing, HiDPI-correct canvas.
 *
 * - `animate: true`  → runs a requestAnimationFrame loop (default).
 * - `animate: false` → paints once per React render and on resize, so static
 *   plots redraw whenever their props (closed over by `draw`) change.
 *
 * Inside `draw`, 1 unit === 1 CSS pixel (the context is pre-scaled by DPR).
 */
export function useCanvas(draw: DrawFn, animate = true) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });

  // --- sizing + (optional) animation loop ---
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctxRef.current = ctx;

    const paintStatic = () => {
      const { w, h, dpr } = sizeRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (w < 64 || h < 64) return; // skip degenerate sizes (see note below)
      try {
        drawRef.current(ctx, w, h, 0, 0);
      } catch (e) {
        console.error("[useCanvas] static draw threw:", e);
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      sizeRef.current = { w, h, dpr };
      if (!animate) paintStatic();
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    if (!animate) {
      return () => ro.disconnect();
    }

    let raf = 0;
    const start = performance.now();
    let last = start;
    let loggedErr = false;
    const frame = (now: number) => {
      const { w, h, dpr } = sizeRef.current;
      const t = (now - start) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // Skip degenerate frames (a screen mid-reveal can momentarily be ~0px):
      // many draws derive radii like (size/2 - 6) that go negative and throw.
      if (w < 64 || h < 64) {
        raf = requestAnimationFrame(frame);
        return;
      }
      try {
        drawRef.current(ctx, w, h, t, dt);
      } catch (e) {
        // Don't let one bad frame kill the whole animation loop; surface it once.
        if (!loggedErr) {
          loggedErr = true;
          console.error("[useCanvas] draw threw:", e);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [animate]);

  // --- static mode: repaint on every render (prop changes) ---
  useEffect(() => {
    if (animate) return;
    const ctx = ctxRef.current;
    if (!ctx) return;
    const { w, h, dpr } = sizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (w < 64 || h < 64) return;
    try {
      drawRef.current(ctx, w, h, 0, 0);
    } catch (e) {
      console.error("[useCanvas] static draw threw:", e);
    }
  });

  return ref;
}

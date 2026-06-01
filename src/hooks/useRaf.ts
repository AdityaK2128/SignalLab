import { useEffect, useRef } from "react";

/**
 * Run a callback every animation frame while `active` is true.
 * The callback receives (timeSeconds, dtSeconds).
 */
export function useRaf(
  callback: (t: number, dt: number) => void,
  active = true
) {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let start = performance.now();
    let last = start;
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      const dt = (now - last) / 1000;
      last = now;
      cbRef.current(t, dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

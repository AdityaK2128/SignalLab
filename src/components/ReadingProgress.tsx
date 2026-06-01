import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * A thin top-of-page bar that fills as you scroll through a lesson.
 *
 * Robustness notes: the app scrolls inside #scroll-main on wide screens but the
 * window on narrow ones, and lazy lessons mount after first paint — so we don't
 * pick a single scroller at mount. We listen on both (capture phase) and, each
 * frame, measure whichever element is actually scrollable. Hidden on the home
 * page where progress isn't meaningful.
 */
export function ReadingProgress() {
  const ref = useRef<HTMLDivElement | null>(null);
  const { pathname } = useLocation();
  const show = pathname.startsWith("/lesson/");

  useEffect(() => {
    if (!show) return;
    const el = ref.current;
    if (!el) return;

    let raf = 0;
    const measure = () => {
      raf = 0;
      const main = document.getElementById("scroll-main");
      // Choose the element that genuinely scrolls right now.
      let max = 0;
      let top = 0;
      if (main && main.scrollHeight > main.clientHeight + 4) {
        max = main.scrollHeight - main.clientHeight;
        top = main.scrollTop;
      } else {
        const d = document.documentElement;
        max = d.scrollHeight - d.clientHeight;
        top = window.scrollY || d.scrollTop;
      }
      const p = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
      el.style.setProperty("--p", p.toString());
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };

    // capture:true catches scroll events from the inner #scroll-main container
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);

    measure();
    // re-measure as lazy content expands the page
    const timers = [200, 600, 1200].map((ms) => window.setTimeout(measure, ms));

    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true } as any);
      window.removeEventListener("resize", onScroll);
      timers.forEach(clearTimeout);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [show, pathname]);

  if (!show) return null;
  return <div className="read-progress" ref={ref} aria-hidden="true" />;
}

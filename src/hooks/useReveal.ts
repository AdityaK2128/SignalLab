import { useEffect } from "react";

/* =========================================================================
   useScrollReveal — reveal elements as they scroll into view, WITHOUT having
   to touch every lesson file.

   Implementation note: the app scrolls inside #scroll-main on wide screens but
   the window on narrow ones, and lazy lessons mount after first paint — so an
   IntersectionObserver root chosen once at mount is unreliable. Instead we use
   a plain rect check on each scroll/resize frame, which is root-agnostic and
   rock-solid. It runs only while there are still-hidden elements, then idles.

   - Tags a set of selectors with `.reveal` (hidden) then `.in-view` (shown).
   - A MutationObserver catches async lesson content; re-scan on route change.
   - Respects prefers-reduced-motion (reveal everything instantly).
   - Hidden state only applies under html.motion-on, so without JS nothing hides.
   ========================================================================= */

const SELECTORS = [
  ".lesson-section",
  ".callout",
  ".sim",
  ".screen",
  ".ctl-panel",
  ".lesson-card",
  ".feature",
  ".part-block",
  ".section-head",
  ".home-foot",
  ".try-this",
  ".dropzone",
  ".lesson-nav-card",
  ".katex-display",
].join(",");

export function useScrollReveal(deps: unknown[] = []) {
  useEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const root = document.documentElement;
    root.classList.add("motion-on");

    if (reduce) {
      document
        .querySelectorAll(SELECTORS)
        .forEach((el) => el.classList.add("reveal", "in-view"));
      return;
    }

    let groupSeq = 0; // gives cascading delay to items revealed in one frame
    let raf = 0;

    const viewportH = () =>
      window.innerHeight || document.documentElement.clientHeight;

    const reveal = (el: HTMLElement, stagger: number) => {
      el.style.setProperty("--reveal-delay", `${Math.min(stagger, 6) * 70}ms`);
      el.classList.add("in-view");
    };

    // Reveal anything whose top has entered the lower ~92% of the viewport.
    const check = () => {
      raf = 0;
      const vh = viewportH();
      const trigger = vh * 0.92;
      let revealedThisPass = 0;
      const pending = document.querySelectorAll<HTMLElement>(
        ".reveal:not(.in-view)"
      );
      pending.forEach((el) => {
        const r = el.getBoundingClientRect();
        // visible if its top is above the trigger line AND its bottom is below 0
        if (r.top < trigger && r.bottom > -40) {
          reveal(el, revealedThisPass);
          revealedThisPass += 1;
        }
      });
      if (revealedThisPass > 0) groupSeq += 1;
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };

    const register = (el: Element) => {
      if (!el.classList.contains("reveal")) el.classList.add("reveal");
    };
    const scan = () => {
      document.querySelectorAll(SELECTORS).forEach(register);
      onScroll(); // re-evaluate visibility after new content
    };

    // initial pass (after a frame so layout + lazy content settle a bit)
    scan();
    requestAnimationFrame(() => requestAnimationFrame(check));

    // listen on every plausible scroller + the window (capture covers nested)
    const main = document.getElementById("scroll-main");
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    if (main) main.addEventListener("scroll", onScroll, { passive: true });

    // catch async-mounted (lazy) lesson content
    const mo = new MutationObserver(() => scan());
    mo.observe(main || document.body, { childList: true, subtree: true });

    // a few delayed re-checks cover lazy lessons that mount late
    const timers = [150, 450, 1000, 1600].map((ms) =>
      window.setTimeout(check, ms)
    );

    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true } as any);
      window.removeEventListener("resize", onScroll);
      if (main) main.removeEventListener("scroll", onScroll);
      mo.disconnect();
      timers.forEach(clearTimeout);
      if (raf) cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";

/**
 * The page scrolls inside one persistent element, so without help a new page opens at the old
 * offset and going back loses your place. On a phone this: opens new pages at the top, restores
 * the offset when going back, and returns to a main section's last offset from the bottom bar.
 * Data loads after navigation, so a restore waits (briefly) for the page to grow tall enough.
 */
export function useScrollRestoration(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  const { key, pathname } = useLocation();
  const navType = useNavigationType();
  const byKey = useRef(new Map<string, number>());
  const byPath = useRef(new Map<string, number>());
  const current = useRef({ key, pathname });

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const onScroll = () => {
      byKey.current.set(current.current.key, el.scrollTop);
      byPath.current.set(current.current.pathname, el.scrollTop);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
    };
  }, [ref, enabled]);

  useLayoutEffect(() => {
    current.current = { key, pathname };
    const el = ref.current;
    if (!el || !enabled) return;
    const primary = /^\/[^/]+$/.test(pathname);
    const target =
      navType === NavigationType.Pop
        ? (byKey.current.get(key) ?? 0)
        : primary
          ? (byPath.current.get(pathname) ?? 0)
          : 0;
    el.scrollTop = target;
    if (target === 0) return;

    // Wait for the page to be tall enough, unless the user takes over.
    let done = false;
    const stop = () => {
      done = true;
      observer.disconnect();
      window.clearTimeout(timer);
      el.removeEventListener("touchstart", stop);
      el.removeEventListener("wheel", stop);
    };
    const apply = () => {
      if (done) return;
      el.scrollTop = target;
      if (Math.abs(el.scrollTop - target) < 1) stop();
    };
    const observer = new ResizeObserver(apply);
    const inner = el.firstElementChild ?? el;
    observer.observe(inner);
    const timer = window.setTimeout(stop, 1500);
    el.addEventListener("touchstart", stop, { passive: true });
    el.addEventListener("wheel", stop, { passive: true });
    return stop;
  }, [key, pathname, navType, ref, enabled]);
}

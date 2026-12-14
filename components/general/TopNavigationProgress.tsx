"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const NAV_START_EVENT = "lms:nav-start";
const NAV_END_EVENT = "lms:nav-end";
const SAFETY_TIMEOUT_MS = 12000;

/**
 * Signal that an in-app route transition has started so the indeterminate top bar sweeps immediately.
 */
export function triggerNavigationStart() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_START_EVENT));
  }
}

/**
 * Signal that a route transition or loading boundary has finished rendering.
 */
export function triggerNavigationEnd() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_END_EVENT));
  }
}

/**
 * Mounted inside `loading.tsx` Suspense fallbacks so programmatic `router.push()`
 * and server `redirect()` transitions keep the sweeping bar visible until data resolves.
 */
export function RouteLoadingSignal() {
  useEffect(() => {
    triggerNavigationStart();
    return () => {
      triggerNavigationEnd();
    };
  }, []);

  return null;
}

/**
 * Android Developers-style indeterminate luminous progress bar fixed at the top of the viewport.
 */
export function TopNavigationProgress() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [runId, setRunId] = useState(0);

  const visibleRef = useRef(false);
  const pendingClickRef = useRef(false);
  const activeLoadersRef = useRef(0);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showBar = useCallback(() => {
    if (!visibleRef.current) {
      visibleRef.current = true;
      setRunId((n) => n + 1);
      setVisible(true);
    }
  }, []);

  const hideBar = useCallback(() => {
    visibleRef.current = false;
    setVisible(false);
  }, []);

  const clearTimers = useCallback(() => {
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const syncVisibility = useCallback(() => {
    const shouldShow = pendingClickRef.current || activeLoadersRef.current > 0;
    if (shouldShow) {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      showBar();
      if (!safetyTimerRef.current) {
        safetyTimerRef.current = setTimeout(() => {
          pendingClickRef.current = false;
          activeLoadersRef.current = 0;
          safetyTimerRef.current = null;
          hideBar();
        }, SAFETY_TIMEOUT_MS);
      }
    } else {
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      // Slight fade-out delay prevents abrupt flicker between streaming stages
      hideTimerRef.current = setTimeout(() => {
        if (!pendingClickRef.current && activeLoadersRef.current <= 0) {
          hideBar();
        }
      }, 120);
    }
  }, [hideBar, showBar]);

  // Route committed: clear click pending state (stays visible if a loading.tsx boundary is still mounted)
  useEffect(() => {
    pendingClickRef.current = false;
    syncVisibility();
  }, [pathname, syncVisibility]);

  useEffect(() => {
    const handleNavStart = () => {
      activeLoadersRef.current += 1;
      syncVisibility();
    };

    const handleNavEnd = () => {
      activeLoadersRef.current = Math.max(0, activeLoadersRef.current - 1);
      syncVisibility();
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      let dest: URL;
      try {
        dest = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (dest.protocol !== "http:" && dest.protocol !== "https:") return;
      if (dest.origin !== window.location.origin) return;

      const currentUrl = new URL(window.location.href);
      if (dest.pathname === currentUrl.pathname) {
        return;
      }

      pendingClickRef.current = true;
      syncVisibility();
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        clearTimers();
        pendingClickRef.current = false;
        activeLoadersRef.current = 0;
        hideBar();
      }
    };

    window.addEventListener(NAV_START_EVENT, handleNavStart);
    window.addEventListener(NAV_END_EVENT, handleNavEnd);
    document.addEventListener("click", handleClick, { capture: true });
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      clearTimers();
      window.removeEventListener(NAV_START_EVENT, handleNavStart);
      window.removeEventListener(NAV_END_EVENT, handleNavEnd);
      document.removeEventListener("click", handleClick, { capture: true });
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [clearTimers, hideBar, syncVisibility]);

  return (
    <div
      aria-hidden={!visible}
      className={`fixed top-0 left-0 right-0 z-[9999] h-[3px] pointer-events-none overflow-hidden transition-opacity duration-150 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {visible && (
        <div key={runId} className="relative h-full w-full bg-primary/15">
          <div className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-primary/60 via-primary to-sky-400 shadow-[0_0_10px_var(--primary)] animate-top-loader-primary" />
          <div className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-primary/50 via-sky-400 to-primary shadow-[0_0_8px_var(--primary)] animate-top-loader-secondary" />
        </div>
      )}
    </div>
  );
}

import { useLayoutEffect, useRef } from "react";

/** Standalone iOS can resize/pan the visible viewport without resizing 100dvh. */
export function useVisibleViewport(active = true) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    const viewport = window.visualViewport;
    if (!active || !element || !viewport) return;

    const fit = () => {
      element.style.setProperty("--wallet-visible-height", `${viewport.height}px`);
      element.style.setProperty("--wallet-visible-top", `${viewport.offsetTop}px`);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [active]);

  return ref;
}

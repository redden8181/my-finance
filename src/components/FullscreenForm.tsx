import { useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useVisibleViewport } from "./useVisibleViewport";

export function FullscreenForm({ children, label }: { children: ReactNode; label: string }) {
  const viewportRef = useVisibleViewport();

  useLayoutEffect(() => {
    const background = document.getElementById("root");
    if (!background) return;
    const alreadyInert = background.hasAttribute("inert");
    background.setAttribute("inert", "");
    return () => {
      if (!alreadyInert) background.removeAttribute("inert");
    };
  }, []);

  return createPortal(
    <div
      ref={viewportRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="wallet-visible-viewport wallet-fullscreen fixed inset-x-0 z-[60] mx-auto w-full max-w-[430px] animate-sheet touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain bg-bg"
    >
      <div className="flex h-full flex-col">{children}</div>
    </div>,
    document.body,
  );
}

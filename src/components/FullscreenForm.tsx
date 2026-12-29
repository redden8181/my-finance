import { useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EdgeActionButton } from "./EdgeActionButton";
import { useVisibleViewport } from "./useVisibleViewport";

export function FullscreenForm({ children, label, onHome }: { children: ReactNode; label: string; onHome: () => void }) {
  const viewportRef = useVisibleViewport();

  useLayoutEffect(() => {
    const background = document.getElementById("root");
    if (!background) return;
    const page = document.documentElement;
    const alreadyInert = background.hasAttribute("inert");
    page.setAttribute("data-wallet-fullscreen-active", "");
    background.setAttribute("inert", "");
    return () => {
      page.removeAttribute("data-wallet-fullscreen-active");
      if (!alreadyInert) background.removeAttribute("inert");
    };
  }, []);

  return createPortal(
    <>
      {/* The form fits above the keyboard, but its opaque backdrop must not shrink. */}
      <div aria-hidden="true" className="wallet-fullscreen-cover fixed inset-0 z-[59] touch-none bg-bg" />
      <div
        ref={viewportRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="wallet-visible-viewport wallet-fullscreen fixed inset-x-0 z-[60] mx-auto w-full max-w-[430px] animate-sheet touch-pan-y overflow-hidden overscroll-contain bg-bg"
      >
        <div className="flex h-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain">{children}</div>
        <EdgeActionButton home={false} inForm onActivate={() => { (document.activeElement as HTMLElement | null)?.blur(); onHome(); }} />
      </div>
    </>,
    document.body,
  );
}

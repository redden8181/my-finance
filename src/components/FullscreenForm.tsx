import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EdgeActionButton } from "./EdgeActionButton";
import { useVisibleViewport } from "./useVisibleViewport";

import { registerWalletOverlay, isTopWalletOverlay } from "./walletOverlay";

export function FullscreenForm({ children, label, onHome, back = false }: { children: ReactNode; label: string; onHome: () => void; back?: boolean }) {
  const viewportRef = useVisibleViewport();

  const closeRef=useRef(onHome);
  closeRef.current=onHome;
  useLayoutEffect(() => {
    const panel=viewportRef.current;
    if(!panel)return;
    const release=registerWalletOverlay(panel,"full");
    const escape=(event: KeyboardEvent)=>{if(event.key==="Escape"&&isTopWalletOverlay(panel)){event.preventDefault();(document.activeElement as HTMLElement|null)?.blur();closeRef.current();}};
    window.addEventListener("keydown",escape);
    return ()=>{window.removeEventListener("keydown",escape);release();};
  }, [viewportRef]);

  return createPortal(
    <>
      {/* The form fits above the keyboard, but its opaque backdrop must not shrink. */}
      <div aria-hidden="true" className="wallet-fullscreen-cover fixed inset-0 z-[59] touch-none bg-bg" />
      <div
        ref={viewportRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="wallet-visible-viewport wallet-fullscreen fixed inset-x-0 z-[60] mx-auto w-full max-w-[430px] touch-pan-y overflow-hidden overscroll-contain bg-bg"
      >
        <div className="wallet-silk-form-scroll flex h-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain">{children}</div>
        <EdgeActionButton home={false} inForm back={back} onActivate={() => { (document.activeElement as HTMLElement | null)?.blur(); onHome(); }} />
      </div>
    </>,
    document.body,
  );
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { compactSheetKeyboardInset } from "../utils/compactSheetViewport";
import { registerWalletOverlay, isTopWalletOverlay } from "./walletOverlay";

const CLOSE_ANIM_MS = 220;
const CLOSE_THRESHOLD = 110;

/**
 * Нижняя шторка рендерится в document.body через Portal.
 * Это не даёт анимированным родителям ломать position: fixed в iOS Safari.
 */
export function CompactSheet({
  open,
  onClose,
  children, label="Подробности",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const panel=viewportRef.current;
    if(!open||!panel)return;
    const vv=window.visualViewport;
    const fit=()=>{
      const focused=document.activeElement;
      const editing=focused instanceof HTMLElement && panel.contains(focused) && (focused.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]),textarea,[contenteditable=true]"));
      const inset=vv?compactSheetKeyboardInset(window.innerHeight,vv.height,vv.offsetTop,editing):0;
      panel.style.setProperty("--wallet-compact-keyboard-inset",`${inset}px`);
    };
    fit();vv?.addEventListener("resize",fit);vv?.addEventListener("scroll",fit);window.addEventListener("resize",fit);panel.addEventListener("focusin",fit);panel.addEventListener("focusout",fit);
    return ()=>{vv?.removeEventListener("resize",fit);vv?.removeEventListener("scroll",fit);window.removeEventListener("resize",fit);panel.removeEventListener("focusin",fit);panel.removeEventListener("focusout",fit);};
  },[open]);
  useLayoutEffect(()=>{const panel=viewportRef.current;if(!open||!panel)return;return registerWalletOverlay(panel,"compact");},[open,viewportRef]);
  const [entered, setEntered] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [closing, setClosing] = useState(false);
  const startY = useRef<number | null>(null);
  const startTime = useRef(0);
  const moved = useRef(0);
  const closeTimer = useRef<number>(0);

  useEffect(() => {
    if (!open) {
      startY.current = null;
      setEntered(false);
      setDragY(0);
      setDragging(false);
      setClosing(false);
      return;
    }

    setEntered(false);
    setDragY(0);
    setDragging(false);
    setClosing(false);

    // Два кадра гарантируют переход 100% → 0 даже в standalone Safari.
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setEntered(true));
    });

    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.clearTimeout(closeTimer.current);
      closeTimer.current = 0;
    };
  }, [open]);

  const requestClose = useCallback(() => {
    if (closeTimer.current) return;
    startY.current = null;
    setClosing(true);
    setDragging(false);
    setDragY(0);
    setEntered(false);
    closeTimer.current = window.setTimeout(onClose, CLOSE_ANIM_MS);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && viewportRef.current && isTopWalletOverlay(viewportRef.current)) requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, requestClose,viewportRef]);

  if (!open || typeof document === "undefined") return null;

  const onPointerDown = (event: React.PointerEvent) => {
    if (closing) return;
    startY.current = event.clientY;
    startTime.current = performance.now();
    moved.current = 0;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (startY.current === null || closing) return;
    const delta = event.clientY - startY.current;
    moved.current = Math.max(moved.current, Math.abs(delta));
    setDragY(delta > 0 ? delta : delta / 6);
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (startY.current === null || closing) return;
    const delta = event.clientY - startY.current;
    startY.current = null;
    event.preventDefault();
    setDragging(false);

    const isTap = Math.max(moved.current, Math.abs(delta)) < 8 && performance.now() - startTime.current < 400;
    if (isTap || delta > CLOSE_THRESHOLD) requestClose();
    else setDragY(0);
  };

  const progress = Math.min(1, Math.max(0, dragY / 320));
  const panelOffset =
    dragging || dragY !== 0 ? `${Math.max(dragY, -12)}px` : entered ? "0px" : "100%";
  const scrimOpacity = entered && !closing ? 1 - progress * 0.75 : 0;

  return createPortal(
    <div ref={viewportRef} className="fixed inset-0 z-[100] overflow-hidden overscroll-contain wallet-compact-overlay" role="dialog" aria-modal="true" aria-label={label}>
      <div
        className="absolute inset-0 touch-none backdrop-blur-[3px]"
        style={{
          background: "var(--sheet-scrim)",
          opacity: scrimOpacity,
          transition: dragging ? "none" : `opacity ${CLOSE_ANIM_MS}ms ease`,
        }}
        onClick={requestClose}
      />
      <div
        className="absolute inset-x-0 mx-auto w-full max-w-[430px]"
        data-wallet-compact-panel
        style={{
          bottom: "var(--wallet-compact-keyboard-inset, 0px)",
          transform: `translate3d(0, ${panelOffset}, 0)`,
          WebkitTransform: `translate3d(0, ${panelOffset}, 0)`,
          transition: dragging
            ? "none"
            : `transform ${CLOSE_ANIM_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
          WebkitTransition: dragging
            ? "none"
            : `-webkit-transform ${CLOSE_ANIM_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
          willChange: "transform",
        }}
      >
        <div className="wallet-sheet-panel touch-pan-y overflow-x-hidden overflow-y-auto overscroll-x-none overscroll-y-contain no-scrollbar rounded-t-[26px] border-t border-line bg-surface pb-safe shadow-[0_-20px_60px_-20px_rgba(0,0,0,0.5)]">
          <div
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              startY.current = null;
              setDragging(false);
              setDragY(0);
            }}
            onClick={(event) => {
              // Consume only the click generated by the handle gesture, not
              // future clicks elsewhere in the document after unmount.
              event.stopPropagation();
            }}
            className="flex cursor-grab touch-none justify-center pt-3 pb-2 active:cursor-grabbing"
            role="button"
            aria-label="Закрыть"
          >
            <span
              className={`h-1.5 rounded-full transition-all duration-200 ${
                dragging ? "w-14 bg-muted" : "w-10 bg-line"
              }`}
            />
          </div>
          <div className="px-5 pb-5">{children}</div>
        </div>
      </div>
    </div>,
    document.body
  );
}
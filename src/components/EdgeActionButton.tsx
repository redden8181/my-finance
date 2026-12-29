import { createContext, useContext, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { House, Plus } from "lucide-react";

const POSITION_KEY = "koshelek_edge_action_position_v1";
const DEFAULT_POSITION = 51;
const clampPosition = (value: number) => Math.min(100, Math.max(0, value));

function readPosition() {
  try {
    const raw = localStorage.getItem(POSITION_KEY);
    if (raw !== null && raw.trim() !== "") {
      const value = Number(raw);
      if (Number.isFinite(value)) return clampPosition(value);
    }
  } catch { /* The button still works with blocked storage. */ }
  return DEFAULT_POSITION;
}

const PositionContext = createContext<{ position: number; setPosition: (position: number) => void } | null>(null);

export function EdgeActionPositionProvider({children}: {children: ReactNode}) {
  const [position,setPosition]=useState(readPosition);
  return <PositionContext.Provider value={{position,setPosition}}>{children}</PositionContext.Provider>;
}

export function EdgeActionButton({ home, hidden = false, onActivate, inForm = false }: { home: boolean; hidden?: boolean; onActivate: () => void; inForm?: boolean }) {
  const shared = useContext(PositionContext);
  const [fallbackPosition, setFallbackPosition] = useState(readPosition);
  const {position,setPosition}=shared ?? {position:fallbackPosition,setPosition:setFallbackPosition};
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    centerY: number;
    height: number;
    initial: number;
    next: number;
    moved: boolean;
  } | null>(null);
  const ignoreClick = useRef(false);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const container = inForm ? event.currentTarget.parentElement?.getBoundingClientRect() : undefined;
    ignoreClick.current = false;
    gesture.current = {
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      centerY: rect.top + rect.height / 2 - (container?.top ?? 0), height: container?.height ?? window.innerHeight, initial: position, next: position, moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < 7) return;
    g.moved = true;
    ignoreClick.current = true;
    setDragging(true);
    g.next = clampPosition((g.centerY + dy) / Math.max(1, g.height) * 100);
    setPosition(g.next);
  };

  const finish = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
    if (cancelled) {
      ignoreClick.current = true;
      if (g.moved) setPosition(g.initial);
    } else if (g.moved) {
      ignoreClick.current = true;
      try { localStorage.setItem(POSITION_KEY, String(g.next)); } catch { /* Keep in-memory position. */ }
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return <button
    type="button"
    hidden={hidden}
    aria-label={home ? "Добавить операцию" : "Назад на главную"}
    aria-haspopup={home ? "dialog" : undefined}
    className="wallet-edge-action focus-visible:outline-2 focus-visible:outline-accent"
    data-in-form={inForm ? "true" : undefined}
    data-dragging={dragging}
    style={{ top: `clamp(min(calc(env(safe-area-inset-top) + 82px), 50%), ${position}%, max(50%, calc(100% - env(safe-area-inset-bottom) - 48px)))` }}
    onPointerDown={handlePointerDown}
    onPointerMove={handlePointerMove}
    onPointerUp={(event) => finish(event)}
    onPointerCancel={(event) => finish(event, true)}
    onLostPointerCapture={(event) => finish(event, true)}
    onContextMenu={(event) => event.preventDefault()}
    onClick={(event) => {
      if (ignoreClick.current && event.detail !== 0) { ignoreClick.current = false; return; }
      ignoreClick.current = false;
      onActivate();
    }}
  >
    {home ? <Plus size={27} strokeWidth={2.6} aria-hidden="true" /> : <House size={27} strokeWidth={2.4} aria-hidden="true" />}
  </button>;
}

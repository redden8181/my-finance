/** A deliberate drag starts only after holding still for half a second. */
export const EDGE_HOLD_MS = 500;
export const EDGE_MOVE_THRESHOLD_PX = 7;

export type EdgeGesturePhase = "pending" | "cancelled" | "dragging";

export function edgeGesturePhase(
  phase: EdgeGesturePhase,
  elapsedMs: number,
  dx: number,
  dy: number,
): EdgeGesturePhase {
  if (phase !== "pending") return phase;
  if (Math.hypot(dx, dy) < EDGE_MOVE_THRESHOLD_PX) return phase;
  return elapsedMs >= EDGE_HOLD_MS ? "dragging" : "cancelled";
}

/** A long stationary hold is not a tap, nor is a drag or premature swipe. */
export function edgeGestureIsTap(phase: EdgeGesturePhase, elapsedMs: number): boolean {
  return phase === "pending" && elapsedMs < EDGE_HOLD_MS;
}

import test from "node:test";
import assert from "node:assert/strict";
import { EDGE_HOLD_MS, EDGE_MOVE_THRESHOLD_PX, edgeGesturePhase, edgeGestureIsTap } from "../src/utils/edgeGesture.ts";

test("a short tap remains immediately available despite finger jitter", () => {
  const phase = edgeGesturePhase("pending", 100, 2, 3);
  assert.equal(phase, "pending");
  assert.equal(edgeGestureIsTap(phase, 110), true);
});

test("swiping before half a second permanently cancels both dragging and clicking", () => {
  const phase = edgeGesturePhase("pending", EDGE_HOLD_MS - 1, 0, EDGE_MOVE_THRESHOLD_PX);
  assert.equal(phase, "cancelled");
  assert.equal(edgeGestureIsTap(phase, 100), false);
  assert.equal(edgeGesturePhase(phase, EDGE_HOLD_MS + 200, 0, 100), "cancelled");
  assert.equal(edgeGesturePhase(phase, EDGE_HOLD_MS + 300, 0, 0), "cancelled");
});

test("holding for 500 ms before moving starts dragging and remains a drag", () => {
  const held = edgeGesturePhase("pending", 490, 2, 2);
  assert.equal(held, "pending");
  const phase = edgeGesturePhase(held, EDGE_HOLD_MS, 0, EDGE_MOVE_THRESHOLD_PX);
  assert.equal(phase, "dragging");
  assert.equal(edgeGestureIsTap(phase, 600), false);
  assert.equal(edgeGesturePhase(phase, 700, 0, 0), "dragging");
});

test("release after long stationary hold does not open the form", () => {
  assert.equal(edgeGestureIsTap("pending", EDGE_HOLD_MS), false);
  assert.equal(edgeGestureIsTap("pending", EDGE_HOLD_MS + 600), false);
});

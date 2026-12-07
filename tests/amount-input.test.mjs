import test from "node:test";
import assert from "node:assert/strict";
import { evaluateExpression, formatAmountInput } from "../src/utils/format.ts";

test("group digits while typing without losing the decimal separator or trailing zeros", () => {
  assert.equal(formatAmountInput("10500"), "10\u00a0500");
  assert.equal(formatAmountInput("10500,"), "10\u00a0500,");
  assert.equal(formatAmountInput("10500,00"), "10\u00a0500,00");
  assert.equal(formatAmountInput("10500.1234"), "10\u00a0500,1234");
  assert.equal(formatAmountInput(""), "");
});

test("each calculator operand is formatted without changing the amount", () => {
  const expression = "−1100000,50+10500×2000";
  const displayed = formatAmountInput(expression);
  assert.equal(displayed, "−1\u00a0100\u00a0000,50+10\u00a0500×2\u00a0000");
  assert.equal(evaluateExpression(displayed), evaluateExpression(expression));
});

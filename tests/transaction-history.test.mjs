import test from "node:test";
import assert from "node:assert/strict";
import { currentWeekTransactions } from "../src/store/transactionHistory.ts";

test("home history includes today and six previous local dates, crossing a month boundary", () => {
  const tx = (id, month, day, hour = 0) => ({ id, date: new Date(2026, month - 1, day, hour).toISOString() });
  const all = [tx("tomorrow", 12, 4), tx("tonight", 12, 3, 23), tx("boundary", 11, 27), tx("too-old", 11, 26, 23)];
  const actual = currentWeekTransactions(all, new Date(2026, 11, 3, 16));
  assert.deepEqual(actual.map(({ id }) => id), ["tonight", "boundary"]);
  assert.equal(all.length, 4);
});

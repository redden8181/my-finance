import test from "node:test";
import assert from "node:assert/strict";
import { currentWeekTransactions, groupTransactionsByDate } from "../src/store/transactionHistory.ts";

test("home history includes today and six previous local dates, crossing a month boundary", () => {
  const tx = (id, month, day, hour = 0) => ({ id, date: new Date(2026, month - 1, day, hour).toISOString() });
  const all = [tx("tomorrow", 12, 4), tx("tonight", 12, 3, 23), tx("boundary", 11, 27), tx("too-old", 11, 26, 23)];
  const actual = currentWeekTransactions(all, new Date(2026, 11, 3, 16));
  assert.deepEqual(actual.map(({ id }) => id), ["tonight", "boundary"]);
  assert.equal(all.length, 4);
});

test("history groups all operations on the same local date, newest first", () => {
  const tx = (id, day, hour) => ({ id, date: new Date(2026, 11, day, hour).toISOString() });
  const result = groupTransactionsByDate([tx("early", 7, 0), tx("yesterday", 6, 23), tx("late", 7, 18)]);
  assert.deepEqual(result.map(({ day, transactions }) => [day, transactions.map(({id}) => id)]), [
    ["2026-12-07", ["late", "early"]],
    ["2026-12-06", ["yesterday"]],
  ]);
});

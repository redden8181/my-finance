import { test } from "node:test";
import assert from "node:assert/strict";
import { getFutureExpenses, recordFutureExpense } from "../src/store/futureExpenses.ts";
import { normalizeLoanSchedule, parseLoanAmount, preserveLoanSchedule, recordLoanPayment, updateLoanRow } from "../src/store/loans.ts";

const loan = { id: "loan", title: "Автокредит", categoryId: "home", schedule: [
  { id: "dec", dueDate: "2026-12-10", amount: 15000 },
  { id: "jan", dueDate: "2027-01-10", amount: 15000 },
] };
const data = { loans: [loan], transactions: [], plannedExpenses: [] };
const at = (date) => new Date(date + "T12:00:00");

test("actual amount changes balance once, not the bank schedule", () => {
  const now = at("2026-12-07");
  const [card] = getFutureExpenses(data, now);
  const updated = recordFutureExpense(data, card, now, "payment", 20000);
  assert.equal(updated.transactions[0].amount, 20000);
  assert.equal(updated.loans[0].schedule[0].paidAmount, 20000);
  assert.equal(updated.loans[0].schedule[0].amount, 15000);
  assert.equal(updated.loans[0].schedule[1].amount, 15000);
  const reloaded = JSON.parse(JSON.stringify(updated));
  assert.equal(recordLoanPayment(reloaded, "loan", "dec", 22000, now, "again"), reloaded);
  assert.deepEqual(getFutureExpenses(reloaded, at("2026-12-30")), []);
  assert.equal(getFutureExpenses(reloaded, at("2026-12-31"))[0].id, "jan");
});

test("closing and linking turns off reminders without removing the old payment", () => {
  const now = at("2026-12-07");
  const old = { id: "legacy", date: at("2026-11-10").toISOString(), type: "expense", amount: 15000,
    categoryId: "home", comment: "Автокредит", flag: "regular", recurrencePeriod: "monthly", dueDay: 10 };
  const migrated = { ...loan, linkedSource: { source: "transaction", id: old.id } };
  const linked = { ...data, loans: [migrated], transactions: [old] };
  assert.deepEqual(getFutureExpenses(linked, now).map((x) => x.source), ["loan"]);
  const closed = { ...linked, loans: [{ ...migrated, closedAt: now.toISOString() }] };
  assert.deepEqual(getFutureExpenses(closed, now), []);
  assert.equal(recordLoanPayment(closed, "loan", "dec", 20000, now, "expense"), closed);
  assert.deepEqual(closed.transactions, [old]);
});

test("updated PDF replaces future only; payment history and overdue/today stay", () => {
  const partial = { ...loan, schedule: [
    { ...loan.schedule[0], paidAt: "2026-12-10T12:00:00Z", paidAmount: 20000 },
    { id: "overdue", dueDate: "2026-12-20", amount: 100 },
    { id: "today", dueDate: "2026-12-25", amount: 200 },
    loan.schedule[1],
  ] };
  const revised = preserveLoanSchedule(partial, [
    { dueDate: "2026-12-10", amount: 1 },
    { dueDate: "2026-12-25", amount: 2 },
    { dueDate: "2027-01-21", amount: 9700 },
  ], "2026-12-25", ["row1"]);
  assert.deepEqual(revised.schedule.map(x => [x.id,x.amount,x.paidAmount]), [
    ["dec",15000,20000], ["overdue",100,undefined], ["today",200,undefined], ["row1",9700,undefined],
  ]);
  assert.equal(updateLoanRow(revised, "dec", { dueDate: "2026-12-11", amount: 1 }), revised);
});

test("invalid dates, duplicate dates and malformed amounts are rejected", () => {
  assert.equal(normalizeLoanSchedule([{ dueDate: "2026-02-29", amount: 100 }]), null);
  assert.equal(normalizeLoanSchedule([loan.schedule[0], loan.schedule[0]]), null);
  assert.equal(parseLoanAmount("20 001,56"), 20001.56);
  assert.equal(parseLoanAmount("-50"), null);
  assert.equal(parseLoanAmount("1,234"), null);
});

test("all plans include only the next unpaid loan row and omit linked or closed sources", () => {
  const now = at("2026-11-01");
  const old = { id: "legacy", date: at("2026-10-10").toISOString(), type: "expense", amount: 15000,
    categoryId: "home", comment: "Автокредит", flag: "regular", recurrencePeriod: "monthly", dueDay: 10 };
  const migrated = { ...loan, linkedSource: { source: "transaction", id: old.id } };
  const linked = { ...data, loans: [migrated], transactions: [old] };
  const cards = getFutureExpenses(linked, now, true);
  assert.deepEqual(cards.map(x => x.id), ["dec"]);
  assert.equal(recordFutureExpense(linked, cards[0], now, "early-payment"), linked);
  const paid = recordFutureExpense(linked, cards[0], at("2026-12-01"), "paid");
  assert.equal(getFutureExpenses(paid, at("2026-12-01"), true)[0].id, "jan");
  assert.equal(recordFutureExpense(paid, cards[0], at("2026-12-01"), "duplicate"), paid);
  const closed = { ...paid, loans: [{ ...paid.loans[0], closedAt: now.toISOString() }] };
  assert.deepEqual(getFutureExpenses(closed, now, true), []);
});

import test from "node:test";
import assert from "node:assert/strict";
import { previewLoanPdfPages, loanScheduleFromPdf } from "../src/utils/loanPdf.ts";

const cell = (str, x, y, width = 42) => ({ str, transform: [1, 0, 0, 1, x, y], width });

test("bank headings resolve the total column while excluding payment components", () => {
  const page = [
    cell("Основной долг", 150, 100, 70), cell("Проценты", 229, 100, 45),
    cell("Сумма", 320, 100), cell("платежа", 321, 90),
    cell("1", 12, 72, 8), cell("07.12.2026", 45, 72, 65),
    cell("1 000,00", 160, 72), cell("450,00", 230, 72), cell("1 450,00", 320, 72),
  ];
  const continued = [cell("07.01.2027", 45, 72, 65), cell("1 050,00", 160, 72),
    cell("400,00", 230, 72), cell("1 450,00", 320, 72)];
  const preview = previewLoanPdfPages([page, continued]);
  assert.equal(preview.suggestedColumnId, "column-3");
  assert.deepEqual(preview.columns.map((column) => column.label), ["Сумма платежа"]);
  assert.deepEqual(loanScheduleFromPdf(preview, "column-3"), [
    { dueDate: "2026-12-07", amount: 1450 }, { dueDate: "2027-01-07", amount: 1450 },
  ]);
});

test("unknown headings require a choice; align by offset from date across pages", () => {
  const preview = previewLoanPdfPages([[
    cell("07.12.2026", 45, 90, 65), cell("1 000,00", 160, 90), cell("1 450,00", 230, 90),
    cell("07.01.2027", 56, 72, 65), cell("1 025,35", 172, 72), cell("1 530,20", 242, 72),
  ]]);
  assert.equal(preview.suggestedColumnId, null);
  assert.deepEqual(preview.columns.map((column) => column.id), ["column-1", "column-2"]);
  assert.deepEqual(loanScheduleFromPdf(preview, "column-2"), [
    { dueDate: "2026-12-07", amount: 1450 }, { dueDate: "2027-01-07", amount: 1530.2 },
  ]);
});

test("missing amounts do not cause an otherwise incomplete column to look complete", () => {
  const preview = previewLoanPdfPages([[
    cell("07.12.2026", 45, 90, 65), cell("900", 160, 90), cell("1450", 230, 90),
    cell("07.01.2027", 45, 72, 65), cell("1530", 230, 72),
  ]]);
  assert.equal(preview.suggestedColumnId, null);
  assert.deepEqual(preview.columns.map((column) => column.id), ["column-2"]);
});

test("multiline headings and duplicate pages do not inflate actual amounts", () => {
  const page = [
    cell("Сумма платежа в", 320, 120, 70),
    cell("Общая сумма", 160, 112, 54),
    cell("Код валюты", 110, 104, 38), cell("погашение", 329, 104, 47),
    cell("погашения*", 165, 96, 44),
    cell("основного долга", 320, 89, 70),
    cell("1", 12, 72, 8), cell("07.12.2026", 45, 72, 60),
    cell("32,919.39", 166, 72), cell("22,000.00", 325, 72), cell("10,919.39", 414, 72),
    cell("2", 12, 52, 8), cell("07.12.2026", 45, 52, 60),
    cell("7,000.01", 166, 52), cell("7,000.01", 325, 52), cell("0.00", 414, 52),
  ];
  const result = previewLoanPdfPages([page, page]);
  assert.equal(result.suggestedColumnId, "column-1");
  assert.deepEqual(loanScheduleFromPdf(result, "column-1"), [{ dueDate: "2026-12-07", amount: 39919.4 }]);
});

test("photos, scans and a principal-only schedule cannot be imported", () => {
  assert.throws(() => previewLoanPdfPages([[]]), /Сканы/);
  assert.throws(() => previewLoanPdfPages([[
    cell("Основной долг", 160, 100, 62),
    cell("07.12.2026", 45, 90, 65), cell("900", 160, 90),
    cell("07.01.2027", 45, 72, 65), cell("1530", 160, 72),
  ]]), /полный столбец/);
});

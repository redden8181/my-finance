import type { Loan, LoanInstallment, LoanScheduleInput, StoredData, Transaction } from "../types";
import { toISODate } from "../utils/format.ts";

export function loanDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const local = new Date(y, m - 1, d, 12);
  return y >= 1900 && toISODate(local) === value ? local : null;
}

function money(amount: number): number | null {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isFinite(rounded) && rounded > 0 && rounded < 1e10 ? rounded : null;
}

export function parseLoanAmount(text: string): number | null {
  const cleaned = text.trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(?:\.\d{0,2})?$/.test(cleaned) ? money(Number(cleaned)) : null;
}

const sortRows = <T extends LoanScheduleInput>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

export function normalizeLoanSchedule(rows: LoanScheduleInput[]): LoanScheduleInput[] | null {
  const dates = new Set<string>();
  const normalized: LoanScheduleInput[] = [];
  if (!rows.length) return null;
  for (const row of rows) {
    const amount = money(row.amount);
    if (!loanDate(row.dueDate) || amount === null || dates.has(row.dueDate)) return null;
    dates.add(row.dueDate);
    normalized.push({ dueDate: row.dueDate, amount });
  }
  return sortRows(normalized);
}

export function nextLoanInstallment(loan: Loan): LoanInstallment | undefined {
  return loan.closedAt ? undefined : sortRows(loan.schedule).find((row) => !row.paidAt);
}

export function preserveLoanSchedule(loan: Loan, rows: LoanScheduleInput[], today: string, ids: string[]): Loan {
  if (loan.closedAt) return loan;
  const normalized = normalizeLoanSchedule(rows);
  if (!normalized) return loan;
  const existing = new Map(loan.schedule.map((row) => [row.dueDate, row]));
  const locked = loan.schedule.filter((row) => row.paidAt || row.dueDate <= today);
  const lockedDates = new Set(locked.map((row) => row.dueDate));
  const next = normalized.filter((row) => row.dueDate > today && !lockedDates.has(row.dueDate));
  if (next.length === 0) return loan;
  return {
    ...loan,
    schedule: sortRows([...locked, ...next.map((row, i) => ({ ...row, id: existing.get(row.dueDate)?.id ?? ids[i] }))]),
  };
}

export function updateLoanRow(loan: Loan, rowId: string, row: LoanScheduleInput): Loan {
  if (loan.closedAt) return loan;
  const current = loan.schedule.find((p) => p.id === rowId);
  const normalized = normalizeLoanSchedule([row]);
  if (!current || current.paidAt || !normalized || loan.schedule.some((p) => p.id !== rowId && p.dueDate === row.dueDate)) return loan;
  return { ...loan, schedule: sortRows(loan.schedule.map((p) => p.id === rowId ? { ...p, ...normalized[0] } : p)) };
}

type LoanData = Pick<StoredData, "transactions"> & { loans?: Loan[] };

export function recordLoanPayment<T extends LoanData>(
  data: T, loanId: string, rowId: string, actual: number, now: Date, transactionId: string,
): T {
  const loan = data.loans?.find((item) => item.id === loanId);
  const row = loan?.schedule.find((item) => item.id === rowId);
  const amount = money(actual);
  if (!loan || loan.closedAt || !row || row.paidAt || amount === null) return data;
  if (data.transactions.some((tx) => tx.loanId === loanId && tx.loanInstallmentId === rowId)) return data;
  const date = now.toISOString();
  const expense: Transaction = {
    id: transactionId, type: "expense", flag: "mandatory", amount, categoryId: loan.categoryId,
    comment: loan.title, date, createdAt: date, loanId, loanInstallmentId: rowId,
  };
  return {
    ...data,
    transactions: [...data.transactions, expense],
    loans: data.loans!.map((item) => item.id === loanId ? {
      ...item, schedule: item.schedule.map((p) => p.id === rowId ? { ...p, paidAmount: amount, paidAt: date } : p),
    } : item),
  };
}

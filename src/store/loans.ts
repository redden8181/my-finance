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

export const MAX_GENERATED_INSTALLMENTS = 600;

/** Equal monthly amounts with a smaller final remainder. The original day is
 * retained through short months. Amounts are calculated in whole kopecks. */
export function generateMonthlyLoanSchedule(firstDate: string, monthlyAmount: number, totalAmount: number): LoanScheduleInput[] | null {
  const first = loanDate(firstDate);
  const monthly = money(monthlyAmount);
  const total = money(totalAmount);
  if (!first || monthly === null || total === null) return null;
  const monthlyCents = Math.round(monthly * 100);
  const totalCents = Math.round(total * 100);
  const count = Math.ceil(totalCents / monthlyCents);
  if (count < 1 || count > MAX_GENERATED_INSTALLMENTS) return null;
  const anchor = first.getDate();
  const result: LoanScheduleInput[] = [];
  let remaining = totalCents;
  for (let i = 0; i < count; i++) {
    const month = new Date(first.getFullYear(), first.getMonth() + i, 1, 12);
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12).getDate();
    const due = toISODate(new Date(month.getFullYear(), month.getMonth(), Math.min(anchor, last), 12));
    if (!loanDate(due)) return null;
    const cents = Math.min(monthlyCents, remaining);
    result.push({ dueDate: due, amount: cents / 100 });
    remaining -= cents;
  }
  return remaining === 0 ? result : null;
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

/** История расходов — источник фактически внесённой суммы. График банка не меняем.
 * Восстанавливаем также старые записи, отредактированные до появления синхронизации.
 * Не связываем платежи по совпадению имени/суммы и не трогаем отметки без однозначной связи. */
export function reconcileLoanPayments<T extends LoanData>(data: T): T {
  if (!Array.isArray(data.loans) || !data.loans.length) return data;
  const linked = new Map<string, Transaction | null>();
  const keyOf = (loanId: string, rowId: string) => JSON.stringify([loanId, rowId]);
  for (const tx of data.transactions) {
    if (!tx || !tx.loanId || !tx.loanInstallmentId) continue;
    const key = keyOf(tx.loanId, tx.loanInstallmentId);
    // Если в старом бэкапе два расхода указывают на одну строку, не угадываем нужный.
    linked.set(key, linked.has(key) ? null : tx);
  }
  let changed = false;
  const loans = data.loans.map((loan) => {
    if (!loan || !Array.isArray(loan.schedule)) return loan;
    let loanChanged = false;
    const schedule = loan.schedule.map((row) => {
      if (!row?.paidAt) return row;
      const tx = linked.get(keyOf(loan.id, row.id));
      if (!tx || tx.type !== "expense" || typeof tx.amount !== "number") return row;
      const paidAmount = money(tx.amount);
      if (paidAmount === null) return row;
      // Сохраняем дату, если в истории корректная дата; не сбрасываем статус оплаты.
      const paidAt = typeof tx.date === "string" && Number.isFinite(Date.parse(tx.date)) ? tx.date : row.paidAt;
      if (row.paidAmount === paidAmount && row.paidAt === paidAt) return row;
      loanChanged = true;
      return { ...row, paidAmount, paidAt };
    });
    if (!loanChanged) return loan;
    changed = true;
    return { ...loan, schedule };
  });
  return changed ? { ...data, loans } : data;
}

export function updateTransactionWithLoanPayment<T extends LoanData>(data: T, id: string, updates: Partial<Transaction>): T {
  if (!data.transactions.some((tx) => tx.id === id)) return data;
  return reconcileLoanPayments({
    ...data,
    transactions: data.transactions.map((tx) => tx.id === id ? { ...tx, ...updates, id } : tx),
  });
}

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

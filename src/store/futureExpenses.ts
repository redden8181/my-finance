import { loanDate, nextLoanInstallment, recordLoanPayment } from "./loans.ts";
import type { Loan, PlannedExpense, StoredData, Transaction } from "../types";
import { savedForGoal, returnSavings, isSavingsTransfer } from "./savings.ts";
import { daysInMonth, toISODate } from "../utils/format.ts";

export const NOTICE_DAYS = 10;
const MS_PER_DAY = 86_400_000;
type Source = "plan" | "transaction" | "loan";

export interface FutureExpense {
  source: Source;
  loanId?: string;
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  monthly: boolean;
  goalSaved?: number;
  dueDate: Date;
  cycle: string;
  daysUntil: number;
  level: "none" | "green" | "yellow" | "orange" | "red";
  progress: number;
}

const calendarStamp = (day: Date) => Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());

function monthlyDate(month: Date, day: number): Date {
  const y = month.getFullYear();
  const m = month.getMonth();
  return new Date(y, m, Math.min(day, daysInMonth(y, m)), 12);
}

function nextMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 1, 12);
}

function visible(
  item: Pick<FutureExpense, "source" | "id" | "title" | "amount" | "categoryId" | "monthly" | "loanId" | "goalSaved">,
  dueDate: Date,
  today: Date,
  includeLater = false,
): FutureExpense | null {
  const daysUntil = (calendarStamp(dueDate) - calendarStamp(today)) / MS_PER_DAY;
  if (!Number.isFinite(daysUntil) || (!includeLater && item.monthly && daysUntil > NOTICE_DAYS)) return null;
  return {
    ...item, dueDate, daysUntil, cycle: toISODate(dueDate),
    level: daysUntil < 0 ? "red" : daysUntil <= 2 ? "orange" : daysUntil <= 5 ? "yellow" : daysUntil <= NOTICE_DAYS ? "green" : "none",
    progress: Math.max(0, Math.min(1, (NOTICE_DAYS - daysUntil) / NOTICE_DAYS)),
  };
}

function fromPlan(plan: PlannedExpense, today: Date, includeLater = false, transactions: Transaction[] = []): FutureExpense | null {
  const first = new Date(plan.dueDate);
  const monthly = plan.repeat === "monthly";
  const paid = monthly && plan.lastPaidDueDate ? new Date(plan.lastPaidDueDate) : null;
  // A rescheduled next payment can be later than the last paid occurrence.
  const due = paid && calendarStamp(first) <= calendarStamp(paid)
    ? monthlyDate(nextMonth(paid), plan.dueDay ?? first.getDate())
    : first;
  const goalSaved = !monthly && typeof plan.goalSaved === "number" && Number.isFinite(plan.goalSaved)
    ? savedForGoal(plan,transactions) : undefined;
  return visible({ source: "plan", id: plan.id, title: plan.title, amount: plan.amount, categoryId: plan.categoryId, monthly, goalSaved }, due, today, includeLater);
}

function fromTransaction(tx: Transaction, today: Date, includeLater = false): FutureExpense | null {
  const day = tx.dueDay;
  if (isSavingsTransfer(tx) || tx.reminderDisabled || tx.type !== "expense" || tx.flag !== "regular" || tx.recurrencePeriod !== "monthly"
    || day === undefined || !Number.isInteger(day) || day < 1 || day > 31) return null;

  // Старый шаблон создавался из уже проведённого расхода, а не из будущего плана.
  const paid = new Date(tx.lastPaidDueDate ?? tx.lastPaidAt ?? tx.date);
  const firstUnpaidMonth = nextMonth(paid);
  const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  const due = monthlyDate(firstUnpaidMonth > currentMonth ? firstUnpaidMonth : currentMonth, day);
  return visible({ source: "transaction", id: tx.id, title: tx.comment, amount: tx.amount, categoryId: tx.categoryId, monthly: true }, due, today, includeLater);
}

type ExpenseData = Pick<StoredData, "transactions" | "plannedExpenses"> & { loans?: Loan[] };

function fromLoan(loan: Loan, today: Date, includeLater = false): FutureExpense | null {
  const row = nextLoanInstallment(loan);
  const due = row && loanDate(row.dueDate);
  if (!row || !due) return null;
  return visible({ source: "loan", loanId: loan.id, id: row.id, title: loan.title, amount: row.amount, categoryId: loan.categoryId, monthly: true }, due, today, includeLater);
}

function isLinked(data: ExpenseData, source: "plan" | "transaction", id: string): boolean {
  return data.loans?.some((loan) => loan.linkedSource?.source === source && loan.linkedSource.id === id) ?? false;
}

export function getFutureExpenses(data: ExpenseData, today: Date, includeLater = false): FutureExpense[] {
  return [
    ...data.plannedExpenses.filter((p) => !isLinked(data, "plan", p.id)).map((p) => fromPlan(p, today, includeLater, data.transactions)),
    ...data.transactions.filter((tx) => !isLinked(data, "transaction", tx.id)).map((tx) => fromTransaction(tx, today, includeLater)),
    ...(data.loans ?? []).map((loan) => fromLoan(loan, today, includeLater)),
  ].filter((item): item is FutureExpense => item !== null)
    .sort((a, b) => a.cycle.localeCompare(b.cycle));
}

export type ExpenseGroup = "regular" | "oneOff" | "goal";

export const EXPENSE_GROUPS: { key: ExpenseGroup; title: string }[] = [
  { key: "regular", title: "Обязательные" },
  { key: "oneOff", title: "Разовые" },
  { key: "goal", title: "Накопления" },
];

export function expenseGroup(item: FutureExpense): ExpenseGroup {
  return item.goalSaved !== undefined ? "goal" : item.monthly ? "regular" : "oneOff";
}

/** Суммы на карточке и в её расшифровке всегда берутся из тех же строк. */
export function totalFutureExpenses(items: FutureExpense[]): number {
  return items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
}

/** Расшифровка за календарный месяц, в том числе неоплаченные строки
 * графика кредита за этот месяц, даже если его ближайший взнос просрочен.
 * Это прогноз, а не список кнопок оплаты. */
export function getMonthFutureExpenses(data: ExpenseData, today: Date): FutureExpense[] {
  const month = toISODate(today).slice(0, 7);
  const basic = getFutureExpenses(data, today, true).filter(item => item.source !== "loan" && item.cycle.startsWith(month));
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  for (const plan of data.plannedExpenses) {
    if (plan.repeat !== "monthly" || isLinked(data, "plan", plan.id)) continue;
    const next = fromPlan(plan, today, true, data.transactions);
    if (!next || next.cycle.slice(0, 7) >= month) continue;
    const due = monthlyDate(monthStart, plan.dueDay ?? new Date(plan.dueDate).getDate());
    const item = visible({ source: "plan", id: plan.id, title: plan.title, amount: plan.amount, categoryId: plan.categoryId, monthly: true }, due, today, true);
    if (item) basic.push(item);
  }
  for (const loan of data.loans ?? []) {
    if (loan.closedAt) continue;
    for (const row of loan.schedule) {
      if (row.paidAt || !row.dueDate.startsWith(month)) continue;
      const due = loanDate(row.dueDate);
      if (!due) continue;
      const item = visible({ source: "loan", loanId: loan.id, id: row.id, title: loan.title, amount: row.amount, categoryId: loan.categoryId, monthly: true }, due, today, true);
      if (item) basic.push(item);
    }
  }
  return basic.sort((a, b) => a.cycle.localeCompare(b.cycle));
}

export function savingsProgress(item: FutureExpense, today: Date) {
  const saved = item.goalSaved ?? 0;
  const remaining = Math.max(0, Math.round((item.amount - saved) * 100) / 100);
  const due = item.dueDate;
  const months = Math.max(1, (due.getFullYear() - today.getFullYear()) * 12
    + due.getMonth() - today.getMonth() + (due.getDate() > today.getDate() ? 1 : 0));
  return { saved, remaining, months, progress: Math.max(0, Math.min(1, item.amount > 0 ? saved / item.amount : 0)), perMonth: Math.ceil(remaining / months) };
}

type Target = Pick<FutureExpense, "source" | "id" | "cycle" | "loanId">;

export function recordFutureExpense<T extends ExpenseData>(data: T, target: Target, now: Date, expenseId: string, actual?: number): T {
  if (target.source === "loan") {
    const loan = data.loans?.find((item) => item.id === target.loanId);
    const current = loan && fromLoan(loan, now);
    if (!loan || !current || current.id !== target.id || current.cycle !== target.cycle) return data;
    return recordLoanPayment(data, loan.id, target.id, actual ?? current.amount, now, expenseId);
  }
  if (isLinked(data, target.source, target.id)) return data;
  const plan = target.source === "plan" ? data.plannedExpenses.find((p) => p.id === target.id) : undefined;
  const legacy = target.source === "transaction" ? data.transactions.find((t) => t.id === target.id) : undefined;
  const current = plan ? fromPlan(plan, now, false, data.transactions) : legacy ? fromTransaction(legacy, now) : null;

  // Повторный клик или старое окно подтверждения не могут оплатить другой месяц.
  if (!current || current.cycle !== target.cycle) return data;

  const amount = current.goalSaved !== undefined && actual !== undefined
    ? Math.round(actual * 100) / 100 : current.amount;
  if (!Number.isFinite(amount) || amount <= 0) return data;
  const date = now.toISOString();
  const lastPaidDueDate = current.dueDate.toISOString();
  const payment: Transaction = {
    id: expenseId, date, createdAt: date, type: "expense", amount,
    categoryId: current.categoryId, comment: current.title,
    flag: current.monthly ? "regular" : "planned",
    ...(current.monthly ? { recurrencePeriod: "monthly" } : {}),
  };
  const prepared = plan && current.goalSaved !== undefined ? returnSavings(data,plan.id,now,expenseId+":savings-return","Накопления использованы при покупке") : data;
  return {
    ...prepared,
    transactions: [
      ...prepared.transactions.map((t) => legacy && t.id === legacy.id ? { ...t, lastPaidAt: date, lastPaidDueDate } : t),
      payment,
    ],
    plannedExpenses: !plan ? data.plannedExpenses : current.monthly
      ? data.plannedExpenses.map((p) => p.id === plan.id ? { ...p, lastPaidDueDate } : p)
      : data.plannedExpenses.filter((p) => p.id !== plan.id),
  };
}

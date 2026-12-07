import type { PlannedExpense, StoredData, Transaction } from "../types";
import { daysInMonth, toISODate } from "../utils/format.ts";

const NOTICE_DAYS = 10;
const MS_PER_DAY = 86_400_000;
type Source = "plan" | "transaction";

export interface FutureExpense {
  source: Source;
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  monthly: boolean;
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
  item: Pick<FutureExpense, "source" | "id" | "title" | "amount" | "categoryId" | "monthly">,
  dueDate: Date,
  today: Date,
): FutureExpense | null {
  const daysUntil = (calendarStamp(dueDate) - calendarStamp(today)) / MS_PER_DAY;
  if (!Number.isFinite(daysUntil) || (item.monthly && daysUntil > NOTICE_DAYS)) return null;
  return {
    ...item, dueDate, daysUntil, cycle: toISODate(dueDate),
    level: daysUntil < 0 ? "red" : daysUntil <= 2 ? "orange" : daysUntil <= 5 ? "yellow" : daysUntil <= NOTICE_DAYS ? "green" : "none",
    progress: Math.max(0, Math.min(1, (NOTICE_DAYS - daysUntil) / NOTICE_DAYS)),
  };
}

function fromPlan(plan: PlannedExpense, today: Date): FutureExpense | null {
  const first = new Date(plan.dueDate);
  const monthly = plan.repeat === "monthly";
  const due = monthly && plan.lastPaidDueDate
    ? monthlyDate(nextMonth(new Date(plan.lastPaidDueDate)), plan.dueDay ?? first.getDate())
    : first;
  return visible({ source: "plan", id: plan.id, title: plan.title, amount: plan.amount, categoryId: plan.categoryId, monthly }, due, today);
}

function fromTransaction(tx: Transaction, today: Date): FutureExpense | null {
  const day = tx.dueDay;
  if (tx.type !== "expense" || tx.flag !== "regular" || tx.recurrencePeriod !== "monthly"
    || day === undefined || !Number.isInteger(day) || day < 1 || day > 31) return null;

  // Старый шаблон создавался из уже проведённого расхода, а не из будущего плана.
  const paid = new Date(tx.lastPaidDueDate ?? tx.lastPaidAt ?? tx.date);
  const firstUnpaidMonth = nextMonth(paid);
  const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  const due = monthlyDate(firstUnpaidMonth > currentMonth ? firstUnpaidMonth : currentMonth, day);
  return visible({ source: "transaction", id: tx.id, title: tx.comment, amount: tx.amount, categoryId: tx.categoryId, monthly: true }, due, today);
}

type ExpenseData = Pick<StoredData, "transactions" | "plannedExpenses">;

export function getFutureExpenses(data: ExpenseData, today: Date): FutureExpense[] {
  return [
    ...data.plannedExpenses.map((p) => fromPlan(p, today)),
    ...data.transactions.map((tx) => fromTransaction(tx, today)),
  ].filter((item): item is FutureExpense => item !== null)
    .sort((a, b) => a.cycle.localeCompare(b.cycle));
}

type Target = Pick<FutureExpense, "source" | "id" | "cycle">;

export function recordFutureExpense<T extends ExpenseData>(data: T, target: Target, now: Date, expenseId: string): T {
  const plan = target.source === "plan" ? data.plannedExpenses.find((p) => p.id === target.id) : undefined;
  const legacy = target.source === "transaction" ? data.transactions.find((t) => t.id === target.id) : undefined;
  const current = plan ? fromPlan(plan, now) : legacy ? fromTransaction(legacy, now) : null;

  // Повторный клик или старое окно подтверждения не могут оплатить другой месяц.
  if (!current || current.cycle !== target.cycle) return data;

  const date = now.toISOString();
  const lastPaidDueDate = current.dueDate.toISOString();
  const payment: Transaction = {
    id: expenseId, date, createdAt: date, type: "expense", amount: current.amount,
    categoryId: current.categoryId, comment: current.title,
    flag: current.monthly ? "regular" : "planned",
    ...(current.monthly ? { recurrencePeriod: "monthly" } : {}),
  };
  return {
    ...data,
    transactions: [
      ...data.transactions.map((t) => legacy && t.id === legacy.id ? { ...t, lastPaidAt: date, lastPaidDueDate } : t),
      payment,
    ],
    plannedExpenses: !plan ? data.plannedExpenses : current.monthly
      ? data.plannedExpenses.map((p) => p.id === plan.id ? { ...p, lastPaidDueDate } : p)
      : data.plannedExpenses.filter((p) => p.id !== plan.id),
  };
}

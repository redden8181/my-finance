export type TransactionType = "income" | "expense";
export type TransactionFlag = "mandatory" | "spontaneous" | "planned" | "regular";
export type RecurrencePeriod = "daily" | "weekly" | "monthly" | "yearly";
export type DebtDirection = "i_owe" | "owed_to_me";
export type ThemeMode = "light" | "dark";

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  comment: string;
  date: string; // ISO string
  flag: TransactionFlag;
  recurrencePeriod?: RecurrencePeriod;
  createdAt: string;
  dueDay?: number; // 1-31, день ежемесячного платежа
  reminderDisabled?: boolean;
  lastPaidAt?: string; // когда подтверждена оплата цикла
  lastPaidDueDate?: string; // срок оплаченного цикла
  loanId?: string;
  loanInstallmentId?: string;
  savingsGoalId?: string;
  savingsKind?: "deposit" | "return";
  savingsGoalTitle?: string;
  debtId?: string; // связь с долгом
  debtKind?: "open" | "repay";
}

export interface Category {
  id: string;
  name: string;
  icon: string; // эмодзи
  type: TransactionType;
  isDefault?: boolean;
  isSpecial?: boolean; // служебные (корректировка, долги) — скрыты из выбора
}

export interface Debt {
  id: string;
  direction: DebtDirection;
  personName: string;
  amount: number;
  comment: string;
  createdAt: string;
  isPaid: boolean;
  paidAt?: string;
}

/**
 * Будущая трата: разовая или ежемесячная.
 * Баланс не меняет: это только напоминание отложить деньги.
 * Расход создаётся в момент подтверждения.
 */
export interface PlannedExpense {
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  dueDate: string; // ISO — дата первой траты
  createdAt: string;
  repeat?: "monthly";
  dueDay?: number; // исходный день, даже если следующий месяц короче
  lastPaidDueDate?: string;
  /** Накопительная цель: сумма, отложенная вручную, включая 0. Не операция. */
  goalSaved?: number;
}

export interface MonthlyReport {
  id: string;
  month: number; // 0-11
  year: number;
  totalIncome: number;
  totalExpenses: number;
  savingsNet?: number;
  balance: number;
  carryoverFromPrevious: number;
  closedAt: string;
  categoryBreakdown: {
    categoryId: string;
    categoryName: string;
    categoryIcon: string;
    type: TransactionType;
    total: number;
  }[];
  flagBreakdown: { flag: TransactionFlag; total: number }[];
}

export interface LoanScheduleInput {
  dueDate: string; // calendar date (YYYY-MM-DD), independent of timezone
  amount: number;
}

export interface LoanInstallment extends LoanScheduleInput {
  id: string;
  paidAmount?: number;
  paidAt?: string;
  historicalPaid?: boolean; // confirmed historical installment; no transaction generated
}

export interface Loan {
  id: string;
  title: string;
  categoryId: string;
  schedule: LoanInstallment[];
  createdAt: string;
  closedAt?: string;
  linkedSource?: { source: "transaction" | "plan"; id: string };
  historicalBefore?: string; // cutoff used only when importing or explicitly editing historical status
  monthlyAnchorDay?: number; // original day retained through short months and repeated deferrals
  deferredPayments?: { from: string; to: string; createdAt: string; amount: number }[];
}

export interface StoredData {
  transactions: Transaction[];
  categories: Category[];
  settings: { theme: ThemeMode };
  monthlyReports: MonthlyReport[];
  lastCheckedMonth: string; // "YYYY-MM"
  debts: Debt[];
  plannedExpenses: PlannedExpense[];
  loans: Loan[];
}

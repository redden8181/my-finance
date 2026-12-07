import type { Transaction } from "../types";
import { toISODate } from "../utils/format.ts";

/** The last seven local calendar days, including today. */
export function currentWeekTransactions(transactions: readonly Transaction[], today: Date): Transaction[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6).getTime();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  return transactions.filter((transaction) => {
    const time = Date.parse(transaction.date);
    return time >= start && time < end;
  });
}

export interface TransactionDayGroup {
  day: string;
  transactions: Transaction[];
}

export function groupTransactionsByDate(transactions: readonly Transaction[]): TransactionDayGroup[] {
  const groups = new Map<string, Transaction[]>();
  const newestFirst = [...transactions].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  for (const transaction of newestFirst) {
    const day = toISODate(new Date(transaction.date));
    const group = groups.get(day);
    if (group) group.push(transaction);
    else groups.set(day, [transaction]);
  }
  return [...groups].map(([day, transactions]) => ({ day, transactions }));
}

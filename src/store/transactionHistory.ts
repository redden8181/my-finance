import type { Transaction } from "../types";

/** The last seven local calendar days, including today. */
export function currentWeekTransactions(transactions: readonly Transaction[], today: Date): Transaction[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6).getTime();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  return transactions.filter((transaction) => {
    const time = Date.parse(transaction.date);
    return time >= start && time < end;
  });
}

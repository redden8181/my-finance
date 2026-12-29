import type { TransactionDayGroup } from "../store/transactionHistory";
import type { Transaction } from "../types";
import { formatDateFull, formatDateShort, formatDayLabel, formatMoney } from "../utils/format";
import { TransactionItem } from "./TransactionItem";

export function TransactionDayGroups({ groups, onEdit, relative = false, compact = false }: {
  groups: readonly TransactionDayGroup[];
  onEdit: (tx: Transaction) => void;
  relative?: boolean;
  compact?: boolean;
}) {
  const thisYear = String(new Date().getFullYear());
  return (
    <div className="space-y-4">
      {groups.map(({ day, transactions }) => {
        const firstDate = transactions[0].date;
        const dayNet = transactions.reduce(
          (sum, tx) => sum + (tx.type === "income" ? tx.amount : -tx.amount), 0
        );
        return (
          <div key={day}>
            <div className="mb-1.5 flex items-baseline justify-between px-1.5">
              <time dateTime={day} className="text-[12px] font-bold text-muted">
                {relative ? formatDayLabel(firstDate) : day.startsWith(thisYear + "-") ? formatDateShort(firstDate) : formatDateFull(firstDate)}
              </time>
              {dayNet !== 0 && (
                <p className={`text-[11px] font-bold tabular-nums ${dayNet > 0 ? "text-income" : "text-expense"}`}>
                  {formatMoney(dayNet, true)}
                </p>
              )}
            </div>
            <div className="wallet-silk-card divide-y divide-line rounded-[22px] border border-line bg-surface px-4">
              {transactions.map((tx) => <TransactionItem key={tx.id} tx={tx} onEdit={onEdit} compact={compact} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

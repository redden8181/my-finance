import { useState } from "react";
import { Check, Landmark, Repeat, Trash2 } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import type { FutureExpense } from "../store/futureExpenses";
import { formatDateFull, formatDateShort, formatMoney, pluralize } from "../utils/format";
import { parseLoanAmount } from "../store/loans";
import { Sheet } from "./Sheet";

const LEVEL_STYLES = {
  none: { chip: "bg-surface2 text-muted", stripe: "bg-line" },
  green: { chip: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300", stripe: "bg-emerald-500" },
  yellow: { chip: "bg-amber-500/16 text-amber-600 dark:text-amber-300", stripe: "bg-amber-500" },
  orange: { chip: "bg-orange-500/16 text-orange-600 dark:text-orange-300", stripe: "bg-orange-500" },
  red: { chip: "bg-red-500/16 text-red-500 dark:text-red-300", stripe: "bg-red-500" },
} as const;

function dueLabel(daysUntil: number): string {
  const count = Math.abs(daysUntil);
  const duration = `${count} ${pluralize(count, "день", "дня", "дней")}`;
  if (daysUntil < 0) return `Просрочено на ${duration}`;
  if (daysUntil === 0) return "Сегодня";
  if (daysUntil === 1) return "Завтра";
  return `Через ${duration}`;
}

export function FutureExpenseCard({ item, index }: { item: FutureExpense; index: number }) {
  const { confirmFutureExpense, deletePlannedExpense, getCategoryById, stopRegularReminder } = useAppStore();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actualText, setActualText] = useState(String(item.amount).replace(".", ","));
  const loan = item.source === "loan";
  const actual = loan ? parseLoanAmount(actualText) : item.amount;
  const cat = getCategoryById(item.categoryId);
  const title = item.title || cat?.name || "Платёж";
  const icon = cat?.icon || "🏷️";
  const style = LEVEL_STYLES[item.level];
  const due = item.dueDate.toISOString();

  return (
    <>
      <button
        onClick={() => { setOpen(true); setConfirmDelete(false); setActualText(String(item.amount).replace(".", ",")); }}
        className="press animate-rise relative block w-full overflow-hidden rounded-[22px] border border-line bg-surface p-4 pl-5 text-left"
        style={{ animationDelay: `${Math.min(index, 6) * 55}ms` }}
      >
        <span className={`absolute inset-y-0 left-0 w-1 ${style.stripe}`} />
        <span className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface2 text-xl">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{title}</span>
            <span className="mt-0.5 block text-xs font-medium text-muted">
              {formatDateShort(due)} · <span className="tabular-nums">{formatMoney(item.amount)}</span>
            </span>
            {item.monthly && (
              <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                {loan ? <Landmark size={12} aria-hidden="true" /> : <Repeat size={12} aria-hidden="true" />} {loan ? "По графику кредита" : "Каждый месяц"}
              </span>
            )}
          </span>
          <span className={`max-w-[42%] shrink-0 rounded-full px-2.5 py-1 text-center text-[11px] leading-tight font-bold ${style.chip}`}>
            {dueLabel(item.daysUntil)}
          </span>
        </span>
        {item.monthly && (
          <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-surface2">
            <span className={`block h-full rounded-full ${style.stripe}`} style={{ width: `${item.progress * 100}%` }} />
          </span>
        )}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="animate-pop text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] border border-line bg-surface2 text-3xl">{icon}</span>
          <h3 className="mt-4 font-display text-[17px] font-semibold">
            {item.monthly ? `Отметить платёж за ${formatDateShort(due)}?` : "Уже потратили?"}
          </h3>
          <p className="mt-2 text-sm font-medium text-muted">
            {title} · <span className="tabular-nums">{formatMoney(item.amount)}</span>
          </p>
          <p className="mt-1 text-xs font-medium text-muted">
            Срок: {formatDateFull(due)} · расход запишется в историю
          </p>
          {loan && (
            <label className="mt-4 block text-left text-xs font-semibold text-muted">
              Фактически внесено, ₽
              <input inputMode="decimal" value={actualText} onChange={(e) => setActualText(e.target.value)}
                className="mt-1 h-12 w-full rounded-2xl border border-line bg-surface2 px-4 text-base font-semibold text-ink outline-none focus:border-accent" />
              <span className="mt-2 block font-medium">Подтверждай, только если банк засчитал этот взнос. Другие суммы по графику не изменятся.</span>
            </label>
          )}
          <div className="mt-5 grid gap-2">
            <button
              onClick={() => {
                if (actual === null) return;
                confirmFutureExpense({ source: item.source, id: item.id, cycle: item.cycle, loanId: item.loanId }, actual);
                setOpen(false);
              }}
              disabled={actual === null}
              className="press flex h-13 items-center justify-center gap-2 rounded-2xl bg-income text-[15px] font-bold text-on-accent disabled:opacity-40"
            >
              <Check size={18} strokeWidth={3} /> {item.monthly ? "Да, оплатил" : "Да, потратил"}
            </button>
            {!loan && (
              <button
                onClick={() => {
                  if (!confirmDelete) { setConfirmDelete(true); return; }
                  if (item.source === "transaction") stopRegularReminder(item.id);
                  else deletePlannedExpense(item.id);
                  setOpen(false);
                }}
                className="press flex h-13 items-center justify-center gap-2 rounded-2xl bg-expense-soft text-[15px] font-bold text-expense"
              >
                <Trash2 size={16} />
                {item.source === "transaction"
                  ? confirmDelete ? "Выключить? История сохранится" : "Отключить повтор"
                  : confirmDelete ? "Точно удалить план?" : item.monthly ? "Отменить ежемесячный план" : "Удалить план"}
              </button>
            )}
            <button onClick={() => setOpen(false)} className="press h-12 rounded-2xl text-[15px] font-bold text-muted">
              Ещё нет
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

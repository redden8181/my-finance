import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { formatMoney, formatDateFull } from "../utils/format";
import { NOTICE_DAYS, EXPENSE_GROUPS, expenseGroup, totalFutureExpenses, type FutureExpense } from "../store/futureExpenses";
import { FutureExpenseCard } from "./FutureExpenseCard";

function ExpenseGroups({ items, onEditPlanned }: {
  items: FutureExpense[]; onEditPlanned: (id: string, cycle: string) => void;
}) {
  return <div className="space-y-3">
    {EXPENSE_GROUPS.map(group => {
      const entries = items.filter(item => expenseGroup(item) === group.key);
      if (!entries.length) return null;
      return <div key={group.key} className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-semibold text-muted">
          <span>{group.title}</span><span className="tabular-nums">{formatMoney(totalFutureExpenses(entries))}</span>
        </div>
        {entries.map((item, index) => (
          <FutureExpenseCard key={`${item.source}:${item.loanId ?? ""}:${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned} />
        ))}
      </div>;
    })}
  </div>;
}

export function PlansScreen({ onAddPlanned, onEditPlanned, initialView }: {
  onAddPlanned: () => void;
  onEditPlanned: (id: string, cycle: string) => void;
  initialView: "month" | "all";
}) {
  const { futureExpenses, monthFutureExpenses, plannedTotal } = useAppStore();
  const [view, setView] = useState(initialView);
  const [laterExpanded, setLaterExpanded] = useState(true);
  const monthPlannedTotal = totalFutureExpenses(monthFutureExpenses);
  const upcoming = futureExpenses.filter(item => item.daysUntil <= NOTICE_DAYS);
  const later = futureExpenses.filter(item => item.daysUntil > NOTICE_DAYS);
  const upcomingTotal = totalFutureExpenses(upcoming);
  const laterTotal = totalFutureExpenses(later);
  const now = new Date();
  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <h1 className="font-display text-[25px] font-bold tracking-tight">Планы</h1>
      <button type="button" onClick={onAddPlanned} aria-label="Добавить будущую трату" className="press flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-accent-ink">
        <Plus size={14} strokeWidth={3} /> Добавить
      </button>
    </div>
    <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface2 p-1" aria-label="Период планов">
      {(["month", "all"] as const).map(value => <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)} className={`press min-h-10 rounded-xl px-2 text-sm font-bold ${view === value ? "bg-surface text-accent-ink shadow-sm" : "text-muted"}`}>{value === "month" ? "Этот месяц" : "Все планы"}</button>)}
    </div>
    {view === "month" ? (
      <section className="rounded-[26px] border border-line bg-surface p-4">
        <div className="space-y-3">
          <div className="text-center">
            <p className="text-xs font-semibold text-muted">Неоплаченные планы · {now.toLocaleDateString("ru-RU", { month: "long", year: "numeric" })}</p>
            <p className="mt-1 font-display text-2xl font-bold">{formatMoney(monthPlannedTotal)}</p>
          </div>
          {monthFutureExpenses.length === 0 && <p className="text-center text-sm text-muted">На этот месяц больше нет запланированных расходов.</p>}
          {EXPENSE_GROUPS.map(group => {
            const entries = monthFutureExpenses.filter(item => expenseGroup(item) === group.key);
            if (!entries.length) return null;
            return <div key={group.key} className="rounded-2xl border border-line bg-surface2 p-3">
              <div className="mb-2 flex justify-between gap-2 text-xs font-bold"><span>{group.title}</span><span className="tabular-nums">{formatMoney(totalFutureExpenses(entries))}</span></div>
              {entries.map(item => (
                <div key={`${item.source}:${item.loanId ?? ""}:${item.id}:${item.cycle}`} className="flex justify-between gap-2 border-t border-line py-2 text-xs">
                  <span className="min-w-0 break-words"><span className="block font-semibold">{item.title || "Платёж"}</span><span className="text-muted">{formatDateFull(item.dueDate.toISOString())}</span></span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatMoney(item.amount)}</span>
                </div>
              ))}
            </div>;
          })}
          <p className="text-[11px] text-muted">Только даты текущего месяца. Цели накоплений не являются долгом; создание плана не списывает баланс.</p>
        </div>
        <button type="button" onClick={() => setView("all")} className="press mt-3 min-h-11 w-full rounded-2xl bg-accent-soft text-sm font-bold text-accent-ink">Ко всем планам и оплате</button>
      </section>
    ) : (
      <section className="space-y-3" aria-label="Все будущие траты">
        {futureExpenses.length === 0 ? (
          <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-sm font-medium text-muted">
            Пока нет планов. Добавь план на любую дату.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-between gap-2 rounded-2xl border border-line bg-surface px-3 py-3 text-[13px] font-semibold">
              <span>Всего запланировано</span>
              <span className="text-accent-ink font-bold tabular-nums">{formatMoney(plannedTotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-1 text-xs font-semibold text-muted">
              <span>Ближайшие · {upcoming.length}</span>
              <span className="font-bold tabular-nums text-ink">{formatMoney(upcomingTotal)}</span>
            </div>
            {upcoming.length === 0 ? (
              <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-xs font-medium text-muted">
                На ближайшие 10 дней нет планов.
              </p>
            ) : (
              <ExpenseGroups items={upcoming} onEditPlanned={onEditPlanned} />
            )}
            {later.length > 0 && (
              <div className="space-y-2.5">
                <button type="button" aria-expanded={laterExpanded} aria-controls="later-expenses"
                  onClick={() => setLaterExpanded(value => !value)}
                  className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-3 text-xs font-semibold text-muted">
                  <span>Позже · {later.length}</span>
                  <span className="flex items-center gap-1 font-bold tabular-nums text-ink">
                    {formatMoney(laterTotal)}
                    <ChevronDown size={16} aria-hidden="true" className={laterExpanded ? "rotate-180 text-muted" : "text-muted"} />
                  </span>
                </button>
                {laterExpanded && (
                  <div id="later-expenses" className="space-y-2.5">
                    <ExpenseGroups items={later} onEditPlanned={onEditPlanned} />
                  </div>
                )}
              </div>
            )}
            <p className="px-1 text-[11px] leading-relaxed text-muted">
              В общем итоге все разовые планы, цели (полная стоимость) и ближайший неоплаченный платёж каждого обязательства. Пополнения целей уменьшают доступный баланс, но не считаются расходами.
            </p>
          </div>
        )}
      </section>
    )}
  </div>;
}

import { useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Coins,
  HandCoins,
  History,
  Package,
  Plus,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import {
  getBalanceSeries,
  getCarryover,
  getDebtRemaining,
  getMonthStats,
} from "../store/useStore";
import type { Transaction } from "../types";
import { formatMoney, toISODate } from "../utils/format";
import { currentWeekTransactions, groupTransactionsByDate } from "../store/transactionHistory";
import { NOTICE_DAYS } from "../store/futureExpenses";
import { FutureExpenseCard } from "./FutureExpenseCard";
import { Sparkline } from "./Sparkline";
import { TransactionDayGroups } from "./TransactionDayGroups";

export function HomeScreen({
  onEdit,
  onOpenDebts,
  onOpenHistory,
  onAddPlanned,
  onEditPlanned,
}: {
  onEdit: (tx: Transaction) => void;
  onOpenDebts: () => void;
  onOpenHistory: () => void;
  onAddPlanned: () => void;
  onEditPlanned: (id: string, cycle: string) => void;
}) {
  const { transactions, balance, futureExpenses, debts, plannedTotal } = useAppStore();

  const [laterExpanded, setLaterExpanded] = useState(true);
  const futureSection = useRef<HTMLElement>(null);
  const upcoming = futureExpenses.filter(item => item.daysUntil <= NOTICE_DAYS);
  const later = futureExpenses.filter(item => item.daysUntil > NOTICE_DAYS);
  const upcomingTotal = upcoming.reduce((sum, item) => sum + item.amount, 0);
  const laterTotal = later.reduce((sum, item) => sum + item.amount, 0);
  const showBreakdown = () => {
    setLaterExpanded(true);
    futureSection.current?.scrollIntoView?.({ block: "start" });
  };
  const now = new Date();
  const monthStats = useMemo(
    () => getMonthStats(transactions, now.getFullYear(), now.getMonth()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions]
  );
  const carryover = useMemo(
    () => getCarryover(transactions, now.getFullYear(), now.getMonth()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions]
  );
  const series = useMemo(() => getBalanceSeries(transactions, 30), [transactions]);

  const debtSummary = useMemo(() => {
    const active = debts.filter((d) => !d.isPaid);
    // Учитываем частичные возвраты — показываем остаток
    const iOwe = active
      .filter((d) => d.direction === "i_owe")
      .reduce((s, d) => s + getDebtRemaining(d, transactions), 0);
    const owedToMe = active
      .filter((d) => d.direction === "owed_to_me")
      .reduce((s, d) => s + getDebtRemaining(d, transactions), 0);
    return { count: active.length, iOwe, owedToMe };
  }, [debts, transactions]);

  const today = toISODate(now);
  const grouped = useMemo(() => {
    const [year, month, day] = today.split("-").map(Number);
    return groupTransactionsByDate(currentWeekTransactions(transactions, new Date(year, month - 1, day)));
  }, [transactions, today]);

  const isEmpty = transactions.length === 0;
  let section = 0;
  const delay = () => `${section++ * 80}ms`;

  return (
    <div className="space-y-6">
      {/* ---- Баланс ---- */}
      <section
        className="glow-card animate-rise relative overflow-hidden rounded-[26px] border border-line bg-surface"
        style={{ animationDelay: delay() }}
      >
        {/* Свечение: радиальный градиент из верхнего правого угла.
            Без размытых кругов — у градиента нет краёв и обрезки углов. */}
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden
          style={{
            background:
              "radial-gradient(115% 90% at 100% 0%, var(--orb-1) 0%, transparent 58%)",
            opacity: 0.65,
          }}
        />
        <div className="relative p-5 pb-0">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
              Общий баланс
            </p>
          </div>
          <p className="mt-2 font-display text-[38px] leading-none font-bold tracking-tight">
            {formatMoney(balance)}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="min-w-0 rounded-2xl bg-income-soft px-3.5 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-income/20">
                  <TrendingUp size={15} className="text-income" strokeWidth={2.6} />
                </span>
                <span className="text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
                  Доходы
                </span>
              </div>
              <span className="mt-1.5 block text-[15px] leading-snug font-bold text-income tabular-nums [overflow-wrap:anywhere]">
                {formatMoney(monthStats.income)}
              </span>
            </div>
            <div className="min-w-0 rounded-2xl bg-expense-soft px-3.5 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-expense/20">
                  <TrendingDown size={15} className="text-expense" strokeWidth={2.6} />
                </span>
                <span className="text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
                  Расходы
                </span>
              </div>
              <span className="mt-1.5 block text-[15px] leading-snug font-bold text-expense tabular-nums [overflow-wrap:anywhere]">
                {formatMoney(monthStats.expense)}
              </span>
            </div>
          </div>
        </div>

        {!isEmpty && (
          <div className="relative mt-4 h-16 px-2 opacity-90">
            <Sparkline data={series} />
          </div>
        )}

        <div className="relative mt-4 space-y-2.5 border-t border-line px-5 py-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium text-muted">Итого за месяц</span>
            <span
              className={`flex items-center gap-1 font-bold tabular-nums ${
                monthStats.net > 0
                  ? "text-income"
                  : monthStats.net < 0
                    ? "text-expense"
                    : "text-ink"
              }`}
            >
              {monthStats.net !== 0 &&
                (monthStats.net > 0 ? (
                  <ArrowUpRight size={14} strokeWidth={2.6} />
                ) : (
                  <ArrowDownRight size={14} strokeWidth={2.6} />
                ))}
              {formatMoney(monthStats.net, true)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-medium text-muted">
              <Package size={14} />
              Остаток за прошлый месяц
            </span>
            <span className="font-bold tabular-nums">{formatMoney(carryover)}</span>
          </div>
          {plannedTotal > 0 && (
            <button type="button" onClick={showBreakdown} aria-label="Расшифровка будущих трат"
              aria-controls="future-expenses-list"
              className="press flex min-h-11 w-full items-center justify-between gap-2 text-left">
              <span className="flex items-center gap-1.5 font-medium text-muted">
                <Target size={14} />
                Будущие траты
              </span>
              <span className="flex items-center gap-1 font-bold text-accent-ink tabular-nums">
                {formatMoney(plannedTotal)}
                <ChevronRight size={16} aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      </section>

      <section ref={futureSection} id="future-expenses-list" aria-labelledby="future-expenses"
        className="animate-rise scroll-mt-24" style={{ animationDelay: delay() }}>
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 id="future-expenses" className="flex items-center gap-2 text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
            <Target size={13} />
            Будущие траты
          </h2>
          <button
            onClick={onAddPlanned}
            aria-label="Добавить будущую трату"
            className="press flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-accent-ink"
          >
            <Plus size={13} strokeWidth={3} />
            Добавить
          </button>
        </div>

        {futureExpenses.length === 0 ? (
          <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-sm font-medium text-muted">
            Пока нет будущих трат. Добавь план на любую дату.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1 text-xs font-semibold text-muted">
              <span>Ближайшие · {upcoming.length}</span>
              <span className="font-bold tabular-nums text-ink">{formatMoney(upcomingTotal)}</span>
            </div>
            {upcoming.length === 0 ? (
              <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-xs font-medium text-muted">
                В ближайшие 10 дней нет платежей.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upcoming.map((item, index) => (
                  <FutureExpenseCard key={`${item.source}:${item.loanId ?? ""}:${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned} />
                ))}
              </div>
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
                    {later.map((item, index) => (
                      <FutureExpenseCard key={`${item.source}:${item.loanId ?? ""}:${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned} />
                    ))}
                  </div>
                )}
              </div>
            )}
            <p className="px-1 text-[11px] leading-relaxed text-muted">
              В сумме все планы и ближайший неоплаченный платёж каждой регулярной траты или кредита. Баланс изменится только после оплаты.
            </p>
          </div>
        )}
      </section>

      {/* ---- Долги ---- */}
      <section className="animate-rise" style={{ animationDelay: delay() }}>
        <button
          onClick={onOpenDebts}
          className="press flex w-full items-center gap-3.5 rounded-[26px] border border-line bg-surface p-4 text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft">
            <HandCoins size={21} className="text-accent-ink" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">Долги</span>
            {debtSummary.count > 0 ? (
              <span className="mt-0.5 block text-xs font-medium text-muted">
                {debtSummary.owedToMe > 0 && (
                  <span className="text-income">вернут вам {formatMoney(debtSummary.owedToMe)}</span>
                )}
                {debtSummary.owedToMe > 0 && debtSummary.iOwe > 0 && " · "}
                {debtSummary.iOwe > 0 && (
                  <span className="text-expense">вы должны {formatMoney(debtSummary.iOwe)}</span>
                )}
              </span>
            ) : (
              <span className="mt-0.5 block text-xs font-medium text-muted">
                Нет активных долгов
              </span>
            )}
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" />
        </button>
      </section>

      {/* ---- История ---- */}
      <section className="animate-rise" style={{ animationDelay: delay() }}>
        <h2 className="mb-2.5 flex items-center gap-2 px-1 text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
          <History size={13} />
          История за 7 дней
        </h2>

        {isEmpty ? (
          <div className="flex flex-col items-center rounded-[26px] border border-dashed border-line bg-surface/40 px-6 py-12 text-center">
            <span className="glow-accent flex h-20 w-20 items-center justify-center rounded-full bg-accent-soft">
              <Coins size={34} className="text-accent-ink" strokeWidth={1.8} />
            </span>
            <p className="mt-4 font-display text-[15px] font-semibold">Пока пусто</p>
            <p className="mt-1.5 max-w-[240px] text-sm font-medium text-muted">
              Нажмите «+», чтобы добавить первую операцию
            </p>
          </div>
        ) : grouped.length === 0 ? (
          <p className="rounded-[22px] border border-line bg-surface px-4 py-4 text-sm font-medium text-muted">
            За последние 7 дней операций не было.
          </p>
        ) : (
          <TransactionDayGroups groups={grouped} onEdit={onEdit} relative />
        )}
        <button type="button" onClick={onOpenHistory}
          className="press mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 text-sm font-bold text-accent-ink">
          Посмотреть всю историю
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}

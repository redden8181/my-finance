import { useMemo } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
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
  getCarryover,
  getDebtRemaining,
  getMonthStats,
} from "../store/useStore";
import type { Transaction } from "../types";
import { formatMoney, toISODate } from "../utils/format";
import { currentWeekTransactions, groupTransactionsByDate } from "../store/transactionHistory";
import { NOTICE_DAYS, totalFutureExpenses } from "../store/futureExpenses";
import { FutureExpenseCard } from "./FutureExpenseCard";
import { TransactionDayGroups } from "./TransactionDayGroups";

function OverviewTile({ label, amount, kind, onClick, wide = false }: {
  label: string;
  amount: number;
  kind: "plan" | "incoming" | "outgoing" | "neutral";
  wide?: boolean;
  onClick: () => void;
}) {
  const active = kind === "plan" || amount > 0;
  const tone = kind === "plan" ? "var(--accent-ink)" : kind === "incoming" ? "var(--income)" : kind === "outgoing" ? "var(--expense)" : "var(--muted)";
  const color = active ? tone : "var(--muted)";
  const formatted = formatMoney(amount);
  const amountClass = formatted.length > 13 ? "text-[10px]" : formatted.length > 10 ? "text-[12px]" : "text-[clamp(13px,3.8vw,16px)]";
  const fill = kind === "plan" ? "var(--accent)" : tone;
  const background = active
    ? `radial-gradient(135% 120% at ${kind === "incoming" ? "0%" : "100%"} 10%, color-mix(in srgb, ${fill} ${kind === "plan" ? 11 : 17}%, transparent) 0%, transparent 76%)`
    : undefined;

  return (
    <button type="button" aria-label={kind === "neutral" ? "Нет долгов" : label} onClick={onClick}
      data-overview-tile={kind} data-active={active}
      className={`press relative isolate flex min-w-0 flex-col justify-end gap-1.5 overflow-hidden rounded-[20px] border border-line bg-surface p-2.5 text-left focus-visible:outline-2 focus-visible:outline-accent ${wide ? "col-span-2" : ""}`}
      style={{ backgroundImage: background }}>
      <span aria-hidden="true" className="pointer-events-none absolute -right-2 -top-2 h-[96%] aspect-square opacity-[0.12]" style={{ color }}>
        {kind === "plan" ? <Target className="h-full w-full" strokeWidth={1.7} /> : <>
          <HandCoins aria-hidden="true" className="absolute -bottom-1 right-0 h-[88%] w-[88%]" strokeWidth={1.6}>
            <g fill="currentColor" stroke="none" fontSize="4.3" fontWeight="700" fontFamily="system-ui, sans-serif" textAnchor="middle">
              <text x="6" y="6.5">₽</text>
              <text x="16" y="10.5">₽</text>
            </g>
          </HandCoins>
          {kind === "incoming"
            ? <ArrowDownRight className="absolute right-2 top-1 h-[36%] w-[36%]" strokeWidth={2.2} />
            : kind === "outgoing" ? <ArrowUpRight className="absolute right-2 top-1 h-[36%] w-[36%]" strokeWidth={2.2} /> : null}
        </>}
      </span>
      <span className="relative flex min-h-[2.35em] items-end text-[clamp(11px,3.25vw,13px)] font-semibold leading-tight text-muted">{label}</span>
      {kind === "neutral" ? (
        <span className="relative min-w-0 text-[clamp(11px,3.25vw,13px)] font-medium leading-tight text-muted">Нет долгов</span>
      ) : (
        <span className={`relative min-w-0 font-display font-bold leading-tight tabular-nums [overflow-wrap:anywhere] ${amountClass}`}
          style={{ color: kind === "plan" ? "var(--ink)" : color }}>{formatted}</span>
      )}
    </button>
  );
}

export function HomeScreen({
  onEdit,
  onOpenPlans,
  onOpenDebts,
  onOpenHistory,
  onOpenAnalytics,
  onAddPlanned,
  onEditPlanned,
}: {
  onEdit: (tx: Transaction) => void;
  onOpenPlans: (view: "month" | "all") => void;
  onOpenDebts: () => void;
  onOpenHistory: () => void;
  onOpenAnalytics: (mode: "all" | "income" | "expense") => void;
  onAddPlanned: () => void;
  onEditPlanned: (id: string, cycle: string) => void;
}) {
  const { transactions, balance, futureExpenses, monthFutureExpenses, debts } = useAppStore();
  const monthPlannedTotal = totalFutureExpenses(monthFutureExpenses);
  const upcoming = futureExpenses.filter(item => item.daysUntil <= NOTICE_DAYS && item.goalSaved === undefined);
  const preview = upcoming.slice(0, 3);
  const debtTotals = useMemo(() => {
    const totals = { iOwe: 0, owedToMe: 0 };
    for (const debt of debts) {
      if (debt.isPaid) continue;
      const remaining = Math.round(getDebtRemaining(debt, transactions) * 100);
      if (debt.direction === "i_owe") totals.iOwe += remaining;
      else if (debt.direction === "owed_to_me") totals.owedToMe += remaining;
    }
    return { iOwe: totals.iOwe / 100, owedToMe: totals.owedToMe / 100 };
  }, [debts, transactions]);
  const hasIncoming = debtTotals.owedToMe > 0;
  const hasOutgoing = debtTotals.iOwe > 0;
  const noDebts = !hasIncoming && !hasOutgoing;
  const hasBothDebts = hasIncoming && hasOutgoing;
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

  const today = toISODate(now);
  const grouped = useMemo(() => {
    const [year, month, day] = today.split("-").map(Number);
    return groupTransactionsByDate(currentWeekTransactions(transactions, new Date(year, month - 1, day)));
  }, [transactions, today]);

  const isEmpty = transactions.length === 0;
  let section = 0;
  const delay = () => `${section++ * 80}ms`;

  return (
    <div className="space-y-4">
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
              "radial-gradient(115% 90% at 100% 0%, color-mix(in srgb, var(--accent) 23%, transparent) 0%, var(--orb-1) 22%, transparent 66%)",
            opacity: 1,
          }}
        />
        <div className="relative p-5 pb-0">
          <button type="button" aria-label="Общая аналитика" onClick={() => onOpenAnalytics("all")}
            className="press block w-full text-left">
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              <span className="flex-1 text-[11px] font-bold tracking-[0.18em] text-muted uppercase">Общий баланс</span>
              <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
            </span>
            <span className="mt-2 block font-display text-[38px] leading-none font-bold tracking-tight">{formatMoney(balance)}</span>
          </button>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => onOpenAnalytics("income")} aria-label="Аналитика доходов" className="press min-w-0 rounded-2xl bg-income-soft px-3.5 py-3 text-left">
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-income/20">
                  <TrendingUp size={15} className="text-income" strokeWidth={2.6} />
                </span>
                <span className="text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
                  Доходы
                </span>
              </span>
              <span className="mt-1.5 block text-[15px] leading-snug font-bold text-income tabular-nums [overflow-wrap:anywhere]">
                {formatMoney(monthStats.income)}
              </span>
            </button>
            <button type="button" onClick={() => onOpenAnalytics("expense")} aria-label="Аналитика расходов" className="press min-w-0 rounded-2xl bg-expense-soft px-3.5 py-3 text-left">
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-expense/20">
                  <TrendingDown size={15} className="text-expense" strokeWidth={2.6} />
                </span>
                <span className="text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
                  Расходы
                </span>
              </span>
              <span className="mt-1.5 block text-[15px] leading-snug font-bold text-expense tabular-nums [overflow-wrap:anywhere]">
                {formatMoney(monthStats.expense)}
              </span>
            </button>
          </div>
        </div>

        <button type="button" aria-label="Итоги месяца в аналитике" onClick={() => onOpenAnalytics("all")} className="press relative mt-4 block w-full space-y-2.5 border-t border-line px-5 py-4 text-left text-sm">
          <span className="flex items-center justify-between">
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
          </span>
          {monthStats.savingsNet !== 0 && <span className="flex items-center justify-between">
            <span className="font-medium text-muted">{monthStats.savingsNet>0?"В накопления":"Из накоплений"}</span>
            <span className="font-bold tabular-nums text-accent-ink">{formatMoney(-monthStats.savingsNet,true)}</span>
          </span>}
          <span className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-medium text-muted">
              <Package size={14} />
              Остаток за прошлый месяц
            </span>
            <span className="font-bold tabular-nums">{formatMoney(carryover)}</span>
          </span>
        </button>
      </section>

      <section aria-label="Планы и долги" data-layout={noDebts ? "empty" : hasBothDebts ? "both" : "one"}
        className={`animate-rise grid gap-2 ${noDebts || hasBothDebts ? "grid-cols-3" : "grid-cols-2"}`}
        style={{ animationDelay: delay(), gridAutoRows: "minmax(clamp(88px, calc((min(100vw, 430px) - 3.5rem) / 3), 125px), auto)" }}>
        <OverviewTile label="Планы на месяц" amount={monthPlannedTotal} kind="plan" wide={noDebts} onClick={() => onOpenPlans("month")} />
        {hasIncoming && <OverviewTile label="Мне должны" amount={debtTotals.owedToMe} kind="incoming" onClick={onOpenDebts} />}
        {hasOutgoing && <OverviewTile label="Я должен" amount={debtTotals.iOwe} kind="outgoing" onClick={onOpenDebts} />}
        {noDebts && <OverviewTile label="Долги" amount={0} kind="neutral" onClick={onOpenDebts} />}
      </section>

      <section id="future-expenses-list" className="animate-rise" style={{ animationDelay: delay() }}>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
            <Target size={13} /> Ближайшие платежи
          </h2>
          <button type="button" onClick={onAddPlanned} aria-label="Добавить будущую трату"
            className="press flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-accent-ink">
            <Plus size={13} strokeWidth={3} /> Добавить
          </button>
        </div>
        <div className="space-y-2.5">
          {preview.length === 0 ? (
            <p className="rounded-[22px] border border-dashed border-line bg-surface/40 px-4 py-3 text-sm font-medium text-muted">В ближайшие 10 дней нет платежей.</p>
          ) : preview.map((item, index) => (
            <FutureExpenseCard key={`${item.source}:${item.loanId ?? ""}:${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned} homePreview />
          ))}
        </div>
      </section>

      {/* ---- История ---- */}
      <section aria-label="История на главной" className="animate-rise [&>div>div>div.bg-surface]:border-line/60 [&>div>div>div.bg-surface]:bg-surface/45 [&>div>div>div.bg-surface]:divide-line/65 [&>div>div>div.bg-surface>button>span:first-child]:border-line/60 [&>div>div>div.bg-surface>button>span:first-child]:bg-surface2/50 [&>div>div>div.bg-surface>button>span:first-child]:saturate-75" style={{ animationDelay: delay() }}>
        <h2 className="mb-2.5 flex items-center gap-2 px-1 text-[11px] font-semibold tracking-[0.18em] text-muted uppercase">
          <History size={13} />
          История за 7 дней
        </h2>

        {isEmpty ? (
          <div className="flex flex-col items-center rounded-[26px] border border-dashed border-line/60 bg-surface/30 px-6 py-12 text-center">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-surface2/50">
              <Coins size={34} className="text-muted" strokeWidth={1.8} />
            </span>
            <p className="mt-4 font-display text-[15px] font-semibold">Пока пусто</p>
            <p className="mt-1.5 max-w-[240px] text-sm font-medium text-muted">
              Нажмите «+», чтобы добавить первую операцию
            </p>
          </div>
        ) : grouped.length === 0 ? (
          <p className="rounded-[22px] border border-line/60 bg-surface/45 px-4 py-4 text-sm font-medium text-muted">
            За последние 7 дней операций не было.
          </p>
        ) : (
          <TransactionDayGroups groups={grouped} onEdit={onEdit} relative />
        )}
        <button type="button" onClick={onOpenHistory}
          className="press mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border border-line/60 bg-surface/35 px-4 text-sm font-semibold text-muted">
          Посмотреть всю историю
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}

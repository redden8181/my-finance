import { useState } from "react";
import { Check, Landmark, Pencil, PiggyBank, Repeat, Trash2 } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { NOTICE_DAYS, savingsProgress, type FutureExpense } from "../store/futureExpenses";
import { formatDateFull, formatDateShort, formatMoney, pluralize } from "../utils/format";
import { parseLoanAmount } from "../store/loans";
import { Sheet } from "./Sheet";

const URGENCY_FILL = {
  none: "bg-line",
  green: "bg-emerald-500",
  yellow: "bg-amber-500",
  orange: "bg-orange-500",
  red: "bg-red-500",
} as const;

function dueLabel(daysUntil: number): string {
  const count = Math.abs(daysUntil);
  const duration = `${count} ${pluralize(count, "день", "дня", "дней")}`;
  if (daysUntil < 0) return `Просрочено на ${duration}`;
  if (daysUntil === 0) return "Сегодня";
  if (daysUntil === 1) return "Завтра";
  return `Через ${duration}`;
}

export function FutureExpenseCard({ item, index, onEditPlanned, homePreview = false }: {
  item: FutureExpense; index: number; onEditPlanned: (id: string, cycle: string) => void; homePreview?: boolean;
}) {
  const { confirmFutureExpense, deletePlannedExpense, getCategoryById, stopRegularReminder } = useAppStore();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actualText, setActualText] = useState(String(item.amount).replace(".", ","));
  const loan = item.source === "loan";
  const goal = item.goalSaved !== undefined;
  const savings = savingsProgress(item, new Date());
  const canPay = !item.monthly || item.daysUntil <= NOTICE_DAYS;
  const actual = loan || goal ? parseLoanAmount(actualText) : item.amount;
  const cat = getCategoryById(item.categoryId);
  const title = item.title || cat?.name || "Платёж";
  const icon = cat?.icon || "🏷️";
  // На главной выделяем только платежи, которые действительно близко.
  const urgent = homePreview && !goal;
  const days = item.daysUntil;
  const fill = goal ? "bg-emerald-500" : !urgent ? URGENCY_FILL[item.level]
    : days <= 0 ? "bg-red-500" : days <= 2 ? "bg-orange-500" : days <= 3 ? "bg-amber-500"
      : days <= 5 ? "bg-amber-500/45" : "bg-muted/25";
  const deadlineTone = !urgent ? "text-muted"
    : days <= 0 ? "text-red-700 dark:text-red-300" : days <= 2 ? "text-orange-700 dark:text-orange-300"
      : days <= 3 ? "text-amber-700 dark:text-amber-300" : "text-muted";
  const due = item.dueDate.toISOString();
  // Оформление без изменения финансовой логики: график кредита или явно названный кредитный платёж.
  const creditWords = /(?:^|[^\p{L}])(?:авто)?кредит\p{L}*(?=$|[^\p{L}])|(?:^|[^\p{L}])(?:ипотек\p{L}*|рассрочк\p{L}*)(?=$|[^\p{L}])/iu;
  const highlightLoan = homePreview && !goal && (loan || creditWords.test(title) || creditWords.test(cat?.name ?? ""));
  const loanBackground = highlightLoan
    ? "linear-gradient(90deg, var(--surface) 0%, color-mix(in srgb, #759be0 7%, var(--surface)) 38%, color-mix(in srgb, #759be0 28%, var(--surface)) 100%)"
    : undefined;

  return (
    <>
      <button
        onClick={() => { setOpen(true); setConfirmDelete(false); setActualText(String(item.amount).replace(".", ",")); }}
        className="press animate-rise relative block w-full overflow-hidden rounded-[22px] border border-line bg-surface px-4 pb-4 pt-3 text-left"
        data-payment-tone={highlightLoan ? "credit" : undefined}
        style={{ animationDelay: `${Math.min(index, 6) * 55}ms`, backgroundImage: loanBackground }}
      >
        {highlightLoan && <Landmark aria-hidden="true" data-credit-watermark className="pointer-events-none absolute -right-2 -top-2 h-[110%] w-auto aspect-square text-sky-800/12 dark:text-sky-300/12" strokeWidth={1.6} />}
        <span className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface2 text-xl">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{title}</span>
            <span className="mt-0.5 block text-xs font-medium text-muted">
              {item.daysUntil > NOTICE_DAYS ? formatDateFull(due) : formatDateShort(due)} · <span className="tabular-nums">{formatMoney(item.amount)}</span>
            </span>
            {goal && <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
              <PiggyBank size={12} aria-hidden="true" /> Цель накоплений
            </span>}
            {item.monthly && (
              <span className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${highlightLoan ? "text-sky-800 dark:text-sky-300" : "text-muted"}`}>
                {!highlightLoan && (loan ? <Landmark size={12} aria-hidden="true" /> : <Repeat size={12} aria-hidden="true" />)} {loan ? "По графику кредита" : "Каждый месяц"}
              </span>
            )}
          </span>
          <span className={`max-w-[38%] shrink-0 text-right text-[11px] font-semibold leading-tight ${deadlineTone}`}>
            {goal && item.daysUntil < 0 ? "Срок прошёл" : dueLabel(item.daysUntil)}
          </span>
        </span>
        {goal && (
          <span className="mt-2 block text-[11px] font-semibold leading-relaxed text-muted">
            <span className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
              <span>Отложено <b className="tabular-nums text-income">{formatMoney(savings.saved)}</b></span>
              <span>{savings.remaining === 0 ? "Цель достигнута" : `Осталось ${formatMoney(savings.remaining)}`}</span>
            </span>
            {savings.remaining > 0 && <span className="mt-0.5 block">{item.daysUntil > 0 ? `Откладывать ~${formatMoney(savings.perMonth)}/мес.` : "Осталось накопить к сроку"}</span>}
          </span>
        )}
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-4 bottom-1.5 h-[3px] overflow-hidden rounded-full bg-surface2">
          <span className={`block h-full rounded-full ${fill}`} style={{ width: `${(goal ? savings.progress : item.progress) * 100}%` }} />
        </span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="animate-pop text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] border border-line bg-surface2 text-3xl">{icon}</span>
          <h3 className="mt-4 font-display text-[17px] font-semibold">
            {goal ? "Цель накоплений" : !canPay ? "Будущий платёж" : item.monthly ? `Отметить платёж за ${formatDateShort(due)}?` : "Уже потратили?"}
          </h3>
          <p className="mt-2 text-sm font-medium text-muted">
            {title} · <span className="tabular-nums">{formatMoney(item.amount)}</span>
          </p>
          <p className="mt-1 text-xs font-medium text-muted">
            Срок: {formatDateFull(due)}
            {goal ? " · накопления не списываются с баланса" : canPay ? " · расход запишется в историю" : " · станет доступен к оплате за 10 дней"}
          </p>
          {goal && (
            <p className="mt-3 rounded-xl bg-surface2 p-3 text-sm text-muted">
              Отложено {formatMoney(savings.saved)} из {formatMoney(item.amount)}
              <span className="block text-xs mt-1">Измени сумму накоплений через «Изменить цель». Подтверди расход только после покупки.</span>
            </p>
          )}
          {(loan || goal) && canPay && (
            <label className="mt-4 block text-left text-xs font-semibold text-muted">
              {goal ? "Фактически потрачено, ₽" : "Фактически внесено, ₽"}
              <input inputMode="decimal" value={actualText} onChange={(e) => setActualText(e.target.value)}
                className="mt-1 h-12 w-full rounded-2xl border border-line bg-surface2 px-4 text-base font-semibold text-ink outline-none focus:border-accent" />
              {loan && <span className="mt-2 block font-medium">Подтверждай, только если банк засчитал этот взнос. Другие суммы по графику не изменятся.</span>}
            </label>
          )}
          <div className="mt-5 grid gap-2">
            {canPay && (
            <button
              onClick={() => {
                if (actual === null) return;
                confirmFutureExpense({ source: item.source, id: item.id, cycle: item.cycle, loanId: item.loanId }, actual);
                setOpen(false);
              }}
              disabled={actual === null}
              className="press flex h-13 items-center justify-center gap-2 rounded-2xl bg-income text-[15px] font-bold text-on-accent disabled:opacity-40"
            >
              <Check size={18} strokeWidth={3} /> {goal ? "Завершить цель и записать расход" : item.monthly ? "Да, оплатил" : "Да, потратил"}
            </button>
            )}
            {item.source === "plan" && (
              <button type="button" onClick={() => {
                setOpen(false);
                onEditPlanned(item.id, item.cycle);
              }} className="press flex h-13 items-center justify-center gap-2 rounded-2xl border border-line bg-surface2 text-[15px] font-bold text-ink">
                <Pencil size={16} /> {goal ? "Изменить цель" : "Изменить план"}
              </button>
            )}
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
              {canPay ? "Ещё нет" : "Закрыть"}
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}

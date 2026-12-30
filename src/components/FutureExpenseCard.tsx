import { useState } from "react";
import { Check, Landmark, Pencil, PiggyBank, Repeat, Trash2, ArrowDownLeft } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { NOTICE_DAYS, savingsProgress, type FutureExpense } from "../store/futureExpenses";
import { formatDateFull, formatDateShort, formatMoney, pluralize } from "../utils/format";
import { savingsTransactions, reservedForGoal } from "../store/savings";
import { parseLoanAmount } from "../store/loans";
import { Sheet } from "./Sheet";
import { LoanSkipSheet } from "./LoanSkipSheet";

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
  const { confirmFutureExpense, deletePlannedExpense, getCategoryById, stopRegularReminder, transactions, releaseSavings, loans } = useAppStore();
  const [open, setOpen] = useState(false);
  const [skipOpen,setSkipOpen]=useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReturn,setConfirmReturn]=useState(false);
  const [actualText, setActualText] = useState(String(item.amount).replace(".", ","));
  const loan = item.source === "loan";
  const linkedLoan=loan?loans.find(l=>l.id===item.loanId):undefined;
  const installment=linkedLoan?.schedule.find(row=>row.id===item.id && row.dueDate===item.cycle);
  const goal = item.goalSaved !== undefined;
  const savings = savingsProgress(item, new Date());
  const reserved=goal ? reservedForGoal(transactions,item.id) : 0;
  const transfers=goal ? savingsTransactions(transactions,item.id).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)) : [];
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


  return (
    <>
      <button
        onClick={() => { setOpen(true); setConfirmDelete(false); setConfirmReturn(false); setActualText(String(item.amount).replace(".", ",")); }}
        className="wallet-silk-card wallet-silk-payment press animate-rise relative isolate block w-full overflow-hidden rounded-[22px] border border-line bg-surface px-4 pb-4 pt-3 text-left"
        data-payment-tone={highlightLoan || loan ? "credit" : goal ? "goal" : item.monthly ? "regular" : "one-time"}
        data-payment-urgency={days <= 0 && !goal ? "due" : days <= 2 && !goal ? "soon" : "normal"}
        style={{ animationDelay: `${Math.min(index, 6) * 55}ms` }}
      >
        {highlightLoan && <Landmark aria-hidden="true" data-credit-watermark className="pointer-events-none absolute -right-2 -top-2 h-[110%] w-auto aspect-square text-sky-800/12 dark:text-sky-300/12" strokeWidth={1.6} />}
        <span className="relative flex items-center gap-3">
          <span className="wallet-silk-payment-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface2 text-xl">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{title}</span>
            <span className="mt-0.5 block text-xs font-medium text-muted">
              {homePreview && item.monthly && <>{loan ? "По графику кредита" : "Каждый месяц"} · </>}
              {item.daysUntil > NOTICE_DAYS ? formatDateFull(due) : formatDateShort(due)}
            </span>
            {goal && <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
              <PiggyBank size={12} aria-hidden="true" /> Цель накоплений
            </span>}
            {item.monthly && !homePreview && (
              <span className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${highlightLoan ? "text-sky-800 dark:text-sky-300" : "text-muted"}`}>
                {!highlightLoan && (loan ? <Landmark size={12} aria-hidden="true" /> : <Repeat size={12} aria-hidden="true" />)} {loan ? "По графику кредита" : "Каждый месяц"}
              </span>
            )}
          </span>
          <span className="flex max-w-[43%] min-w-0 shrink-0 flex-col items-end gap-1.5 text-right">
            <span className="wallet-silk-payment-amount font-display text-[clamp(11px,3.8vw,15px)] font-bold leading-tight tabular-nums [overflow-wrap:anywhere]">{formatMoney(item.amount)}</span>
            <span className={`wallet-silk-deadline rounded-full px-2 py-1 text-[10px] font-semibold leading-tight ${deadlineTone}`}>
              {goal && item.daysUntil < 0 ? "Срок прошёл" : dueLabel(item.daysUntil)}
            </span>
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
        <span aria-hidden="true" className="wallet-silk-track pointer-events-none absolute inset-x-4 bottom-1.5 h-[3px] overflow-hidden rounded-full bg-surface2">
          <span className={`block h-full rounded-full ${fill}`} style={{ width: `${(goal ? savings.progress : item.progress) * 100}%` }} />
        </span>
      </button>

      <Sheet label={goal?"Накопления":"Платёж"} compact={homePreview} open={open} onClose={() => setOpen(false)}>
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
            {goal ? " · переводы в цель не считаются расходами" : canPay ? " · расход запишется в историю" : " · станет доступен к оплате за 10 дней"}
          </p>
          {goal && (
            <p className="mt-3 rounded-xl bg-surface2 p-3 text-sm text-muted">
              Отложено {formatMoney(savings.saved)} из {formatMoney(item.amount)}
              <span className="block text-xs mt-1">Пополняй цель через «Накопления» при вводе расхода. Подтверди расход только после покупки.</span>
            </p>
          )}
          {goal && <section className="mt-4 rounded-2xl border border-line bg-surface2/40 p-3 text-left">
            <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-bold">История пополнений</h4><span className="text-xs font-bold text-accent-ink">{formatMoney(reserved)}</span></div>
            <p className="mb-2 mt-1 text-[11px] text-muted">Отложено из доступного баланса</p>
            {transfers.length===0 ? <p className="text-xs text-muted">Пополнений пока нет</p> : <div className="max-h-48 divide-y divide-line overflow-y-auto">{transfers.map(t=><div key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm"><div><p className="font-semibold">{t.savingsKind==="deposit"?"Пополнение":"Возврат на баланс"}</p><p className="text-xs text-muted">{formatDateFull(t.date)}{t.comment?" · "+t.comment:""}</p></div><b className="shrink-0 tabular-nums text-accent-ink">{formatMoney(t.savingsKind==="deposit"?t.amount:-t.amount,true)}</b></div>)}</div>}
            {reserved>0&&<button type="button" className="press mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-2 text-xs font-bold text-muted" onClick={()=>{if(!confirmReturn){setConfirmReturn(true);return;}releaseSavings(item.id);setConfirmReturn(false);}}><ArrowDownLeft size={14}/>{confirmReturn?`Вернуть ${formatMoney(reserved)} на баланс?`:"Вернуть накопления на баланс"}</button>}
          </section>}
          {(loan || goal) && canPay && (
            <label className="mt-4 block text-left text-xs font-semibold text-muted">
              {goal ? "Фактически потрачено, ₽" : "Фактически внесено, ₽"}
              <input inputMode="decimal" value={actualText} onChange={(e) => setActualText(e.target.value)}
                className="mt-1 h-12 w-full rounded-2xl border border-line bg-surface2 px-4 text-base font-semibold text-ink outline-none focus:border-accent" />
              {goal && reserved>0 && <span className="mt-2 block font-medium">При покупке отложенные {formatMoney(reserved)} вернутся в доступный баланс и запишется полный расход. Двойного списания не будет.</span>}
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
            {loan && linkedLoan && installment && <button type="button" onClick={()=>{setOpen(false);setSkipOpen(true);}} className="press flex h-13 items-center justify-center gap-2 rounded-2xl border border-line bg-surface2 text-[15px] font-bold text-ink">Пропустить платёж</button>}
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
                disabled={goal && reserved>0}
                onClick={() => {
                  if (!confirmDelete) { setConfirmDelete(true); return; }
                  if (item.source === "transaction") stopRegularReminder(item.id);
                  else deletePlannedExpense(item.id);
                  setOpen(false);
                }}
                className="press flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-expense-soft text-[15px] font-bold text-expense disabled:opacity-40"
              >
                <Trash2 size={16} />
                {goal && reserved>0 ? "Сначала верни накопления" : item.source === "transaction"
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
      {skipOpen && linkedLoan && installment && <LoanSkipSheet loan={linkedLoan} installment={installment} compact={homePreview} onClose={()=>setSkipOpen(false)}/>}
    </>
  );
}

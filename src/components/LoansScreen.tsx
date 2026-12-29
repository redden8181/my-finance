import { SilkPanel } from "./SilkPanel";
import { useRef, useState } from "react";
import {
  Archive,
  CalendarDays,
  Check,
  ChevronDown,
  CreditCard,
  FileUp,
  Pencil,
  Plus,
} from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { loanDate, nextLoanInstallment, parseLoanAmount, recalculateRemainingLoan, rescheduleMonthlyLoan, MAX_GENERATED_INSTALLMENTS } from "../store/loans";
import type { Loan, LoanInstallment } from "../types";
import { formatDateFull, formatMoney, toISODate } from "../utils/format";
import {
  LoanDateField,
  LoanEditor,
  loanField,
  loanPrimary,
  loanSecondary,
} from "./LoanEditor";
import { Sheet } from "./Sheet";
import { FullscreenForm } from "./FullscreenForm";

type Action =
  | { kind: "new"; pdf: boolean }
  | { kind: "replace" | "close" | "reschedule"; loanId: string }
  | { kind: "edit"; loanId: string; installmentId: string };

const dueLabel = (isoDay: string) => formatDateFull(`${isoDay}T12:00:00`);
const badge = "rounded-full px-2.5 py-1 text-[11px] leading-none font-bold";

function sortedSchedule(loan: Loan): LoanInstallment[] {
  return [...loan.schedule].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

function LoanCard({
  loan,
  onAction,
}: {
  loan: Loan;
  onAction: (action: Action) => void;
}) {
  const { getCategoryById } = useAppStore();
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(12);
  const today = toISODate(new Date());
  const schedule = sortedSchedule(loan);
  const next = nextLoanInstallment(loan);
  const paidCount = schedule.filter((item) => item.paidAt).length;
  const category = getCategoryById(loan.categoryId);

  return (
    <article className="wallet-silk-card wallet-silk-loan overflow-hidden rounded-[26px] border border-line bg-surface">
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={`График: ${loan.title}`}
        onClick={() => setExpanded(!expanded)}
        className="wallet-silk-loan-header press relative isolate flex min-h-16 w-full items-center gap-3 px-4 py-3.5 text-left"
      >
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[17px] text-xl ${loan.closedAt ? "bg-surface2 text-muted" : "bg-accent-soft text-accent-ink"}`}>
          {category?.icon || <CreditCard size={20} aria-hidden="true" />}
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold">{loan.title}</span>
          <span className="mt-0.5 block text-xs text-muted">
            {loan.closedAt ? `Закрыт · ${formatDateFull(loan.closedAt)}` : `График платежей · отмечено ${paidCount} из ${schedule.length}`}
          </span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {!loan.closedAt && (
        <div className="space-y-2.5 px-4 pb-4">
          <div className="wallet-silk-loan-progress h-1.5 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-label="Оплачено взносов" aria-valuenow={paidCount} aria-valuemax={schedule.length || 1}>
            <div className="h-full rounded-full bg-accent" style={{width: `${schedule.length ? paidCount / schedule.length * 100 : 0}%`}} />
          </div>
          {next ? (
            <div className={`wallet-silk-next-payment rounded-[19px] px-3.5 py-3 ${next.dueDate < today ? "bg-expense-soft" : "bg-accent-soft"}`}>
              <p className={`flex items-center gap-1.5 text-xs font-bold ${next.dueDate < today ? "text-expense" : "text-accent-ink"}`}>
                <CalendarDays size={14} aria-hidden="true" /> {next.dueDate < today ? "Просроченный взнос" : "Следующий платёж"}
              </p>
              <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm font-bold">{dueLabel(next.dueDate)}</span>
                <span className="font-display text-sm font-semibold tabular-nums">{formatMoney(next.amount)}</span>
              </p>
            </div>
          ) : (
            <p className="rounded-2xl bg-surface2/50 px-3.5 py-3 text-[13px] leading-relaxed text-muted">
              Все взносы по текущему графику отмечены. Если банк подтвердил полное погашение, закройте кредит.
            </p>
          )}
          {(loan.deferredPayments?.length??0)>0 && <p className="text-xs text-muted">Последний перенос: {dueLabel(loan.deferredPayments!.at(-1)!.from)} → {dueLabel(loan.deferredPayments!.at(-1)!.to)}</p>}

        </div>
      )}

      {expanded && (
        <div className="space-y-2 border-t border-line px-4 py-3.5">
          {!loan.closedAt && (<div className="flex flex-wrap gap-2">
            <button type="button" className={`w-full ${loanSecondary}`} onClick={() => onAction({ kind: "reschedule", loanId: loan.id })}>
              <Pencil size={15} aria-hidden="true" /> Редактировать кредит
            </button>
            <button type="button" className={`flex-1 ${loanSecondary}`} onClick={() => onAction({ kind: "replace", loanId: loan.id })}>
              <FileUp size={15} aria-hidden="true" /> Обновить график
            </button>
            <button type="button" className={`flex-1 text-accent-ink ${loanSecondary}`} onClick={() => onAction({ kind: "close", loanId: loan.id })}>
              <Archive size={15} aria-hidden="true" /> Закрыть кредит
            </button>
          </div>)}
          {schedule.slice(0, limit).map((item) => (
            <div key={item.id} className="wallet-silk-installment flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[17px] bg-surface2/45 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{dueLabel(item.dueDate)}</p>
                <p className="mt-0.5 text-xs tabular-nums text-muted">По графику {formatMoney(item.amount)}</p>
                {item.paidAt && item.paidAmount !== undefined && (
                  <p className="mt-1 text-xs tabular-nums text-income">
                    Внесено {formatMoney(item.paidAmount)} · {formatDateFull(item.paidAt)}
                  </p>
                )}
              </div>
              {item.paidAt ? (
                <span className={`${badge} bg-income-soft text-income`}>{item.historicalPaid ? "Оплачен ранее" : "Оплачен"}</span>
              ) : loan.closedAt ? (
                <span className={`${badge} bg-surface2 text-muted`}>Не записан</span>
              ) : (
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="press flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-surface text-muted"
                    aria-label={`Изменить взнос за ${dueLabel(item.dueDate)}`}
                    onClick={() => onAction({ kind: "edit", loanId: loan.id, installmentId: item.id })}
                  ><Pencil size={16} aria-hidden="true" /></button>

                </div>
              )}
            </div>
          ))}
          {schedule.length > limit && (
            <button type="button" onClick={() => setLimit((value) => value + 12)} className={`w-full ${loanSecondary}`}>
              Показать ещё платежи · {schedule.length - limit}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function InstallmentSheet({loan,installment,onClose}:{loan: Loan; installment: LoanInstallment; onClose:()=>void}) {
  const {editLoanInstallment}=useAppStore();
  const [value,setValue]=useState(String(installment.amount).replace(".",","));
  const [date,setDate]=useState(installment.dueDate);
  const submitted=useRef(false);
  const amount=parseLoanAmount(value);
  const duplicate=loan.schedule.some(row=>row.id!==installment.id&&row.dueDate===date);
  const canSubmit=amount!==null&&!loan.closedAt&&!installment.paidAt&&loanDate(date)!==null&&!duplicate;
  const submit=(event:React.FormEvent)=>{event.preventDefault();if(!canSubmit||amount===null||submitted.current)return;submitted.current=true;editLoanInstallment(loan.id,installment.id,{dueDate:date,amount});onClose();};
  return <FullscreenForm label="Изменить взнос" onHome={onClose} back>
    <header className="flex shrink-0 items-center gap-3 px-5 pt-safe pb-3"><span className="w-10"/><h1 className="flex-1 text-center font-display text-[13px] font-semibold tracking-[0.18em] uppercase">Изменить взнос</h1><span className="w-10"/></header>
    <form className="space-y-4 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-2" onSubmit={submit}>
      <p className="text-[13px] leading-relaxed text-muted">{loan.title} · взнос за {dueLabel(installment.dueDate)} · по графику {formatMoney(installment.amount)}</p>
      <LoanDateField value={date} onChange={setDate}/>
      <label className="block space-y-1.5"><span className="text-sm font-bold">Новая сумма по графику, ₽</span><input value={value} inputMode="decimal" onChange={event=>setValue(event.target.value)} className={loanField}/></label>
      {duplicate?<p role="alert" className="text-xs text-expense">На эту дату уже есть взнос.</p>:<p className="text-xs text-muted">Меняется только план. На баланс это не повлияет.</p>}
      <button type="submit" disabled={!canSubmit} className={loanPrimary}><Check size={18}/>Сохранить взнос</button>
    </form>
  </FullscreenForm>;
}

function LoanRescheduleSheet({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const { rescheduleLoan } = useAppStore();
  const today = toISODate(new Date());
  const [first, setFirst] = useState(sortedSchedule(loan)[0]?.dueDate ?? today);
  const [confirmed, setConfirmed] = useState(false);
  const [history, setHistory] = useState(Boolean(loan.historicalBefore) || loan.schedule.some(row => row.dueDate < today && !row.paidAt));
  const [before, setBefore] = useState(loan.historicalBefore && loan.historicalBefore <= today ? loan.historicalBefore : today);
  const [monthlyDraft,setMonthlyDraft]=useState<string|null>(null);
  const [remainingDraft,setRemainingDraft]=useState<string|null>(null);
  const dateValid = loanDate(first) !== null && (!history || (loanDate(before) !== null && before <= today));
  const dated = dateValid ? rescheduleMonthlyLoan(loan, first, today, history ? before : undefined) : loan;
  const unpaid=dated.schedule.filter(row=>!row.paidAt);
  const nextAmount=nextLoanInstallment(dated)?.amount;
  const remaining=unpaid.reduce((sum,row)=>sum+Math.round(row.amount*100),0)/100;
  const monthlyText=monthlyDraft??(nextAmount===undefined?"":String(nextAmount).replace(".",","));
  const remainingText=remainingDraft??String(remaining).replace(".",",");
  const monthly=parseLoanAmount(monthlyText), total=parseLoanAmount(remainingText);
  const amountChanged=(monthlyDraft!==null&&(monthly===null||monthly!==nextAmount))||(remainingDraft!==null&&(total===null||total!==remaining));
  const recalculated=amountChanged && monthly!==null && total!==null && dated!==loan ? recalculateRemainingLoan(dated,monthly,total,Array.from({length:MAX_GENERATED_INSTALLMENTS},(_,i)=>`preview-${i}`)):null;
  const valid=dateValid&&dated!==loan&&(!amountChanged||recalculated!==null);
  const preview=recalculated??dated;
  const past = preview.schedule.filter(row => row.historicalPaid).length;
  const actual = loan.schedule.filter(row => row.paidAt && !row.historicalPaid).length;
  const next = nextLoanInstallment(preview);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || !confirmed || preview === loan) return;
    rescheduleLoan(loan.id, first, history ? before : undefined, amountChanged&&monthly!==null&&total!==null?{monthly,remaining:total}:undefined); onClose();
  };
  return <FullscreenForm label="Редактировать кредит" onHome={onClose} back>
    <header className="flex shrink-0 items-center gap-3 px-5 pt-safe pb-3"><span className="w-10"/><h1 className="flex-1 text-center font-display text-[13px] font-semibold tracking-[0.18em] uppercase">Редактировать кредит</h1><span className="w-10"/></header>
    <form className="space-y-4 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-2" onSubmit={submit}>
      <p className="text-[13px] leading-relaxed text-muted">{loan.title} · Измените дату первого платежа. Даты пересчитываются по месяцам. При изменении суммы пересчитаются только неоплаченные взносы.</p>
      <LoanDateField label="Дата первого платежа" value={first} onChange={value=>{setFirst(value);setConfirmed(false);}} />
      <label className="flex items-start gap-3 text-sm font-bold"><input type="checkbox" checked={history} onChange={event=>{setHistory(event.target.checked);setConfirmed(false);}} className="mt-0.5 h-5 w-5 shrink-0 accent-accent"/>Прошлые взносы уже оплачены</label>
      {history && <div className="space-y-1"><LoanDateField label="Оплачено до даты (не включительно)" max={today} value={before} onChange={value=>{setBefore(value);setConfirmed(false);}}/><p className="text-xs text-muted">Будет отмечено ранее оплаченных: {past}. Выбранная дата и последующие не отмечаются автоматически.</p></div>}
      {unpaid.length>0&&<div className="space-y-3 rounded-[22px] border border-line bg-surface p-3.5">
        <label className="block space-y-1.5"><span className="text-sm font-bold">Ежемесячный платёж, ₽</span><input aria-label="Ежемесячный платёж" inputMode="decimal" value={monthlyText} onChange={event=>{setMonthlyDraft(event.target.value);setConfirmed(false);}} className={loanField}/></label>
        <label className="block space-y-1.5"><span className="text-sm font-bold">Оставшаяся сумма по графику, ₽</span><input aria-label="Оставшаяся сумма" inputMode="decimal" value={remainingText} onChange={event=>{setRemainingDraft(event.target.value);setConfirmed(false);}} className={loanField}/></label>
        <p className="text-xs leading-relaxed text-muted">При изменении платежа или остатка количество оставшихся взносов рассчитается автоматически. Уже оплаченные суммы не изменятся.</p>
        {amountChanged&&<button type="button" className={`w-full ${loanSecondary}`} onClick={()=>{setMonthlyDraft(null);setRemainingDraft(null);setConfirmed(false);}}>Отменить изменение сумм</button>}
      </div>}
      {!valid&&dateValid&&amountChanged&&<p role="alert" className="text-xs font-semibold text-expense">Проверьте суммы и график. Нельзя пересчитать график, если после неоплаченного взноса уже есть проведённая оплата.</p>}
      {valid && preview !== loan && <div className="space-y-2 rounded-2xl bg-accent-soft p-3 text-sm"><p>Взносов осталось: <b>{preview.schedule.filter(row=>!row.paidAt).length}</b></p><p>Первый: <b>{dueLabel(preview.schedule[0].dueDate)}</b></p><p>Последний: <b>{dueLabel(preview.schedule.at(-1)!.dueDate)}</b></p><p>Следующий: <b>{next ? `${dueLabel(next.dueDate)} · ${formatMoney(next.amount)}` : "Все взносы отмечены"}</b></p></div>}
      <p className="text-xs leading-relaxed text-muted">{actual ? `Фактические оплаты (${actual}) и связанные расходы останутся прежними. ` : ""}История операций и баланс не изменятся.</p>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-surface2/55 p-3 text-sm font-semibold"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-accent"/>Подтверждаю новый график</label>
      <button type="submit" disabled={!valid || !confirmed || preview === loan} className={loanPrimary}><Check size={18}/>Сохранить кредит</button>
    </form>
  </FullscreenForm>;
}

export function LoansScreen() {
  const { loans, closeLoan } = useAppStore();
  const [action, setAction] = useState<Action | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const open = loans.filter((loan) => !loan.closedAt)
    .map((loan) => ({ loan, dueDate: nextLoanInstallment(loan)?.dueDate ?? "9999-12-31" }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const closed = loans.filter((loan) => loan.closedAt)
    .sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? ""));
  const activeLoan = action && "loanId" in action ? loans.find((loan) => loan.id === action.loanId) : undefined;
  const installment = action && "installmentId" in action ? activeLoan?.schedule.find((item) => item.id === action.installmentId) : undefined;
  const dismiss = () => setAction(null);
  const nearest = open.length ? nextLoanInstallment(open[0].loan) : undefined;

  return (
    <section aria-label="Кредиты" className="space-y-4">
      <SilkPanel label="Сводка кредитов" contentClassName="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3 p-4">
        <div className="min-w-0"><p className="text-xs font-medium text-muted">Ближайший взнос</p>
          <p className="mt-2 font-display text-[20px] font-bold [overflow-wrap:anywhere]">{nearest ? formatMoney(nearest.amount) : "Нет взносов"}</p>
          {nearest && <p className="mt-2 text-xs text-muted">{dueLabel(nearest.dueDate)}</p>}
        </div>
        <div className="border-l border-line pl-3"><p className="text-xs font-medium text-muted">Активные кредиты</p><p className="mt-2 font-display text-[20px] font-bold">{open.length}</p></div>
      </SilkPanel>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setAction({ kind: "new", pdf: false })} className={loanPrimary}>
          <Plus size={17} aria-hidden="true" /> Новый кредит
        </button>
        <button type="button" onClick={() => setAction({ kind: "new", pdf: true })} className={loanSecondary}>
          <FileUp size={16} aria-hidden="true" /> Импорт PDF
        </button>
      </div>

      {open.length ? (
        <div className="space-y-2.5">
          {open.map(({ loan }) => <LoanCard key={loan.id} loan={loan} onAction={setAction} />)}
        </div>
      ) : (
        <div className="rounded-[26px] border border-dashed border-line bg-surface/50 px-5 py-9 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[20px] bg-accent-soft text-accent-ink">
            <CreditCard size={24} aria-hidden="true" />
          </span>
          <p className="mt-3 font-display text-sm font-semibold">Активных кредитов нет</p>
          <p className="mx-auto mt-2 max-w-[260px] text-sm leading-relaxed text-muted">
            Добавьте график вручную или загрузите PDF. Ближайший взнос появится в «Будущих тратах» за 10 дней.
          </p>
        </div>
      )}

      {closed.length > 0 && (
        <div className="space-y-2.5">
          <button type="button" aria-expanded={showClosed} onClick={() => setShowClosed(!showClosed)} className={`w-full justify-between px-4 ${loanSecondary}`}>
            <span className="flex items-center gap-2"><Archive size={17} aria-hidden="true" /> Закрытые кредиты · {closed.length}</span>
            <ChevronDown size={17} className={`transition-transform ${showClosed ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {showClosed && closed.map((loan) => <LoanCard key={loan.id} loan={loan} onAction={setAction} />)}
        </div>
      )}

      {action?.kind === "new" && <LoanEditor mode="new" startWithPdf={action.pdf} onClose={dismiss} />}
      {action?.kind === "reschedule" && activeLoan && <LoanRescheduleSheet loan={activeLoan} onClose={dismiss} />}
      {action?.kind === "replace" && activeLoan && <LoanEditor mode="replace" loan={activeLoan} onClose={dismiss} />}
      {action?.kind === "edit" && activeLoan && installment && (
        <InstallmentSheet key={`${action.kind}:${installment.id}`} onClose={dismiss} loan={activeLoan} installment={installment} />
      )}
      {action?.kind === "close" && activeLoan && (
        <Sheet label="Закрытие кредита" open onClose={dismiss}>
          <div className="space-y-3 pb-1">
            <h2 className="font-display text-[17px] font-semibold">Закрыть «{activeLoan.title}»?</h2>
            <p className="text-sm leading-relaxed text-muted">
              Делайте это после полного погашения в банке. Будущих напоминаний больше не будет, а график и записанные расходы останутся в истории.
            </p>
            <button
              type="button"
              className={loanPrimary}
              onClick={() => { closeLoan(activeLoan.id); dismiss(); }}
            ><Archive size={17} aria-hidden="true" /> Закрыть кредит</button>
            <button type="button" className={`w-full ${loanSecondary}`} onClick={dismiss}>Отмена</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

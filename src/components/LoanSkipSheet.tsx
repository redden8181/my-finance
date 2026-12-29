import { useRef } from "react";
import { CalendarDays, Check } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { deferNextLoanPayment, nextLoanInstallment } from "../store/loans";
import type { Loan, LoanInstallment } from "../types";
import { formatDateFull, formatMoney } from "../utils/format";
import { loanPrimary, loanSecondary } from "./LoanEditor";
import { Sheet } from "./Sheet";

const dateLabel=(date: string)=>formatDateFull(`${date}T12:00:00`);

export function LoanSkipSheet({loan,installment,onClose,compact=false}:{loan: Loan; installment: LoanInstallment; onClose:()=>void;compact?:boolean}) {
  const {skipLoanPayment}=useAppStore();
  const submitted=useRef(false);
  const now=new Date();
  const preview=deferNextLoanPayment(loan,installment.id,installment.dueDate,now);
  const next=nextLoanInstallment(preview);
  const last=[...preview.schedule].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).at(-1);
  const canSubmit=preview!==loan;
  return <Sheet label="Пропуск платежа" compact={compact} open onClose={onClose}>
    <div className="space-y-4 pb-1">
      <h2 className="flex items-center gap-2 font-display text-[17px] font-semibold"><CalendarDays size={20}/>Пропустить платёж?</h2>
      <p className="text-[13px] leading-relaxed text-muted">{loan.title} · {dateLabel(installment.dueDate)} · {formatMoney(installment.amount)}</p>
      <p className="text-sm font-bold">Этот и все оставшиеся взносы сдвинутся на месяц. Срок кредита увеличится на один месяц.</p>
      {canSubmit && next && last && <div className="space-y-2 rounded-2xl bg-surface2 p-3 text-sm"><p>Следующий: <b>{dateLabel(next.dueDate)} · {formatMoney(next.amount)}</b></p><p>Последний: <b>{dateLabel(last.dueDate)}</b></p></div>}
      {!canSubmit && <p className="text-xs font-semibold text-expense">Нельзя сдвинуть этот график без изменения уже оплаченных взносов либо совпадения дат. Проверьте график.</p>}
      <p className="text-xs leading-relaxed text-muted">Остаток к погашению не уменьшается, расход не записывается. Убедитесь, что перенос согласован с банком. Дополнительные проценты приложение не рассчитывает.</p>
      <button type="button" disabled={!canSubmit} onClick={()=>{if(submitted.current||!canSubmit)return;submitted.current=true;skipLoanPayment(loan.id,installment.id,installment.dueDate);onClose();}} className={loanPrimary}><Check size={18}/>Подтвердить пропуск</button>
      <button type="button" onClick={onClose} className={`w-full ${loanSecondary}`}>Отмена</button>
    </div>
  </Sheet>;
}

import { SilkPanel } from "./SilkPanel";
import { Plus } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { formatMoney } from "../utils/format";
import { totalFutureExpenses } from "../store/futureExpenses";
import { FutureExpenseCard } from "./FutureExpenseCard";

export function PlansScreen({ onAddPlanned, onEditPlanned }: {
  onAddPlanned: () => void;
  onEditPlanned: (id: string, cycle: string) => void;
}) {
  const { futureExpenses, monthFutureExpenses } = useAppStore();
  const items = futureExpenses.filter(item => item.goalSaved === undefined);
  const monthItems = monthFutureExpenses.filter(item => item.goalSaved === undefined);
  return <div className="space-y-4">
    <div className="wallet-silk-section-title flex items-center justify-between gap-2">
      <h1 className="font-display text-[25px] font-bold tracking-tight">Планы</h1>
      <button type="button" onClick={onAddPlanned} aria-label="Добавить будущую трату" className="press flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-accent-ink">
        <Plus size={14} strokeWidth={3} /> Добавить
      </button>
    </div>
    <SilkPanel label="Сумма запланированных платежей" contentClassName="grid grid-cols-2 divide-x divide-line p-4">
      <div className="pr-3"><p className="text-xs font-medium text-muted">В этом месяце</p><p className="mt-2 break-words font-display text-[18px] font-bold leading-tight tabular-nums">{formatMoney(totalFutureExpenses(monthItems))}</p></div>
      <div className="pl-3"><p className="text-xs font-medium text-muted">Всего по планам</p><p className="mt-2 break-words font-display text-[18px] font-bold leading-tight tabular-nums text-accent-ink">{formatMoney(totalFutureExpenses(items))}</p></div>
    </SilkPanel>
    <section className="space-y-2.5" aria-label="Запланированные платежи">
      {items.length ? items.map((item,index)=><FutureExpenseCard key={`${item.source}:${item.loanId??""}:${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned}/>) :
        <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-sm text-muted">Пока нет запланированных платежей. Добавь любую будущую трату.</p>}
    </section>
  </div>;
}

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
    <div className="flex items-center justify-between gap-2">
      <h1 className="font-display text-[25px] font-bold tracking-tight">Планы</h1>
      <button type="button" onClick={onAddPlanned} aria-label="Добавить будущую трату" className="press flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-accent-ink">
        <Plus size={14} strokeWidth={3} /> Добавить
      </button>
    </div>
    <div className="grid grid-cols-2 divide-x divide-line rounded-[22px] border border-line bg-surface p-3.5">
      <div className="pr-3"><p className="text-xs font-medium text-muted">В этом месяце</p><p className="mt-1 break-words font-display text-sm font-bold">{formatMoney(totalFutureExpenses(monthItems))}</p></div>
      <div className="pl-3"><p className="text-xs font-medium text-muted">Всего по планам</p><p className="mt-1 break-words font-display text-sm font-bold text-accent-ink">{formatMoney(totalFutureExpenses(items))}</p></div>
    </div>
    <section className="space-y-2.5" aria-label="Запланированные платежи">
      {items.length ? items.map((item,index)=><FutureExpenseCard key={`${item.source}:${item.loanId??""}:${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned}/>) :
        <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-sm text-muted">Пока нет запланированных платежей. Добавь любую будущую трату.</p>}
    </section>
  </div>;
}

import { SilkPanel } from "./SilkPanel";
import { PiggyBank, Plus } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { formatMoney } from "../utils/format";
import { totalFutureExpenses } from "../store/futureExpenses";
import { FutureExpenseCard } from "./FutureExpenseCard";

export function SavingsScreen({ onAddGoal, onEditPlanned }: { onAddGoal:()=>void; onEditPlanned:(id:string,cycle:string)=>void }) {
  const { futureExpenses }=useAppStore();
  const goals=futureExpenses.filter(item=>item.goalSaved!==undefined);
  const target=totalFutureExpenses(goals);
  const saved=goals.reduce((sum,g)=>sum+Math.round((g.goalSaved??0)*100),0)/100;
  const progress=target>0?Math.min(1,saved/target):0;
  return <div className="space-y-4">
    <div className="wallet-silk-section-title flex items-center justify-between gap-2">
      <h1 className="font-display text-[22px] font-bold tracking-tight">Накопления</h1>
      <button type="button" onClick={onAddGoal} aria-label="Добавить цель" className="press flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-bold text-accent-ink"><Plus size={14} strokeWidth={3}/> Цель</button>
    </div>
    <SilkPanel label="Общий прогресс накоплений" contentClassName="p-5">
      <PiggyBank aria-hidden className="pointer-events-none absolute -right-2 -top-2 h-28 w-28 text-white/15" strokeWidth={1.5}/>
      <div className="relative">
        <p className="text-xs font-bold text-muted">Всего отложено</p>
        <p className="mt-1 font-display text-[26px] font-bold text-ink [overflow-wrap:anywhere]">{formatMoney(saved)}</p>
        <div className="mt-3 flex justify-between gap-2 text-xs font-semibold text-muted"><span>Целей: {goals.length}</span><span>{formatMoney(target)} всего</span></div>
        <div className="mt-2.5 h-2 rounded-full bg-white/20"><div className="h-full rounded-full bg-white/90" style={{width:`${progress*100}%`}}/></div>
      </div>
    </SilkPanel>
    <section aria-label="Цели накоплений" className="space-y-2.5">
      {goals.length ? goals.map((item,index)=><FutureExpenseCard key={`${item.id}:${item.cycle}`} item={item} index={index} onEditPlanned={onEditPlanned}/>) :
        <p className="rounded-[22px] border border-dashed border-line bg-surface/40 p-4 text-sm text-muted">Создай цель, например «Отпуск», и пополняй её при добавлении операции.</p>}
    </section>
  </div>;
}

import type { PlannedExpense, StoredData, Transaction } from "../types";

export const SAVINGS_CATEGORY_ID = "cat-savings-transfer";
type Data = Pick<StoredData, "transactions" | "plannedExpenses">;
export const isSavingsTransfer = (t: Transaction) => Boolean(t.savingsGoalId && (t.savingsKind === "deposit" || t.savingsKind === "return"));
const cents = (n: number) => Math.round(n * 100);
export const isSavingsGoal = (p: PlannedExpense) => p.repeat !== "monthly" && typeof p.goalSaved === "number" && Number.isFinite(p.goalSaved);
export const savingsTransactions = (transactions: readonly Transaction[], goalId: string) => transactions.filter(t => isSavingsTransfer(t) && t.savingsGoalId === goalId);
export function reservedForGoal(transactions: readonly Transaction[], goalId: string) {
  return Math.max(0, savingsTransactions(transactions,goalId).reduce((sum,t)=>sum+(t.savingsKind==="deposit"?cents(t.amount):-cents(t.amount)),0))/100;
}
export function savedForGoal(goal: PlannedExpense, transactions: readonly Transaction[]) {
  return (cents(Math.max(0,goal.goalSaved ?? 0))+cents(reservedForGoal(transactions,goal.id)))/100;
}
export function summarizeTransactions(transactions: Transaction[]) {
  const list=transactions.filter(t=>!isSavingsTransfer(t));
  let income=0,expense=0,savingsNet=0;
  for(const t of transactions) {
    if(isSavingsTransfer(t)) savingsNet += t.savingsKind==="deposit"?cents(t.amount):-cents(t.amount);
    else if(t.type==="income") income+=cents(t.amount);
    else expense+=cents(t.amount);
  }
  return {list,income:income/100,expense:expense/100,net:(income-expense)/100,savingsNet:savingsNet/100};
}
const validAmount=(amount:number)=>Number.isFinite(amount)&&cents(amount)>0&&amount<1e10;
function transfer(goal:PlannedExpense,kind:"deposit"|"return",amount:number,date:Date,id:string,note=""):Transaction {
  const iso=date.toISOString();
  return { id,type:kind==="deposit"?"expense":"income",amount:cents(amount)/100,categoryId:SAVINGS_CATEGORY_ID,
    comment:note, flag:"planned",date:iso,createdAt:iso,savingsGoalId:goal.id,savingsKind:kind,savingsGoalTitle:goal.title };
}
export function recordSavingsDeposit<T extends Data>(data:T,goalId:string,amount:number,date:Date,id:string,note=""):T {
  const goal=data.plannedExpenses.find(p=>p.id===goalId&&isSavingsGoal(p));
  if(!goal||!validAmount(amount)||!Number.isFinite(date.getTime())||data.transactions.some(t=>t.id===id)) return data;
  return {...data,transactions:[...data.transactions,transfer(goal,"deposit",amount,date,id,note)]};
}
export function returnSavings<T extends Data>(data:T,goalId:string,date:Date,id:string,note=""):T {
  const goal=data.plannedExpenses.find(p=>p.id===goalId&&isSavingsGoal(p));
  const amount=reservedForGoal(data.transactions,goalId);
  if(!goal||!validAmount(amount)||data.transactions.some(t=>t.id===id)) return data;
  return {...data,transactions:[...data.transactions,transfer(goal,"return",amount,date,id,note)]};
}
export function canCorrectDeposit(data:Data,tx:Transaction,newAmount=0) {
  return tx.savingsKind==="deposit" && !!tx.savingsGoalId && data.plannedExpenses.some(p=>p.id===tx.savingsGoalId&&isSavingsGoal(p))
    && cents(reservedForGoal(data.transactions,tx.savingsGoalId))-cents(tx.amount)+cents(newAmount)>=0;
}
export function correctSavingsDeposit<T extends Data>(data:T,id:string,amount:number,date:Date,note:string):T {
  const tx=data.transactions.find(t=>t.id===id);
  if(!tx||!validAmount(amount)||!Number.isFinite(date.getTime())||!canCorrectDeposit(data,tx,amount))return data;
  return {...data,transactions:data.transactions.map(t=>t.id===id?{...t,amount:cents(amount)/100,date:date.toISOString(),comment:note}:t)};
}
export function deleteSavingsDeposit<T extends Data>(data:T,id:string):T {
  const tx=data.transactions.find(t=>t.id===id);
  if(!tx||!canCorrectDeposit(data,tx))return data;
  return {...data,transactions:data.transactions.filter(t=>t.id!==id)};
}

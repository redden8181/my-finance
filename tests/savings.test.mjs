import test from "node:test";
import assert from "node:assert/strict";
import { recordSavingsDeposit, savedForGoal, reservedForGoal, savingsTransactions, summarizeTransactions, returnSavings, correctSavingsDeposit, deleteSavingsDeposit, isSavingsTransfer } from "../src/store/savings.ts";
import { getFutureExpenses, recordFutureExpense } from "../src/store/futureExpenses.ts";
const now=new Date(2026,11,29,12);
const goal={id:"vacation",title:"Отпуск",amount:20000,goalSaved:3000,dueDate:new Date(2027,5,20,12).toISOString(),categoryId:"cat-fun"};
const income={id:"salary",type:"income",amount:30000,date:now.toISOString(),categoryId:"cat-salary",flag:"mandatory"};
const food={id:"food",type:"expense",amount:1000,date:now.toISOString(),categoryId:"cat-food",flag:"mandatory"};
const data={plannedExpenses:[goal],transactions:[income,food]};
const available=d=>d.transactions.reduce((sum,t)=>sum+(t.type==="income"?1:-1)*t.amount,0);

test("deposit reduces available balance, increases progress, stays out of spending and remains in history",()=>{
 const d=recordSavingsDeposit(data,goal.id,2000,now,"dep");
 assert.equal(available(d),27000);
 assert.equal(savedForGoal(goal,d.transactions),5000);
 assert.equal(getFutureExpenses(d,now,true)[0].goalSaved,5000);
 assert.equal(savingsTransactions(d.transactions,goal.id).length,1);
 assert.equal(d.transactions.at(-1).savingsGoalTitle,"Отпуск");
 const s=summarizeTransactions(d.transactions);
 assert.equal(s.expense,1000);assert.equal(s.income,30000);assert.equal(s.savingsNet,2000);assert.equal(s.list.length,2);
 assert.equal(available(data),29000);assert.equal(goal.goalSaved,3000);
 assert.equal(recordSavingsDeposit(d,goal.id,2000,now,"dep"),d);
});
test("editing, deletion and reload recalculate the same linked contribution",()=>{
 let d=recordSavingsDeposit(data,goal.id,2000,now,"dep");
 d=JSON.parse(JSON.stringify(d));
 d=correctSavingsDeposit(d,"dep",2500,now,"исправлено");
 assert.equal(savedForGoal(goal,d.transactions),5500);assert.equal(available(d),26500);
 d=deleteSavingsDeposit(d,"dep");
 assert.equal(savedForGoal(goal,d.transactions),3000);assert.equal(available(d),29000);
 assert.equal(d.transactions.length,2);
});
test("returning saved cash is not income, keeps history and preserves external baseline",()=>{
 const d=recordSavingsDeposit(data,goal.id,2000,now,"dep");
 const r=returnSavings(d,goal.id,now,"return");
 assert.equal(reservedForGoal(r.transactions,goal.id),0);assert.equal(savedForGoal(goal,r.transactions),3000);
 assert.equal(available(r),29000);assert.equal(summarizeTransactions(r.transactions).income,30000);
 assert.equal(savingsTransactions(r.transactions,goal.id).length,2);
 assert.equal(returnSavings(r,goal.id,now,"again"),r);
 assert.equal(deleteSavingsDeposit(r,"dep"),r);
});
test("purchasing the vacation accounts for the complete expense exactly once",()=>{
 const d=recordSavingsDeposit(data,goal.id,2000,now,"dep");
 const [target]=getFutureExpenses(d,now,true);
 const completed=recordFutureExpense(d,target,now,"holiday",12000);
 assert.equal(available(completed),17000);
 assert.equal(summarizeTransactions(completed.transactions).expense,13000);
 assert.equal(summarizeTransactions(completed.transactions).income,30000);
 assert.equal(completed.plannedExpenses.length,0);
 assert.equal(completed.transactions.filter(t=>isSavingsTransfer(t)).length,2);
 assert.equal(recordFutureExpense(completed,target,now,"duplicate",12000),completed);
 assert.equal(deleteSavingsDeposit(completed,"dep"),completed);
});
test("invalid/non-goal deposits and attempts to return more are no-ops; older data untouched",()=>{
 assert.equal(recordSavingsDeposit(data,"missing",2000,now,"dep"),data);
 assert.equal(recordSavingsDeposit(data,goal.id,-1,now,"dep"),data);
 assert.equal(returnSavings(data,goal.id,now,"return"),data);
 assert.deepEqual(summarizeTransactions(data.transactions),{list:data.transactions,income:30000,expense:1000,net:29000,savingsNet:0});
 assert.equal(savedForGoal(goal,data.transactions),3000);
});

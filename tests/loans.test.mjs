import { test } from "node:test";
import assert from "node:assert/strict";
import { getFutureExpenses, recordFutureExpense } from "../src/store/futureExpenses.ts";
import { deferNextLoanPayment, markHistoricalLoanInstallments, normalizeLoanSchedule, parseLoanAmount, preserveLoanSchedule, rescheduleMonthlyLoan, reconcileLoanPayments, recalculateRemainingLoan, recordLoanPayment, updateLoanRow, updateTransactionWithLoanPayment } from "../src/store/loans.ts";

const loan = { id: "loan", title: "Автокредит", categoryId: "home", schedule: [
  { id: "dec", dueDate: "2026-12-10", amount: 15000 },
  { id: "jan", dueDate: "2027-01-10", amount: 15000 },
] };
const data = { loans: [loan], transactions: [], plannedExpenses: [] };
const at = (date) => new Date(date + "T12:00:00");

test("actual amount changes balance once, not the bank schedule", () => {
  const now = at("2026-12-07");
  const [card] = getFutureExpenses(data, now);
  const updated = recordFutureExpense(data, card, now, "payment", 20000);
  assert.equal(updated.transactions[0].amount, 20000);
  assert.equal(updated.loans[0].schedule[0].paidAmount, 20000);
  assert.equal(updated.loans[0].schedule[0].amount, 15000);
  assert.equal(updated.loans[0].schedule[1].amount, 15000);
  const reloaded = JSON.parse(JSON.stringify(updated));
  assert.equal(recordLoanPayment(reloaded, "loan", "dec", 22000, now, "again"), reloaded);
  assert.deepEqual(getFutureExpenses(reloaded, at("2026-12-30")), []);
  assert.equal(getFutureExpenses(reloaded, at("2026-12-31"))[0].id, "jan");
});

test("closing and linking turns off reminders without removing the old payment", () => {
  const now = at("2026-12-07");
  const old = { id: "legacy", date: at("2026-11-10").toISOString(), type: "expense", amount: 15000,
    categoryId: "home", comment: "Автокредит", flag: "regular", recurrencePeriod: "monthly", dueDay: 10 };
  const migrated = { ...loan, linkedSource: { source: "transaction", id: old.id } };
  const linked = { ...data, loans: [migrated], transactions: [old] };
  assert.deepEqual(getFutureExpenses(linked, now).map((x) => x.source), ["loan"]);
  const closed = { ...linked, loans: [{ ...migrated, closedAt: now.toISOString() }] };
  assert.deepEqual(getFutureExpenses(closed, now), []);
  assert.equal(recordLoanPayment(closed, "loan", "dec", 20000, now, "expense"), closed);
  assert.deepEqual(closed.transactions, [old]);
});

test("updated PDF replaces future only; payment history and overdue/today stay", () => {
  const partial = { ...loan, schedule: [
    { ...loan.schedule[0], paidAt: "2026-12-10T12:00:00Z", paidAmount: 20000 },
    { id: "overdue", dueDate: "2026-12-20", amount: 100 },
    { id: "today", dueDate: "2026-12-25", amount: 200 },
    loan.schedule[1],
  ] };
  const revised = preserveLoanSchedule(partial, [
    { dueDate: "2026-12-10", amount: 1 },
    { dueDate: "2026-12-25", amount: 2 },
    { dueDate: "2027-01-21", amount: 9700 },
  ], "2026-12-25", ["row1"]);
  assert.deepEqual(revised.schedule.map(x => [x.id,x.amount,x.paidAmount]), [
    ["dec",15000,20000], ["overdue",100,undefined], ["today",200,undefined], ["row1",9700,undefined],
  ]);
  assert.equal(updateLoanRow(revised, "dec", { dueDate: "2026-12-11", amount: 1 }), revised);
});

test("invalid dates, duplicate dates and malformed amounts are rejected", () => {
  assert.equal(normalizeLoanSchedule([{ dueDate: "2026-02-29", amount: 100 }]), null);
  assert.equal(normalizeLoanSchedule([loan.schedule[0], loan.schedule[0]]), null);
  assert.equal(parseLoanAmount("20 001,56"), 20001.56);
  assert.equal(parseLoanAmount("-50"), null);
  assert.equal(parseLoanAmount("1,234"), null);
});

test("all plans include only the next unpaid loan row and omit linked or closed sources", () => {
  const now = at("2026-11-01");
  const old = { id: "legacy", date: at("2026-10-10").toISOString(), type: "expense", amount: 15000,
    categoryId: "home", comment: "Автокредит", flag: "regular", recurrencePeriod: "monthly", dueDay: 10 };
  const migrated = { ...loan, linkedSource: { source: "transaction", id: old.id } };
  const linked = { ...data, loans: [migrated], transactions: [old] };
  const cards = getFutureExpenses(linked, now, true);
  assert.deepEqual(cards.map(x => x.id), ["dec"]);
  assert.equal(recordFutureExpense(linked, cards[0], now, "early-payment"), linked);
  const paid = recordFutureExpense(linked, cards[0], at("2026-12-01"), "paid");
  assert.equal(getFutureExpenses(paid, at("2026-12-01"), true)[0].id, "jan");
  assert.equal(recordFutureExpense(paid, cards[0], at("2026-12-01"), "duplicate"), paid);
  const closed = { ...paid, loans: [{ ...paid.loans[0], closedAt: now.toISOString() }] };
  assert.deepEqual(getFutureExpenses(closed, now, true), []);
});


test("editing a payment recorded from a reminder updates actual amount without changing its schedule or duplicating expense", () => {
  const now = at("2026-12-07");
  const [card] = getFutureExpenses(data, now);
  const paid = recordFutureExpense(data, card, now, "payment", 11380);
  const edited = updateTransactionWithLoanPayment(paid, "payment", { amount: 12000 });
  assert.equal(edited.transactions.length, 1);
  assert.equal(edited.transactions[0].amount, 12000);
  assert.equal(edited.loans[0].schedule[0].paidAmount, 12000);
  assert.equal(edited.loans[0].schedule[0].paidAt, now.toISOString());
  assert.equal(edited.loans[0].schedule[0].amount, 15000);
  assert.deepEqual(edited.loans[0].schedule[1], loan.schedule[1]);
  assert.equal(recordLoanPayment(edited, "loan", "dec", 12000, now, "duplicate"), edited);
  assert.equal(getFutureExpenses(edited, now, true)[0].id, "jan");
});

test("loading old data repairs a stale actual payment by IDs and preserves all other records", () => {
  const now = at("2026-12-07");
  const paid = recordLoanPayment(data, "loan", "dec", 11380, now, "payment");
  const stale = JSON.parse(JSON.stringify({ ...paid, transactions: [{ ...paid.transactions[0], amount: 12000 }, { ...paid.transactions[0], id: "other", loanId: undefined, loanInstallmentId: undefined, amount: 999 }], loans: [{ ...paid.loans[0], closedAt: now.toISOString() }], plannedExpenses: [{ id: "unchanged" }] }));
  const repaired = reconcileLoanPayments(stale);
  assert.equal(repaired.loans[0].schedule[0].paidAmount, 12000);
  assert.equal(repaired.loans[0].closedAt, now.toISOString());
  assert.equal(repaired.transactions, stale.transactions);
  assert.equal(repaired.plannedExpenses, stale.plannedExpenses);
  assert.equal(stale.loans[0].schedule[0].paidAmount, 11380);
  assert.equal(reconcileLoanPayments(repaired), repaired);
  const unlinked = { ...stale, transactions: stale.transactions.slice(1) };
  assert.equal(reconcileLoanPayments(unlinked), unlinked);
  const duplicate = { ...stale, transactions: [...stale.transactions, { ...stale.transactions[0], id: "duplicate", amount: 1 }] };
  assert.equal(reconcileLoanPayments(duplicate), duplicate);
});

test("date correction follows linked expense; unrelated transactions cannot change credit", () => {
  const now = at("2026-12-07");
  const paid = recordLoanPayment(data, "loan", "dec", 11380, now, "payment");
  const correctedDate = at("2026-12-08").toISOString();
  const edited = updateTransactionWithLoanPayment(paid, "payment", { date: correctedDate });
  assert.equal(edited.loans[0].schedule[0].paidAt, correctedDate);
  assert.equal(edited.loans[0].schedule[0].dueDate, "2026-12-10");
  const unrelated = { ...edited, transactions: [...edited.transactions, { ...edited.transactions[0], id: "other", loanId: undefined, loanInstallmentId: undefined }] };
  const changed = updateTransactionWithLoanPayment(unrelated, "other", { amount: 500 });
  assert.equal(changed.loans, unrelated.loans);
});

test("generator uses the original 31st through February, with exact partial final payment", async () => {
  const {generateMonthlyLoanSchedule}=await import("../src/store/loans.ts");
  const rows=generateMonthlyLoanSchedule("2027-01-31",30000,100000);
  assert.deepEqual(rows,[{dueDate:"2027-01-31",amount:30000},{dueDate:"2027-02-28",amount:30000},{dueDate:"2027-03-31",amount:30000},{dueDate:"2027-04-30",amount:10000}]);
});
test("generator handles leap days, year boundaries, tiny remainders and a single payment", async()=>{
  const {generateMonthlyLoanSchedule}=await import("../src/store/loans.ts");
  assert.deepEqual(generateMonthlyLoanSchedule("2028-01-31",10.01,30.04),[{dueDate:"2028-01-31",amount:10.01},{dueDate:"2028-02-29",amount:10.01},{dueDate:"2028-03-31",amount:10.01},{dueDate:"2028-04-30",amount:.01}]);
  assert.deepEqual(generateMonthlyLoanSchedule("2026-12-29",100,200),[{dueDate:"2026-12-29",amount:100},{dueDate:"2027-01-29",amount:100}]);
  assert.deepEqual(generateMonthlyLoanSchedule("2027-02-28",100,50),[{dueDate:"2027-02-28",amount:50}]);
});
test("generator rejects invalid dates, zero amounts and unreasonably large schedules", async()=>{
  const {generateMonthlyLoanSchedule}=await import("../src/store/loans.ts");
  assert.equal(generateMonthlyLoanSchedule("2027-02-31",10,50),null);
  assert.equal(generateMonthlyLoanSchedule("2027-01-31",0,50),null);
  assert.equal(generateMonthlyLoanSchedule("2027-01-31",10,-50),null);
  assert.equal(generateMonthlyLoanSchedule("2027-01-31",1,601),null);
});


test("historical imports mark only installments before an explicit cutoff and never create expenses", () => {
  const schedule=[{id:"old",dueDate:"2025-01-29",amount:70000},{id:"current",dueDate:"2026-12-29",amount:70000},{id:"next",dueDate:"2027-01-29",amount:70000}];
  const marked=markHistoricalLoanInstallments(schedule,"2026-12-29","2026-12-29");
  assert.equal(marked[0].historicalPaid,true);
  assert.equal(marked[0].paidAmount,undefined);
  assert.equal(marked[1],schedule[1]);
  assert.equal(marked[2],schedule[2]);
  assert.equal(markHistoricalLoanInstallments(marked,"2026-12-29","2026-12-29"),marked);
  assert.equal(markHistoricalLoanInstallments(schedule,"2027-02-01","2026-12-29"),schedule);
  const d={...data,loans:[{...loan,schedule:marked}]};
  assert.equal(getFutureExpenses(d,at("2026-12-29"),true)[0].id,"current");
  assert.deepEqual(d.transactions,[]);
  assert.equal(recordLoanPayment(d,loan.id,"old",70000,at("2026-12-29"),"duplicate"),d);
});
test("changing first date updates each monthly due date without changing amounts, IDs, payments or history", () => {
  const schedule=[{id:"a",dueDate:"2025-01-29",amount:70000,paidAt:"2025-01-30T12:00:00Z",paidAmount:71000},{id:"b",dueDate:"2025-02-28",amount:70000},{id:"c",dueDate:"2025-03-29",amount:50000}];
  const moved=rescheduleMonthlyLoan({...loan,schedule},"2025-01-01","2025-03-01","2025-03-01");
  assert.deepEqual(moved.schedule.map(x=>[x.id,x.dueDate,x.amount]),[["a","2025-01-01",70000],["b","2025-02-01",70000],["c","2025-03-01",50000]]);
  assert.equal(moved.schedule[0].paidAt,schedule[0].paidAt);assert.equal(moved.schedule[0].paidAmount,71000);
  assert.equal(moved.schedule[1].historicalPaid,true);assert.equal(moved.schedule[2].paidAt,undefined);
  const corrected=rescheduleMonthlyLoan(moved,"2025-02-01","2025-03-01","2025-03-01");
  assert.equal(corrected.schedule[1].historicalPaid,undefined);assert.equal(corrected.schedule[1].paidAt,undefined);
  assert.equal(corrected.schedule[0].paidAmount,71000);
  const closed={...loan,closedAt:"2025-04-01",schedule};assert.equal(rescheduleMonthlyLoan(closed,"2025-01-01","2025-03-01"),closed);
});
test("historical-only correction leaves irregular dates and already recorded amounts intact",()=>{
  const irregular={...loan,schedule:[{id:"p",dueDate:"2025-01-15",amount:100},{id:"q",dueDate:"2025-03-03",amount:200}]};
  const marked=rescheduleMonthlyLoan(irregular,"2025-01-15","2025-04-01","2025-04-01");
  assert.deepEqual(marked.schedule.map(x=>[x.id,x.dueDate,x.amount]),irregular.schedule.map(x=>[x.id,x.dueDate,x.amount]));
  assert.ok(marked.schedule.every(x=>x.historicalPaid));
});


test("deferring a monthly credit shifts the next and remaining schedule, preserves sum and paid rows", () => {
  const schedule=[{id:"paid",dueDate:"2026-12-31",amount:70000,paidAt:"2026-12-29T12:00:00Z",paidAmount:70000},{id:"jan",dueDate:"2027-01-31",amount:70000},{id:"feb",dueDate:"2027-02-28",amount:70000},{id:"mar",dueDate:"2027-03-31",amount:50000}];
  const active={...loan,schedule}; const now=at("2026-12-29");
  const shifted=deferNextLoanPayment(active,"jan","2027-01-31",now);
  assert.deepEqual(shifted.schedule.map(x=>[x.id,x.dueDate,x.amount]),[["paid","2026-12-31",70000],["jan","2027-02-28",70000],["feb","2027-03-31",70000],["mar","2027-04-30",50000]]);
  assert.equal(shifted.schedule[0],schedule[0]);
  assert.equal(shifted.deferredPayments.length,1);
  assert.equal(shifted.deferredPayments[0].from,"2027-01-31");
  assert.equal(shifted.deferredPayments[0].to,"2027-02-28");
  assert.equal(deferNextLoanPayment(shifted,"jan","2027-01-31",now),shifted);
  const d={...data,loans:[shifted]};
  assert.deepEqual(d.transactions,[]);
  assert.equal(getFutureExpenses(d,now,true)[0].cycle,"2027-02-28");
  assert.equal(recordFutureExpense(d,{source:"loan",id:"jan",cycle:"2027-01-31",loanId:loan.id},now,"duplicate"),d);
  const corrected=rescheduleMonthlyLoan(shifted,"2026-12-01","2026-12-29");
  assert.deepEqual(corrected.schedule.map(x=>x.dueDate),["2026-12-01","2027-02-01","2027-03-01","2027-04-01"]); // January gap survives date correction
});
test("skip rejects closed loans, non-next, a later paid row and collisions",()=>{
  const now=at("2026-12-29");
  const active={...loan,schedule:[{id:"a",dueDate:"2027-01-30",amount:100},{id:"b",dueDate:"2027-01-31",amount:100}]};
  assert.equal(deferNextLoanPayment(active,"a","2027-01-30",now),active);
  assert.equal(deferNextLoanPayment(active,"b","2027-01-31",now),active);
  const withPaid={...active,schedule:[active.schedule[0],{...active.schedule[1],paidAt:now.toISOString(),paidAmount:100}]};
  assert.equal(deferNextLoanPayment(withPaid,"a","2027-01-30",now),withPaid);
  const closed={...active,closedAt:now.toISOString()};assert.equal(deferNextLoanPayment(closed,"a","2027-01-30",now),closed);
});

test("repeated deferral of final 31st payment returns to 31st after February",()=>{
  const active={...loan,schedule:[{id:"only",dueDate:"2027-01-31",amount:100}]};const now=at("2026-12-29");
  const feb=deferNextLoanPayment(active,"only","2027-01-31",now);
  assert.equal(feb.schedule[0].dueDate,"2027-02-28");
  const march=deferNextLoanPayment(feb,"only","2027-02-28",now);
  assert.equal(march.schedule[0].dueDate,"2027-03-31");assert.equal(march.schedule[0].amount,100);
});


test("editing monthly amount recalculates only unpaid tail and preserves recorded and historical payments",()=>{
  const active={...loan,monthlyAnchorDay:31,schedule:[{id:"paid",dueDate:"2026-11-30",amount:100,paidAt:"2026-11-30T12:00:00Z",paidAmount:110},{id:"history",dueDate:"2026-12-31",amount:100,paidAt:"2026-12-31T12:00:00",historicalPaid:true},{id:"a",dueDate:"2027-02-28",amount:100},{id:"b",dueDate:"2027-03-31",amount:100},{id:"c",dueDate:"2027-04-30",amount:100}]};
  const edited=recalculateRemainingLoan(active,80,300,["fresh"]);
  assert.equal(edited.schedule[0],active.schedule[0]);assert.equal(edited.schedule[1],active.schedule[1]);
  assert.deepEqual(edited.schedule.slice(2),[{id:"a",dueDate:"2027-02-28",amount:80},{id:"b",dueDate:"2027-03-31",amount:80},{id:"c",dueDate:"2027-04-30",amount:80},{id:"fresh",dueDate:"2027-05-31",amount:60}]);
  assert.equal(edited.schedule.filter(row=>!row.paidAt).reduce((sum,row)=>sum+row.amount,0),300);
  const shortened=recalculateRemainingLoan(active,200,300,[]);
  assert.deepEqual(shortened.schedule.slice(2).map(row=>[row.id,row.dueDate,row.amount]),[["a","2027-02-28",200],["b","2027-03-31",100]]);
  assert.equal(recalculateRemainingLoan(active,0,300,[]),null);
  assert.equal(recalculateRemainingLoan(active,80,300,[]),null);
  const laterPaid={...active,schedule:active.schedule.map(row=>row.id==="c"?{...row,paidAt:"2026-12-29T12:00:00Z"}:row)};
  assert.equal(recalculateRemainingLoan(laterPaid,80,300,["extra"]),null);
});

test("reimport restores missing prefix, keeps actual payment identity and future, and is idempotent",()=>{
  const existing={...loan,schedule:[
    {id:"recorded",dueDate:"2026-11-10",amount:15000,paidAt:"2026-11-10T12:00:00Z",paidAmount:15100},
    {id:"overdue",dueDate:"2026-12-10",amount:15000},
    {id:"jan",dueDate:"2027-01-10",amount:15000},
  ]};
  const pdf=[{dueDate:"2026-09-10",amount:15000},{dueDate:"2026-10-10",amount:15000},{dueDate:"2026-11-10",amount:1},{dueDate:"2026-12-10",amount:1},{dueDate:"2027-01-10",amount:15000}];
  const updated=preserveLoanSchedule(existing,pdf,"2026-12-29",["sept","oct","unused"],{beforeDate:"2026-12-29"});
  assert.equal(updated.schedule.length,5);
  assert.equal(updated.schedule.filter(row=>row.paidAt).length,3);
  assert.deepEqual(updated.schedule.slice(2),existing.schedule);
  assert.ok(updated.schedule.slice(0,2).every(row=>row.historicalPaid&&row.paidAmount===undefined));
  assert.deepEqual(preserveLoanSchedule(updated,pdf,"2026-12-29",["x","y","z"],{beforeDate:"2026-12-29"}).schedule,updated.schedule);
});

test("prefix-only import preserves existing future and today remains unpaid",()=>{
  const existing={...loan,schedule:[{id:"jan",dueDate:"2027-01-10",amount:15000}]};
  const updated=preserveLoanSchedule(existing,[{dueDate:"2026-11-10",amount:15000},{dueDate:"2026-12-10",amount:15000}],"2026-12-10",["nov","dec"],{beforeDate:"2026-12-10"});
  assert.deepEqual(updated.schedule.map(row=>[row.id,Boolean(row.paidAt)]),[["nov",true],["dec",false],["jan",false]]);
  assert.equal(preserveLoanSchedule(existing,[{dueDate:"2026-11-10",amount:15000}],"2026-12-10",["nov"],{}).schedule[0].paidAt,undefined);
});

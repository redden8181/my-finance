import { test } from "node:test";
import assert from "node:assert/strict";
import { getFutureExpenses, getMonthFutureExpenses, recordFutureExpense, expenseGroup, savingsProgress, totalFutureExpenses } from "../src/store/futureExpenses.ts";

const day = (month, date, year = 2026) => new Date(year, month - 1, date, 12);
const basePlan = (id, dueDate) => ({
  id, dueDate: dueDate.toISOString(), title: id, amount: 1500, categoryId: "cat-other-out",
});
const plan = (id, dueDate) => ({ ...basePlan(id, dueDate), repeat: "monthly", dueDay: dueDate.getDate() });
const legacy = {
  id: "legacy", date: day(11, 10).toISOString(), type: "expense", flag: "regular",
  recurrencePeriod: "monthly", dueDay: 10, comment: "Кредит", categoryId: "cat-other-out", amount: 9000,
};

test("one list is sorted across both sources; only monthly items wait for the ten-day window", () => {
  const data = {
    transactions: [legacy],
    plannedExpenses: [basePlan("Стрижка", day(12, 12)), plan("Интернет", day(12, 5)), basePlan("Далёкий план", day(12, 30))],
  };
  assert.deepEqual(getFutureExpenses(data, day(11, 29)).map((x) => x.title), ["Интернет", "Стрижка", "Далёкий план"]);
  assert.deepEqual(getFutureExpenses(data, day(11, 30)).map((x) => x.title), ["Интернет", "Кредит", "Стрижка", "Далёкий план"]);
  assert.equal(getFutureExpenses(data, day(12, 11))[1].level, "red");
});

test("old monthly payment is idempotent after repeated taps and a saved-data reload", () => {
  const data = { transactions: [legacy], plannedExpenses: [] };
  const now = day(11, 30);
  const [december] = getFutureExpenses(data, now);
  assert.equal(december.cycle, "2026-12-10");
  const paid = recordFutureExpense(data, december, now, "payment-1");
  const reloaded = JSON.parse(JSON.stringify(paid));
  assert.equal(reloaded.transactions.length, 2);
  assert.equal(recordFutureExpense(reloaded, december, now, "duplicate"), reloaded);
  assert.deepEqual(getFutureExpenses(reloaded, now), []);
  assert.deepEqual(getFutureExpenses(reloaded, day(12, 30)), []);
  assert.equal(getFutureExpenses(reloaded, day(12, 31))[0].cycle, "2027-01-10");
  assert.equal(recordFutureExpense(reloaded, december, day(12, 31), "stale"), reloaded);
});

test("monthly planning does not record an expense up front and preserves the 31st after February", () => {
  const data = { transactions: [], plannedExpenses: [plan("Кредит", day(1, 31))] };
  assert.deepEqual(getFutureExpenses(data, day(1, 20)), []);
  const [january] = getFutureExpenses(data, day(1, 21));
  assert.equal(data.transactions.length, 0);
  const paid = recordFutureExpense(data, january, day(1, 21), "paid-jan");
  assert.equal(paid.transactions[0].amount, 1500);
  assert.equal(paid.transactions[0].flag, "regular");
  assert.deepEqual(getFutureExpenses(paid, day(2, 17)), []);
  const [february] = getFutureExpenses(paid, day(2, 18));
  assert.equal(february.cycle, "2026-02-28");
  const afterFebruary = recordFutureExpense(paid, february, day(2, 18), "paid-feb");
  assert.equal(getFutureExpenses(afterFebruary, day(3, 21))[0].cycle, "2026-03-31");
});

test("a one-off is removed from plans and recorded once", () => {
  const now = day(12, 7);
  const data = { transactions: [], plannedExpenses: [basePlan("Стрижка", day(12, 12))] };
  const [item] = getFutureExpenses(data, now);
  const paid = recordFutureExpense(data, item, now, "one");
  assert.deepEqual(paid.plannedExpenses, []);
  assert.equal(paid.transactions.length, 1);
  assert.equal(paid.transactions[0].flag, "planned");
  assert.equal(recordFutureExpense(paid, item, now, "duplicate"), paid);
});

test("all plans stay visible and monthly future payments cannot be paid before the notice window", () => {
  const now = day(12, 22);
  const data = {
    transactions: [legacy],
    plannedExpenses: [
      plan("Интернет", day(1, 15, 2027)),
      basePlan("Поездка", day(6, 15, 2027)),
      basePlan("Стрижка", day(12, 24)),
    ],
  };
  const all = getFutureExpenses(data, now, true);
  assert.deepEqual(all.map(x => x.title), ["Кредит", "Стрижка", "Интернет", "Поездка"]);
  assert.equal(all.reduce((sum, item) => sum + item.amount, 0), 13500);
  assert.equal(all.filter(item => item.daysUntil <= 10).reduce((sum, item) => sum + item.amount, 0), 10500);
  const internet = all.find(x => x.title === "Интернет");
  assert.equal(internet.level, "none");
  assert.equal(recordFutureExpense(data, internet, now, "premature"), data);
  const paid = recordFutureExpense(data, internet, day(1, 5, 2027), "paid");
  assert.equal(paid.transactions.length, 2);
  assert.equal(recordFutureExpense(paid, internet, day(1, 5, 2027), "duplicate"), paid);
  const next = getFutureExpenses(JSON.parse(JSON.stringify(paid)), day(1, 5, 2027), true).find(x => x.title === "Интернет");
  assert.equal(next.cycle, "2027-02-15");
  assert.equal(next.level, "none");
  assert.equal(recordFutureExpense(paid, next, day(1, 5, 2027), "premature-next"), paid);
});

test("rescheduling the next cycle keeps earlier payments and original day through short months", () => {
  const original = plan("Аренда", day(1,31,2027));
  const data = { transactions: [], plannedExpenses: [original] };
  const [jan] = getFutureExpenses(data, day(1,25,2027), true);
  const paid = recordFutureExpense(data, jan, day(1,25,2027), "paid-jan");
  const rescheduled = { ...paid, plannedExpenses: [
    { ...paid.plannedExpenses[0], dueDate: day(2,28,2027).toISOString(), amount: 2000 },
  ] };
  const [feb] = getFutureExpenses(rescheduled, day(1,25,2027), true);
  assert.equal(feb.cycle, "2027-02-28");
  assert.equal(feb.amount, 2000);
  assert.equal(rescheduled.transactions[0].amount, 1500);
  const febPaid = recordFutureExpense(rescheduled, feb, day(2,23,2027), "paid-feb");
  assert.equal(getFutureExpenses(febPaid, day(2,23,2027), true)[0].cycle, "2027-03-31");
});

test("month summary excludes next month's payments and long-term goals; shows saved progress separately", () => {
  const now = day(12, 22);
  const vacation = {...basePlan("Отпуск", day(6,22,2027)), amount:120000, goalSaved:30000};
  const data = { transactions: [], plannedExpenses: [
    {...plan("Интернет", day(1,15,2027)), amount:2000},
    {...basePlan("Стрижка", day(12,28)), amount:1500},
    vacation,
  ] };
  const full = getFutureExpenses(data, now, true);
  assert.equal(totalFutureExpenses(full), 123500);
  assert.equal(totalFutureExpenses(getMonthFutureExpenses(data, now)), 1500);
  assert.deepEqual(full.map(expenseGroup), ["oneOff", "regular", "goal"]);
  const item = full.find(x => x.title === "Отпуск");
  assert.deepEqual(savingsProgress(item, now), { saved:30000, remaining:90000, months:6, progress:0.25, perMonth:15000 });
  assert.equal(data.transactions.length,0);
  const savedMore = {...data, plannedExpenses: data.plannedExpenses.map(x => x.id === "Отпуск" ? {...x, goalSaved:45000} : x)};
  assert.equal(getFutureExpenses(savedMore,now,true).find(x=>x.title==="Отпуск").goalSaved,45000);
  assert.equal(savedMore.transactions.length,0);
  const paid = recordFutureExpense(savedMore, item, day(6,22,2027), "vacation", 115000);
  assert.equal(paid.transactions[0].amount,115000);
  assert.equal(paid.plannedExpenses.some(x=>x.id==="Отпуск"),false);
  assert.equal(recordFutureExpense(paid,item,day(6,22,2027),"duplicate"),paid);
});

test("month breakdown includes overdue monthly plan's current occurrence and unpaid month loan rows without duplicating linked plan", () => {
  const now = day(12,22);
  const link = plan("Linked", day(11,10));
  const data = { transactions: [], plannedExpenses: [link, plan("Аренда",day(10,15)), basePlan("Разовая",day(12,30))], loans: [
    {id:"loan",title:"Кредит",categoryId:"cat-other-out",linkedSource:{source:"plan",id:link.id},schedule:[
      {id:"nov",dueDate:"2026-11-10",amount:100},
      {id:"dec",dueDate:"2026-12-10",amount:200},
      {id:"dec2",dueDate:"2026-12-25",amount:300},
      {id:"decpaid",dueDate:"2026-12-26",amount:400,paidAt:day(12,21).toISOString()},
      {id:"jan",dueDate:"2027-01-10",amount:500}
    ]}
  ] };
  const month = getMonthFutureExpenses(data,now);
  assert.deepEqual(month.map(x=>x.id),["dec","Аренда","dec2","Разовая"]);
  assert.equal(totalFutureExpenses(month),3500);
  assert.deepEqual(getFutureExpenses(data,now,true).map(x=>x.id),["Аренда","nov","Разовая"]);
});

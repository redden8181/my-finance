import type { Loan, LoanInstallment, LoanScheduleInput, StoredData, Transaction } from "../types";
import { toISODate } from "../utils/format.ts";

export function loanDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const local = new Date(y, m - 1, d, 12);
  return y >= 1900 && toISODate(local) === value ? local : null;
}

function money(amount: number): number | null {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isFinite(rounded) && rounded > 0 && rounded < 1e10 ? rounded : null;
}

export function parseLoanAmount(text: string): number | null {
  const cleaned = text.trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(?:\.\d{0,2})?$/.test(cleaned) ? money(Number(cleaned)) : null;
}

export const MAX_GENERATED_INSTALLMENTS = 600;

/** Equal monthly amounts with a smaller final remainder. The original day is
 * retained through short months. Amounts are calculated in whole kopecks. */
export function generateMonthlyLoanSchedule(firstDate: string, monthlyAmount: number, totalAmount: number): LoanScheduleInput[] | null {
  const first = loanDate(firstDate);
  const monthly = money(monthlyAmount);
  const total = money(totalAmount);
  if (!first || monthly === null || total === null) return null;
  const monthlyCents = Math.round(monthly * 100);
  const totalCents = Math.round(total * 100);
  const count = Math.ceil(totalCents / monthlyCents);
  if (count < 1 || count > MAX_GENERATED_INSTALLMENTS) return null;
  const anchor = first.getDate();
  const result: LoanScheduleInput[] = [];
  let remaining = totalCents;
  for (let i = 0; i < count; i++) {
    const month = new Date(first.getFullYear(), first.getMonth() + i, 1, 12);
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12).getDate();
    const due = toISODate(new Date(month.getFullYear(), month.getMonth(), Math.min(anchor, last), 12));
    if (!loanDate(due)) return null;
    const cents = Math.min(monthlyCents, remaining);
    result.push({ dueDate: due, amount: cents / 100 });
    remaining -= cents;
  }
  return remaining === 0 ? result : null;
}

const sortRows = <T extends LoanScheduleInput>(rows: T[]): T[] =>
  [...rows].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

export function normalizeLoanSchedule(rows: LoanScheduleInput[]): LoanScheduleInput[] | null {
  const dates = new Set<string>();
  const normalized: LoanScheduleInput[] = [];
  if (!rows.length) return null;
  for (const row of rows) {
    const amount = money(row.amount);
    if (!loanDate(row.dueDate) || amount === null || dates.has(row.dueDate)) return null;
    dates.add(row.dueDate);
    normalized.push({ dueDate: row.dueDate, amount });
  }
  return sortRows(normalized);
}

/** Mark installments the user confirms were paid before the selected date.
 * Do not fabricate a transaction or an exact payment amount/date. */
export function markHistoricalLoanInstallments(rows: LoanInstallment[], beforeDate: string, today: string): LoanInstallment[] {
  if (!loanDate(beforeDate) || !loanDate(today) || beforeDate > today) return rows;
  let changed = false;
  const schedule = rows.map(row => {
    if (row.paidAt || !loanDate(row.dueDate) || row.dueDate >= beforeDate) return row;
    changed = true;
    return { ...row, paidAt: `${row.dueDate}T12:00:00`, historicalPaid: true };
  });
  return changed ? schedule : rows;
}

/** Rebuild the monthly due dates by index while keeping every ID, amount and real payment.
 * Only inferred historical statuses are recalculated; recorded transactions remain untouched. */
export function rescheduleMonthlyLoan(loan: Loan, firstDate: string, today: string, historicalBefore?: string): Loan {
  if (loan.closedAt || !loanDate(firstDate) || !loanDate(today) || (historicalBefore && (!loanDate(historicalBefore) || historicalBefore > today))) return loan;
  const previous = sortRows(loan.schedule);
  if (!previous.length || previous.length > MAX_GENERATED_INSTALLMENTS) return loan;
  const origin = loanDate(previous[0].dueDate);
  const start = loanDate(firstDate)!;
  if (!origin) return loan;
  const shiftedDates = previous.map(row => {
    const date=loanDate(row.dueDate);
    if (!date) return null;
    const offset=(date.getFullYear()-origin.getFullYear())*12+date.getMonth()-origin.getMonth();
    return moveLoanDate(start,offset,start.getDate());
  });
  const dates = firstDate === previous[0].dueDate ? previous.map(row=>row.dueDate) : shiftedDates;
  if (dates.some(date=>!date) || new Set(dates).size !== dates.length) return loan;
  const moved = previous.map((row, i) => {
    const next = { ...row, dueDate: dates[i]! };
    if (row.historicalPaid) {
      delete next.paidAt;
      delete next.paidAmount;
      delete next.historicalPaid;
    }
    return next;
  });
  const schedule = historicalBefore ? markHistoricalLoanInstallments(moved, historicalBefore, today) : moved;
  return { ...loan, schedule, historicalBefore, monthlyAnchorDay: firstDate === previous[0].dueDate ? loan.monthlyAnchorDay : start.getDate() };
}

function moveLoanDate(date: Date, months: number, anchor = date.getDate()): string | null {
  const month = new Date(date.getFullYear(), date.getMonth() + months, 1, 12);
  const last = new Date(month.getFullYear(), month.getMonth()+1, 0, 12).getDate();
  const result = toISODate(new Date(month.getFullYear(), month.getMonth(), Math.min(anchor,last), 12));
  return loanDate(result) ? result : null;
}

/** An agreed payment deferral, not payment or forgiveness. Move the next and all
 * following unpaid installments one calendar month, retaining their IDs and amounts.
 * Reject stale confirmation, collisions, or any later actually paid installment. */
export function deferNextLoanPayment(loan: Loan, rowId: string, expectedDueDate: string, now: Date): Loan {
  const sorted = sortRows(loan.schedule);
  const next = nextLoanInstallment(loan);
  if (!next || next.id!==rowId || next.dueDate!==expectedDueDate || !Number.isFinite(now.getTime())) return loan;
  const index=sorted.findIndex(row=>row.id===rowId);
  const tail=sorted.slice(index);
  if (tail.some(row=>row.paidAt)) return loan;
  const parsed=sorted.map(row=>loanDate(row.dueDate));
  if (parsed.some(date=>!date)) return loan;
  const inferredAnchor=parsed.reduce((max,date)=>Math.max(max,date!.getDate()),1);
  const anchor=Number.isInteger(loan.monthlyAnchorDay)&&loan.monthlyAnchorDay!>=1&&loan.monthlyAnchorDay!<=31 ? loan.monthlyAnchorDay! : inferredAnchor;
  const anchored=parsed.every(date=>moveLoanDate(date!,0,anchor)===toISODate(date!));
  const shifted=tail.map((row,i)=>({...row,dueDate:moveLoanDate(parsed[index+i]!,1,anchored?anchor:undefined)}));
  if (shifted.some(row=>!row.dueDate)) return loan;
  const schedule=[...sorted.slice(0,index),...shifted.map(row=>({...row,dueDate:row.dueDate!}))];
  if (new Set(schedule.map(row=>row.dueDate)).size!==schedule.length) return loan;
  return {...loan,schedule:sortRows(schedule),monthlyAnchorDay:anchored?anchor:loan.monthlyAnchorDay,deferredPayments:[...(loan.deferredPayments??[]),{from:expectedDueDate,to:shifted[0].dueDate!,createdAt:now.toISOString(),amount:next.amount}]};
}

/** Recalculate only the unpaid tail, leaving real and historical payments, skipped months,
 * and existing dates/IDs intact; add fresh monthly rows only if the new total needs them. */
export function recalculateRemainingLoan(loan: Loan, monthlyAmount: number, remainingAmount: number, newIds: string[]): Loan | null {
  const rows=sortRows(loan.schedule);
  const next=nextLoanInstallment(loan);
  if (!next) return null;
  const index=rows.findIndex(row=>row.id===next.id);
  const paid=rows.slice(0,index), unpaid=rows.slice(index);
  if (unpaid.some(row=>row.paidAt)) return null;
  const generated=generateMonthlyLoanSchedule(next.dueDate,monthlyAmount,remainingAmount);
  if (!generated || paid.length+generated.length>MAX_GENERATED_INSTALLMENTS) return null;
  const parsed=rows.map(row=>loanDate(row.dueDate));
  if (parsed.some(date=>!date)) return null;
  const anchor=loan.monthlyAnchorDay??parsed.reduce((max,date)=>Math.max(max,date!.getDate()),1);
  const last=loanDate(unpaid[unpaid.length-1].dueDate)!;
  const dates=generated.map((_,i)=>unpaid[i]?.dueDate??moveLoanDate(last,i-unpaid.length+1,anchor));
  if(dates.some(date=>!date)||new Set([...paid.map(row=>row.dueDate),...dates]).size!==paid.length+dates.length) return null;
  const schedule=[...paid,...generated.map((row,i)=>({id:unpaid[i]?.id??newIds[i-unpaid.length],dueDate:dates[i]!,amount:row.amount}))];
  if(schedule.some(row=>!row.id)||new Set(schedule.map(row=>row.id)).size!==schedule.length) return null;
  return {...loan,schedule};
}

export function nextLoanInstallment(loan: Loan): LoanInstallment | undefined {
  return loan.closedAt ? undefined : sortRows(loan.schedule).find((row) => !row.paidAt);
}

/** Restore only the missing prefix of an existing loan. Dates inside its saved
 * period may have been deliberately moved or skipped, so never guess them. */
export function canRestoreLoanHistoryDate(loan: Loan, dueDate:string, today:string):boolean {
  const first=sortRows(loan.schedule)[0]?.dueDate;
  return Boolean(first && dueDate<first && dueDate<=today && loanDate(dueDate));
}

export function preserveLoanSchedule(loan: Loan, rows: LoanScheduleInput[], today: string, ids: string[], history?: { beforeDate?: string }): Loan {
  if (loan.closedAt) return loan;
  const normalized = normalizeLoanSchedule(rows);
  if (!normalized || (history?.beforeDate && (!loanDate(history.beforeDate)||history.beforeDate>today))) return loan;
  const existing = new Map(loan.schedule.map((row) => [row.dueDate, row]));
  const locked = loan.schedule.filter((row) => row.paidAt || row.dueDate <= today);
  const lockedDates = new Set(locked.map((row) => row.dueDate));
  const prefix=history ? normalized.filter(row=>canRestoreLoanHistoryDate(loan,row.dueDate,today)) : [];
  const next = normalized.filter((row) => row.dueDate > today && !lockedDates.has(row.dueDate));
  if (next.length === 0 && prefix.length===0) return loan;
  const freshPrefix=prefix.map((row,i)=>({...row,id:ids[i]}));
  const restored=history?.beforeDate ? markHistoricalLoanInstallments(freshPrefix,history.beforeDate,today) : freshPrefix;
  const future=next.length ? next.map((row,i)=>({...row,id:existing.get(row.dueDate)?.id??ids[prefix.length+i]})) : loan.schedule.filter(row=>!row.paidAt&&row.dueDate>today);
  const schedule=sortRows([...restored,...locked,...future]);
  if(schedule.some(row=>!row.id)||new Set(schedule.map(row=>row.id)).size!==schedule.length)return loan;
  return {
    ...loan,
    ...(history?.beforeDate && prefix.length ? {historicalBefore:history.beforeDate} : {}),
    schedule,
  };
}

export function updateLoanRow(loan: Loan, rowId: string, row: LoanScheduleInput): Loan {
  if (loan.closedAt) return loan;
  const current = loan.schedule.find((p) => p.id === rowId);
  const normalized = normalizeLoanSchedule([row]);
  if (!current || current.paidAt || !normalized || loan.schedule.some((p) => p.id !== rowId && p.dueDate === row.dueDate)) return loan;
  return { ...loan, schedule: sortRows(loan.schedule.map((p) => p.id === rowId ? { ...p, ...normalized[0] } : p)) };
}

type LoanData = Pick<StoredData, "transactions"> & { loans?: Loan[] };

/** История расходов — источник фактически внесённой суммы. График банка не меняем.
 * Восстанавливаем также старые записи, отредактированные до появления синхронизации.
 * Не связываем платежи по совпадению имени/суммы и не трогаем отметки без однозначной связи. */
export function reconcileLoanPayments<T extends LoanData>(data: T): T {
  if (!Array.isArray(data.loans) || !data.loans.length) return data;
  const linked = new Map<string, Transaction | null>();
  const keyOf = (loanId: string, rowId: string) => JSON.stringify([loanId, rowId]);
  for (const tx of data.transactions) {
    if (!tx || !tx.loanId || !tx.loanInstallmentId) continue;
    const key = keyOf(tx.loanId, tx.loanInstallmentId);
    // Если в старом бэкапе два расхода указывают на одну строку, не угадываем нужный.
    linked.set(key, linked.has(key) ? null : tx);
  }
  let changed = false;
  const loans = data.loans.map((loan) => {
    if (!loan || !Array.isArray(loan.schedule)) return loan;
    let loanChanged = false;
    const schedule = loan.schedule.map((row) => {
      if (!row?.paidAt) return row;
      const tx = linked.get(keyOf(loan.id, row.id));
      if (!tx || tx.type !== "expense" || typeof tx.amount !== "number") return row;
      const paidAmount = money(tx.amount);
      if (paidAmount === null) return row;
      // Сохраняем дату, если в истории корректная дата; не сбрасываем статус оплаты.
      const paidAt = typeof tx.date === "string" && Number.isFinite(Date.parse(tx.date)) ? tx.date : row.paidAt;
      if (row.paidAmount === paidAmount && row.paidAt === paidAt && !row.historicalPaid) return row;
      loanChanged = true;
      return { ...row, paidAmount, paidAt, historicalPaid: undefined };
    });
    if (!loanChanged) return loan;
    changed = true;
    return { ...loan, schedule };
  });
  return changed ? { ...data, loans } : data;
}

export function updateTransactionWithLoanPayment<T extends LoanData>(data: T, id: string, updates: Partial<Transaction>): T {
  if (!data.transactions.some((tx) => tx.id === id)) return data;
  return reconcileLoanPayments({
    ...data,
    transactions: data.transactions.map((tx) => tx.id === id ? { ...tx, ...updates, id } : tx),
  });
}

export function recordLoanPayment<T extends LoanData>(
  data: T, loanId: string, rowId: string, actual: number, now: Date, transactionId: string,
): T {
  const loan = data.loans?.find((item) => item.id === loanId);
  const row = loan?.schedule.find((item) => item.id === rowId);
  const amount = money(actual);
  if (!loan || loan.closedAt || !row || row.paidAt || amount === null) return data;
  if (data.transactions.some((tx) => tx.loanId === loanId && tx.loanInstallmentId === rowId)) return data;
  const date = now.toISOString();
  const expense: Transaction = {
    id: transactionId, type: "expense", flag: "mandatory", amount, categoryId: loan.categoryId,
    comment: loan.title, date, createdAt: date, loanId, loanInstallmentId: rowId,
  };
  return {
    ...data,
    transactions: [...data.transactions, expense],
    loans: data.loans!.map((item) => item.id === loanId ? {
      ...item, schedule: item.schedule.map((p) => p.id === rowId ? { ...p, paidAmount: amount, paidAt: date } : p),
    } : item),
  };
}

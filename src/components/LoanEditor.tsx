import { useId, useMemo, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { CalendarDays, Check, FileUp, LoaderCircle, Plus, Trash2, X, Calculator } from "lucide-react";
import { useAppStore } from "../store/StoreContext";
import { loanDate, parseLoanAmount, generateMonthlyLoanSchedule, MAX_GENERATED_INSTALLMENTS } from "../store/loans";
import type { Loan, LoanScheduleInput } from "../types";
import { formatMoney, toISODate } from "../utils/format";
import { LOAN_PDF_DATES_ONLY, loanScheduleDraftFromPdf, readLoanPdf, type LoanPdfPreview } from "../utils/loanPdf";
import { Sheet } from "./Sheet";

type LinkedSource = NonNullable<Loan["linkedSource"]>;
type Row = { key: number; dueDate: string; amount: string };
type PdfDraftRow = { dueDate: string; amount: number | null };

export const loanField = "min-h-12 w-full min-w-0 rounded-2xl border border-line bg-surface2/50 px-3 text-base font-semibold text-ink outline-none focus:border-accent";
const loanDateInput = `${loanField} block max-w-full appearance-none text-left [color-scheme:light] dark:[color-scheme:dark] [&::-webkit-date-and-time-value]:text-left`;
export const loanPrimary = "press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-3 py-2 text-sm font-bold text-on-accent disabled:opacity-45";
export const loanSecondary = "press flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 text-sm font-bold text-ink disabled:opacity-45";

const loanDateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });

function LoanDateInput({ value, ...props }: Omit<ComponentPropsWithoutRef<"input">, "type" | "value" | "className"> & { value: string }) {
  const date = loanDate(value);
  return (
    <span className="group relative block min-w-0">
      {/* iOS positions the native date text differently from a text input.
          Keep the native control tappable and center only its visible value. */}
      <span
        aria-hidden="true"
        className={`${loanField} pointer-events-none hidden items-center leading-normal supports-[-webkit-touch-callout:none]:flex group-focus-within:border-accent ${date ? "" : "text-muted"}`}
      >
        {date ? loanDateFormat.format(date) : "Выбрать дату"}
      </span>
      <input {...props} type="date" value={value} className={`${loanDateInput} supports-[-webkit-touch-callout:none]:absolute supports-[-webkit-touch-callout:none]:inset-0 supports-[-webkit-touch-callout:none]:h-full supports-[-webkit-touch-callout:none]:opacity-0`} />
    </span>
  );
}

function asDraftRows(rows: PdfDraftRow[], getKey: () => number): Row[] {
  return rows.map(({ dueDate, amount }) => ({ key: getKey(), dueDate, amount: amount === null ? "" : String(amount).replace(".", ",") }));
}

export function LoanEditor({
  mode,
  startWithPdf = false,
  loan,
  onClose,
}: {
  mode: "new" | "replace";
  startWithPdf?: boolean;
  loan?: Loan;
  onClose: () => void;
}) {
  const { addLoan, replaceLoanSchedule, loans, transactions, plannedExpenses, getCategoriesByType } = useAppStore();
  const columnGroup = useId();
  const categories = getCategoriesByType("expense");
  const categoryName = (id: string) => categories.find((category) => category.id === id)?.name;
  const today = toISODate(new Date());
  const nextRowKey = useRef(loan?.schedule.length ?? 0);
  const latestImport = useRef(0);
  const submitLock = useRef(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [linkValue, setLinkValue] = useState("");
  const [rows, setRows] = useState<Row[]>(() => mode === "replace"
    ? (loan?.schedule ?? [])
      .filter((item) => item.dueDate > today && !item.paidAt)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .map((item, index) => ({ key: index, dueDate: item.dueDate, amount: String(item.amount).replace(".", ",") }))
    : []);
  const [preview, setPreview] = useState<LoanPdfPreview | null>(null);
  const [selectedColumn, setSelectedColumn] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingError, setLoadingError] = useState("");
  const [initialPastRows, setInitialPastRows] = useState<PdfDraftRow[]>([]);
  const [ignoredRows, setIgnoredRows] = useState(0);
  const generatorAvailable = mode === "new" && !startWithPdf;
  const [scheduleMode,setScheduleMode]=useState<"auto"|"rows">(generatorAvailable?"auto":"rows");
  const [firstDate,setFirstDate]=useState("");
  const [monthlyText,setMonthlyText]=useState("");
  const [totalText,setTotalText]=useState("");
  const [historicalPaid,setHistoricalPaid]=useState(true);
  const [historicalBefore,setHistoricalBefore]=useState(today);
  const autoMode=generatorAvailable && scheduleMode==="auto";
  const autoSchedule=useMemo(()=>{
    const monthly=parseLoanAmount(monthlyText);
    const total=parseLoanAmount(totalText);
    return monthly===null||total===null?null:generateMonthlyLoanSchedule(firstDate,monthly,total);
  },[firstDate,monthlyText,totalText]);
  const autoInputsFilled=Boolean(firstDate&&monthlyText.trim()&&totalText.trim());
  const openGeneratedRows=()=>{
    if(!autoSchedule)return;
    setRows(asDraftRows(autoSchedule,()=>nextRowKey.current++));
    setInitialPastRows([]);setIgnoredRows(0);
    setScheduleMode("rows");
  };

  const legacy = [
    ...transactions.filter((entry) => entry.type === "expense" && entry.flag === "regular"
      && entry.recurrencePeriod === "monthly" && typeof entry.dueDay === "number")
      .map((entry) => ({ source: "transaction" as const, id: entry.id, title: entry.comment || categoryName(entry.categoryId) || "Регулярный расход", categoryId: entry.categoryId })),
    ...plannedExpenses.filter((entry) => entry.repeat === "monthly")
      .map((entry) => ({ source: "plan" as const, id: entry.id, title: entry.title, categoryId: entry.categoryId })),
  ].filter((entry) => !loans.some((existing) => existing.linkedSource?.source === entry.source && existing.linkedSource.id === entry.id));
  const linked = legacy.find((entry) => `${entry.source}:${entry.id}` === linkValue);
  const blockedReplacementDates = useMemo(() => new Set(
    loan?.schedule.filter((item) => item.paidAt).map((item) => item.dueDate) ?? [],
  ), [loan]);

  const parsedRows = useMemo(() => {
    return rows.map((row) => {
      const amount = parseLoanAmount(row.amount);
      const valid = loanDate(row.dueDate) !== null && amount !== null
        && (mode !== "replace" || (row.dueDate > today && !blockedReplacementDates.has(row.dueDate)));
      return valid ? { dueDate: row.dueDate, amount } : null;
    });
  }, [rows, mode, today, blockedReplacementDates]);
  const duplicateRows = new Set(rows.map((row) => row.dueDate)).size < rows.length;
  const draftReady=autoMode ? autoSchedule!==null : rows.length > 0 && parsedRows.every((row) => row !== null) && !duplicateRows;
  const newRows = autoMode ? autoSchedule ?? [] : parsedRows.filter((row): row is LoanScheduleInput => row !== null);
  const hasHistorical = mode === "new" && newRows.some(row => row.dueDate < today);
  const historicalValid = !hasHistorical || !historicalPaid || (loanDate(historicalBefore) !== null && historicalBefore <= today);
  const countHistorical = hasHistorical && historicalPaid ? newRows.filter(row => row.dueDate < historicalBefore).length : 0;
  const canSave = !loading && !preview && draftReady && historicalValid
    && (mode === "replace" ? Boolean(loan && !loan.closedAt) : Boolean(title.trim() && categoryId));

  const closeEditor = () => {
    latestImport.current += 1;
    onClose();
  };

  const selectLink = (value: string) => {
    setLinkValue(value);
    const entry = legacy.find((candidate) => `${candidate.source}:${candidate.id}` === value);
    if (!entry) return;
    if (!title.trim()) setTitle(entry.title);
    if (!categoryId && categoryName(entry.categoryId)) setCategoryId(entry.categoryId);
  };

  const importFile = async (file: File) => {
    const requestId = ++latestImport.current;
    setLoading(true);
    setLoadingError("");
    setPreview(null);
    setSelectedColumn("");
    setInitialPastRows([]);
    setIgnoredRows(0);
    try {
      const result = await readLoanPdf(file);
      if (latestImport.current !== requestId) return;
      setPreview(result);
      setSelectedColumn(result.suggestedColumnId ?? (result.columns.length ? "" : LOAN_PDF_DATES_ONLY));
    } catch (error) {
      if (latestImport.current !== requestId) return;
      setLoadingError(error instanceof Error ? error.message : "Не удалось прочитать PDF. Добавьте строки вручную.");
    } finally {
      if (latestImport.current === requestId) setLoading(false);
    }
  };

  const usePdfRows = () => {
    if (!preview || !selectedColumn) return;
    try {
      const imported = loanScheduleDraftFromPdf(preview, selectedColumn);
      const upcoming = imported.filter((item) => (mode === "replace" ? item.dueDate > today : item.dueDate >= today)
        && !blockedReplacementDates.has(item.dueDate));
      if (mode === "replace" && upcoming.length === 0) {
        setLoadingError("В выбранном столбце нет новых строк после сегодняшней даты. Текущий черновик сохранён.");
        return;
      }
      setRows(asDraftRows(upcoming, () => nextRowKey.current++));
      setScheduleMode("rows");
      setInitialPastRows(mode === "new" ? imported.filter((item) => item.dueDate < today) : []);
      setIgnoredRows(imported.length - upcoming.length);
      setLoadingError("");
      setPreview(null);
    } catch (error) {
      setLoadingError(error instanceof Error ? error.message : "Нет строк для выбранного столбца.");
    }
  };

  const updateRow = (key: number, patch: Partial<Pick<Row, "dueDate" | "amount">>) =>
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave || submitLock.current) return;
    submitLock.current = true;
    const schedule = autoMode ? autoSchedule! : parsedRows.filter((row): row is LoanScheduleInput => row !== null)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (mode === "new") {
      const linkedSource: LinkedSource | undefined = linked && { source: linked.source, id: linked.id };
      addLoan({ title: title.trim(), categoryId, schedule, linkedSource, historicalBefore: hasHistorical && historicalPaid ? historicalBefore : undefined });
    } else if (loan) {
      replaceLoanSchedule(loan.id, schedule);
    }
    closeEditor();
  };

  const showPdfFirst = startWithPdf || mode === "replace";
  const pdfPanel = (
    <div className={`space-y-2 rounded-[22px] border p-3 ${startWithPdf || mode === "replace" ? "border-accent/30 bg-accent-soft" : "border-line bg-surface2/35"}`}>
      <label className={`relative cursor-pointer ${loanSecondary}`}>
        {loading ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <FileUp size={16} aria-hidden="true" />}
        {loading ? "Читаю PDF…" : "Выбрать PDF банка"}
        <input
          type="file"
          accept=".pdf,application/pdf"
          aria-label="Выбрать PDF банка"
          disabled={loading}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importFile(file);
          }}
        />
      </label>
      <p className="text-xs leading-relaxed text-muted">Файл обрабатывается на устройстве и никуда не отправляется. Если это скан, внесите строки вручную.</p>
      {loadingError && <p role="alert" className="text-[13px] font-semibold text-expense">{loadingError}</p>}
      {preview && (
        <div className="space-y-2.5">
          <fieldset className="min-w-0 space-y-2">
            <legend className="mb-1.5 text-sm font-bold">Столбец с полной суммой платежа</legend>
            {[
              ...preview.columns.map((column) => ({ id: column.id, label: column.label, amount: column.sampleAmount })),
              { id: LOAN_PDF_DATES_ONLY, label: "Только даты, суммы введу сам", amount: null },
            ].map(({ id, label, amount }) => (
              <label key={id} className={`flex min-w-0 cursor-pointer items-start gap-2.5 rounded-2xl border px-3 py-2.5 ${selectedColumn === id ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}>
                <input type="radio" name={columnGroup} value={id} checked={selectedColumn === id} onChange={() => setSelectedColumn(id)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />
                <span className="min-w-0">
                  <span className="block break-words text-sm font-bold">{label}</span>
                  {amount !== null && <span className="mt-0.5 block text-xs font-medium text-muted">Пример суммы: <span className="font-bold tabular-nums text-ink">{amount}</span></span>}
                </span>
              </label>
            ))}
          </fieldset>
          {preview.warnings.map((warning, index) => <p key={index} className="text-xs leading-relaxed text-muted">{warning}</p>)}
          <button type="button" disabled={!selectedColumn} onClick={usePdfRows} className={`w-full ${loanSecondary}`}>
                {selectedColumn === LOAN_PDF_DATES_ONLY ? "Показать найденные даты" : "Показать даты и суммы"}
              </button>
          <button type="button" className="press min-h-11 w-full rounded-xl text-sm font-bold text-muted" onClick={() => setPreview(null)}>Продолжить вручную</button>
        </div>
      )}
    </div>
  );

  return (
    <Sheet open onClose={closeEditor}>
      <form className="space-y-4 pb-1" onSubmit={submit}>
        <header className="pt-1">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[17px] font-semibold">
              {mode === "replace" ? "Обновить график" : "Новый кредит"}
            </h2>
            <button type="button" onClick={closeEditor} aria-label="Закрыть редактор кредита"
              className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface2/50 text-muted focus-visible:outline-2 focus-visible:outline-accent">
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            {mode === "replace"
              ? `${loan?.title || ""}. Меняются только будущие платежи. История, просроченные взносы и платёж на сегодня сохранятся.`
              : "Добавьте график банка. В баланс попадут только платежи, которые вы запишете."}
          </p>
        </header>
        {showPdfFirst && pdfPanel}

        {mode === "new" && (
          <>
            <label className="block space-y-1.5">
              <span className="text-sm font-bold">Название кредита</span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Например, автокредит" maxLength={70} className={loanField} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-bold">Категория расхода</span>
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={loanField}>
                <option value="">Выберите категорию</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.icon} {category.name}</option>
                ))}
              </select>
            </label>
            {legacy.length > 0 && (
              <label className="block space-y-1.5">
                <span className="text-sm font-bold">Связать со старым напоминанием</span>
                <select value={linkValue} onChange={(event) => selectLink(event.target.value)} className={loanField}>
                  <option value="">Не связывать</option>
                  {legacy.map((entry) => (
                    <option key={`${entry.source}:${entry.id}`} value={`${entry.source}:${entry.id}`}>
                      {entry.title} ({entry.source === "plan" ? "план" : "расход"})
                    </option>
                  ))}
                </select>
                <span className="block text-xs leading-relaxed text-muted">
                  Старый повтор выключится, чтобы не было двух напоминаний. Проведённые расходы останутся.
                </span>
              </label>
            )}
          </>
        )}

        {generatorAvailable && <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface2 p-1" role="group" aria-label="Способ заполнения графика">
            {([["auto","Автоматически"],["rows","По взносам"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={scheduleMode===id} className={`press min-h-11 rounded-xl px-2 text-sm font-bold ${scheduleMode===id?"bg-surface text-accent-ink shadow-sm":"text-muted"}`} onClick={()=>setScheduleMode(id)}>{label}</button>)}
          </div>
          {autoMode && <section className="space-y-3 rounded-[22px] border border-line bg-surface p-3.5" aria-label="Автоматический график">
            <h3 className="flex items-center gap-2 text-sm font-bold"><Calculator size={17} className="text-accent-ink"/> Рассчитать график</h3>
            <label className="block space-y-1.5"><span className="text-sm font-bold">Первый платёж</span><LoanDateInput aria-label="Дата первого платежа" value={firstDate} onChange={event=>setFirstDate(event.target.value)}/></label>
            <label className="block space-y-1.5"><span className="text-sm font-bold">Ежемесячный платёж, ₽</span><input aria-label="Ежемесячный платёж" inputMode="decimal" value={monthlyText} onChange={event=>setMonthlyText(event.target.value)} placeholder="15 000" className={loanField}/></label>
            <label className="block space-y-1.5"><span className="text-sm font-bold">Общая сумма к погашению, ₽</span><input aria-label="Общая сумма к погашению" inputMode="decimal" value={totalText} onChange={event=>setTotalText(event.target.value)} placeholder="100 000" className={loanField}/><span className="block text-xs leading-relaxed text-muted">Введи общую сумму всех взносов начиная с выбранной даты, включая проценты. Это не расчёт банковских процентов.</span></label>
            {autoSchedule && <div className="space-y-2 rounded-2xl border border-accent/30 bg-accent-soft p-3" aria-label="Предварительный график">
              <div className="flex items-center justify-between gap-2 text-sm font-semibold"><span>Количество платежей</span><b className="font-display text-accent-ink">{autoSchedule.length}</b></div>
              <div className="flex items-center justify-between gap-2 text-xs"><span className="text-muted">Первый взнос</span><b>{loanDateFormat.format(loanDate(autoSchedule[0].dueDate)!)} · {formatMoney(autoSchedule[0].amount)}</b></div>
              <div className="flex items-center justify-between gap-2 text-xs"><span className="text-muted">Последний взнос</span><b>{loanDateFormat.format(loanDate(autoSchedule[autoSchedule.length-1].dueDate)!)} · {formatMoney(autoSchedule[autoSchedule.length-1].amount)}</b></div>
              <div className="flex items-center justify-between gap-2 border-t border-line pt-2 text-sm font-bold"><span>Всего</span><span className="text-accent-ink tabular-nums">{formatMoney(autoSchedule.reduce((sum,row)=>sum+Math.round(row.amount*100),0)/100)}</span></div>
              <p className="text-[11px] leading-relaxed text-muted">В коротких месяцах платёж будет в последний день месяца; далее вернётся исходное число.</p>
              <button type="button" onClick={openGeneratedRows} className={`w-full ${loanSecondary}`}>Показать и изменить все взносы</button>
            </div>}
            {autoInputsFilled&&!autoSchedule && <p role="alert" className="text-xs font-semibold text-expense">Проверь дату и положительные суммы с точностью до копеек. Максимум {MAX_GENERATED_INSTALLMENTS} платежей.</p>}
          </section>}
        </div>}
        {!showPdfFirst && pdfPanel}

        {!autoMode && <div className="space-y-2">
          <h3 className="px-1 text-sm font-bold">График платежей</h3>
          {mode === "replace" && (
            <p className="px-1 text-xs leading-relaxed text-muted">
              После подтверждения все будущие неоплаченные строки будут заменены на те, что показаны ниже.
            </p>
          )}
          {rows.length === 0 && <p className="px-1 text-xs text-muted">Заполните дату и сумму каждого взноса или возьмите их из PDF.</p>}
          {ignoredRows > 0 && (
            <p className="rounded-xl bg-surface2/55 p-2.5 text-xs leading-relaxed text-muted">
              {mode === "replace"
                ? `Пропущено строк за сегодня, прошедшие или уже оплаченные даты: ${ignoredRows}.`
                : `Прошедших строк из PDF не добавлено: ${ignoredRows}. Их оплата не будет записана автоматически.`}
            </p>
          )}
          {initialPastRows.length > 0 && (
            <button type="button" className={`w-full ${loanSecondary}`} onClick={() => {
              const keys = new Set(rows.map((row) => row.dueDate));
              setRows([...asDraftRows(initialPastRows.filter((row) => !keys.has(row.dueDate)), () => nextRowKey.current++), ...rows]);
              setInitialPastRows([]);
              setIgnoredRows(0);
            }}>Добавить прошедшие даты как неоплаченные</button>
          )}
          {rows.map((row, index) => (
            <div key={row.key} className="min-w-0 space-y-2.5 rounded-[19px] border border-line bg-surface px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">Взнос {index + 1}</span>
                <button
                  type="button"
                  aria-label={`Убрать строку ${index + 1}`}
                  onClick={() => setRows((current) => current.filter((entry) => entry.key !== row.key))}
                  className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface2/50 text-muted"
                ><Trash2 size={16} aria-hidden="true" /></button>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="block min-w-0 space-y-1">
                  <span className="block text-xs font-medium text-muted">Дата</span>
                  <LoanDateInput aria-label={`Дата платежа ${index + 1}`} value={row.dueDate} min={mode === "replace" ? today : undefined} onChange={(event) => updateRow(row.key, { dueDate: event.target.value })} />
                </label>
                <label className="block min-w-0 space-y-1">
                  <span className="block text-xs font-medium text-muted">Сумма, ₽</span>
                  <input aria-label={`Сумма платежа ${index + 1}`} inputMode="decimal" value={row.amount} onChange={(event) => updateRow(row.key, { amount: event.target.value })} placeholder="0" className={`${loanField} block max-w-full`} />
                </label>
              </div>
            </div>
          ))}
          {duplicateRows && <p className="text-xs font-semibold text-expense">Одна дата встречается дважды. Проверьте столбец или объедините суммы за одну дату.</p>}
          {rows.length > 0 && !duplicateRows && parsedRows.some((row) => row === null) && (
            <p className="text-xs text-muted">{mode === "replace" ? "Заполните суммы и проверьте даты. Для обновления выбирайте будущие неоплаченные даты." : "Заполните пустые суммы и проверьте даты перед сохранением."}</p>
          )}
          <button type="button" onClick={() => setRows((current) => [...current, { key: nextRowKey.current++, dueDate: "", amount: "" }])} className={`w-full ${loanSecondary}`}>
            <Plus size={16} aria-hidden="true" /> Добавить строку
          </button>
        </div>}

        {canSave && !autoMode && (
          <p className="text-xs tabular-nums text-muted">
            Проверьте график: {rows.length} · {formatMoney(parsedRows.reduce((total, row) => total + (row?.amount ?? 0), 0))}
          </p>
        )}
        {hasHistorical && <section className="space-y-2 rounded-[22px] border border-line bg-surface2/35 p-3">
          <label className="flex items-start gap-3 text-sm font-bold"><input type="checkbox" checked={historicalPaid} onChange={event=>setHistoricalPaid(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-accent"/>Прошлые взносы уже оплачены</label>
          {historicalPaid && <>
            <label className="block space-y-1.5"><span className="text-xs font-semibold">Считать оплаченными до даты (не включительно)</span><LoanDateInput aria-label="Считать оплаченными до даты" value={historicalBefore} max={today} onChange={event=>setHistoricalBefore(event.target.value)}/></label>
            <p className="text-xs leading-relaxed text-muted">Взносов до этой даты, которые будут отмечены: {countHistorical}. Взнос в выбранный день и будущие останутся неоплаченными. Баланс и история расходов не изменятся.</p>
          </>}
        </section>}
        <button type="submit" disabled={!canSave} className={loanPrimary}>
          <Check size={18} aria-hidden="true" /> {mode === "replace" ? "Подтвердить новый график" : "Сохранить кредит"}
        </button>
      </form>
    </Sheet>
  );
}

export function LoanDateField({ value, onChange, label = "Дата взноса", max }: { value: string; onChange: (date: string) => void; label?: string; max?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center gap-1.5 text-sm font-bold"><CalendarDays size={15} aria-hidden="true" /> {label}</span>
      <LoanDateInput value={value} aria-label={label} max={max} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}


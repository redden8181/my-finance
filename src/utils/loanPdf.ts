/// <reference types="vite/client" />

export interface LoanPdfRow {
  dueDate: string;
  amount: number;
}

export interface LoanPdfDraftRow {
  dueDate: string;
  amount: number | null;
}

export const LOAN_PDF_DATES_ONLY = "dates-only";

export interface LoanPdfColumn {
  id: string;
  label: string;
  sampleAmount: string;
  rowCount: number;
  rows: LoanPdfDraftRow[];
  missingCount: number;
}

export interface LoanPdfPreview {
  columns: LoanPdfColumn[];
  dates: string[];
  suggestedColumnId: string | null;
  warnings: string[];
  rowCount: number;
}

interface Fragment {
  str: string;
  transform: number[];
  width: number;
}

interface Cell {
  x: number;
  right: number;
  text: string;
}

interface PaymentLine {
  date: string;
  ordinal: string | null;
  origin: number;
  amounts: Cell[];
  headings: Map<Cell, string>;
  hasDateHeading: boolean;
}

const totalHeading = /итого(?:\s+к\s+оплате)?|общая\s+сумма|(?:полная|общая)\s+сумма|сумма\s+(?:ежемесячного\s+)?плат[её]жа|(?:ежемесячный|общий|аннуитетный|плановый|регулярный)\s+плат[её]ж|payment\s+amount|total\s+(?:payment|amount)/iu;
const componentHeading = /основн(?:ой|ого|ому)\s+долг|процент|комисси|остат(?:ок|ка)|пени|principal|interest|balance|commission|usd|eur|доллар|евро/iu;
const amountPattern = /^(?:\d{1,3}(?:[ ,.\u00a0\u202f]\d{3})+|\d+)(?:[,.]\d{1,2})?(?:\s*(?:₽|руб\.?|RUB))?$/i;
const center = (cell: Cell): number => (cell.x + cell.right) / 2;

function isFragment(value: unknown): value is Fragment {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<Fragment>;
  return typeof item.str === "string" && Array.isArray(item.transform)
    && item.transform.length >= 6 && Number.isFinite(item.transform[4])
    && Number.isFinite(item.transform[5]) && typeof item.width === "number" && Number.isFinite(item.width);
}

function asDate(text: string): string | null {
  const dmy = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!dmy && !iso) return null;
  const [y, m, d] = dmy ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])] : iso!.slice(1).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1900 || y > 2199 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function asCents(text: string): number | null {
  if (!amountPattern.test(text)) return null;
  const clean = text.replace(/\s*(?:₽|руб\.?|RUB)$/i, "").replace(/\s/gu, "");
  const decimal = /[,.](\d{1,2})$/.exec(clean);
  const rubles = (decimal ? clean.slice(0, decimal.index) : clean).replace(/[,.]/g, "");
  const cents = Number(rubles) * 100 + (decimal ? Number(decimal[1].padEnd(2, "0")) : 0);
  return Number.isSafeInteger(cents) ? cents : null;
}

function textRows(items: readonly unknown[]): Cell[][] {
  const rows: { y: number; cells: Cell[] }[] = [];
  const text = items.filter(isFragment).filter((item) => item.str.trim());
  text.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
  for (const item of text) {
    const [, , , , x, y] = item.transform;
    let row = rows[rows.length - 1];
    if (!row || row.y - y > 2.2) {
      row = { y, cells: [] };
      rows.push(row);
    }
    row.cells.push({ x, right: x + item.width, text: item.str.trim().replace(/\s+/gu, " ") });
  }

  return rows.map(({ cells }) => {
    const merged: Cell[] = [];
    for (const cell of cells.sort((a, b) => a.x - b.x)) {
      const previous = merged[merged.length - 1];
      if (previous && cell.x - previous.right <= 3.5) {
        const separator = cell.x - previous.right < 1 && /[.,/\-]$/.test(previous.text) ? "" : " ";
        previous.text += separator + cell.text;
        previous.right = Math.max(previous.right, cell.right);
      } else {
        merged.push({ ...cell });
      }
    }
    return merged;
  });
}

function closest(cells: Cell[], distance: (cell: Cell) => number, max: number): Cell | null {
  const ranked = cells.map((cell) => ({ cell, distance: distance(cell) })).sort((a, b) => a.distance - b.distance);
  if (!ranked.length || ranked[0].distance > max
    || (ranked[1] && ranked[1].distance - ranked[0].distance < 7)) return null;
  return ranked[0].cell;
}

function columnHeadings(header: Cell[][], date: Cell, candidates: Cell[]): Map<Cell, string> {
  const headings = new Map<Cell, string[]>();
  const preceding = header.slice(-9);
  const dateHeader = preceding.findIndex((line) => line.some((cell) => /^(?:дата(?:\s+плат[её]жа)?|date)$/iu.test(cell.text)
    && Math.abs(center(cell) - center(date)) <= 25));
  const usable = dateHeader >= 0 ? preceding.slice(Math.max(0, dateHeader - 3)) : preceding.slice(-4);
  for (const line of usable) {
    for (const fragment of line) {
      if (!/\p{L}{2}/u.test(fragment.text) || /^(?:(?:номер|№|дата)\s+договора|договор\s*[№:]|за[её]мщик\s*:|сумма кредита\s*:|страница\s*\d)/iu.test(fragment.text)) continue;
      const column = closest(candidates, (candidate) => Math.min(
        Math.abs(center(candidate) - center(fragment)),
        Math.abs(candidate.x - fragment.x),
      ), 30);
      if (!column) continue;
      const words = headings.get(column) ?? [];
      if (!words.includes(fragment.text)) words.push(fragment.text);
      headings.set(column, words);
    }
  }
  return new Map([...headings].map(([cell, words]) => [cell, words.join(" ")]));
}

function readPage(items: readonly unknown[]): PaymentLine[] {
  const rows = textRows(items);
  const payments: PaymentLine[] = [];
  let headerFrom = 0;
  let previousPaymentLine = -1;
  let headingsByOffset: Array<{ left: number; right: number; label: string }> = [];

  rows.forEach((row, i) => {
    const dateIndex = row.findIndex((cell) => asDate(cell.text) !== null);
    if (dateIndex < 0 || !row.slice(0, dateIndex).every((cell) => /^\d{1,4}[.)]?$/.test(cell.text))) return;
    const date = row[dateIndex];
    const afterDate = row.slice(dateIndex + 1);
    const hasDateHeading = rows.slice(Math.max(0, i - 9), i).some((line) => line.some((cell) =>
      /^(?:дата(?:\s+плат[её]жа)?|date)$/iu.test(cell.text)
      && Math.abs(center(cell) - center(date)) <= 25));
    const amounts = afterDate.filter((cell) => asCents(cell.text) !== null);
    const ordinal = dateIndex ? row[dateIndex - 1].text.replace(/[.)]$/, "") : null;
    if (previousPaymentLine >= 0) headerFrom = previousPaymentLine + 1;
    const fresh = columnHeadings(rows.slice(headerFrom, i), date, amounts);
    if (fresh.size) {
      headingsByOffset = [...fresh].map(([cell, label]) => ({ left: cell.x - date.x, right: cell.right - date.x, label }));
    }
    const headings = new Map<Cell, string>();
    for (const heading of headingsByOffset) {
      const match = closest(amounts, (cell) => Math.min(
        Math.abs(cell.x - date.x - heading.left),
        Math.abs(cell.right - date.x - heading.right),
      ), 20);
      if (match) headings.set(match, heading.label);
    }
    payments.push({ date: asDate(date.text)!, ordinal, origin: date.x, amounts, headings, hasDateHeading });
    previousPaymentLine = i;
  });
  return payments;
}

function paymentRows(lines: PaymentLine[], select: (line: PaymentLine) => Cell | null): LoanPdfDraftRow[] {
  const identities = new Map<string, { date: string; amounts: Set<number>; missing: boolean; numbered: boolean }>();
  for (const line of lines) {
    const cell = select(line);
    const amount = cell ? asCents(cell.text) : null;
    const identity = `${line.date}:${line.ordinal ?? ""}`;
    const value = identities.get(identity) ?? { date: line.date, amounts: new Set<number>(), missing: false, numbered: line.ordinal !== null };
    if (amount === null) value.missing = true;
    else value.amounts.add(amount);
    identities.set(identity, value);
  }
  const totals = new Map<string, number | null>();
  for (const { date, amounts, missing, numbered } of identities.values()) {
    const total = totals.get(date);
    const [amount] = amounts;
    // In a duplicated numbered row, a complete copy can recover a missing cell.
    // Conflicting copies (or incomplete anonymous rows) need manual review.
    if (total === null || amounts.size !== 1 || (missing && !numbered)) totals.set(date, null);
    else {
      const updated = (total ?? 0) + amount;
      totals.set(date, Number.isSafeInteger(updated) ? updated : null);
    }
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b))
    .map(([dueDate, amount]) => ({ dueDate, amount: amount !== null && amount > 0 ? amount / 100 : null }));
}

function scheduleLines(lines: PaymentLine[]): PaymentLine[] {
  const anchors = new Set<number>();
  const datesAt = new Map<number, Set<string>>();
  for (const line of lines) {
    const x = Math.round(line.origin);
    if (line.amounts.length > 0 || line.hasDateHeading || line.ordinal !== null) anchors.add(x);
    const dates = datesAt.get(x) ?? new Set<string>();
    dates.add(line.date);
    datesAt.set(x, dates);
  }
  return lines.filter((line) => {
    const x = Math.round(line.origin);
    for (let column = x - 16; column <= x + 16; column++) {
      if (anchors.has(column)) return true;
      if (!anchors.size) {
        const dates = datesAt.get(column);
        if (dates && (dates.size > 1 || !dates.has(line.date))) return true;
      }
    }
    return false;
  });
}

export function previewLoanPdfPages(pages: readonly (readonly unknown[])[]): LoanPdfPreview {
  const parsed = pages.map(readPage);
  const lines = scheduleLines(parsed.flat());
  if (!lines.length) {
    throw new Error("В PDF не найден текстовый график платежей. Сканы и фото не распознаются. Можно внести график вручную.");
  }

  const dates = [...new Set(lines.map((line) => line.date))].sort();
  const template = lines.reduce((best, line) => line.amounts.length > best.amounts.length
    || (line.amounts.length === best.amounts.length && line.headings.size > best.headings.size) ? line : best);
  const columns: LoanPdfColumn[] = [];
  const labeledTotals: string[] = [];
  let excluded = 0;
  for (const [index, column] of template.amounts.entries()) {
    const left = column.x - template.origin;
    const right = column.right - template.origin;
    const pick = (line: PaymentLine) => closest(line.amounts, (cell) => Math.min(
      Math.abs(cell.x - line.origin - left),
      Math.abs(cell.right - line.origin - right),
    ), 18);
    const labels = new Set(lines.flatMap((line) => {
      const cell = pick(line);
      const label = cell && line.headings.get(cell);
      return label ? [label] : [];
    }));
    const keys = [...labels];
    // Principal, interest, FX, and balance columns are never offered.
    if (keys.some((label) => componentHeading.test(label))) {
      excluded++;
      continue;
    }
    const rows = paymentRows(lines, pick);
    const missingCount = rows.filter((row) => row.amount === null).length;
    if (missingCount === rows.length) continue;
    const key = `column-${index + 1}`;
    const verifiedHeading = keys.find((label) => totalHeading.test(label) && !/\s(?:в|на|по|из)$/iu.test(label));
    const label = verifiedHeading ?? template.headings.get(column) ?? keys[0] ?? `Столбец ${index + 1} (заголовок не распознан)`;
    const sample = lines.map(pick).find((cell) => cell && (asCents(cell.text) ?? 0) > 0);
    if (!sample) continue;
    columns.push({ id: key, label, sampleAmount: sample.text, rows, rowCount: rows.length, missingCount });
    if (verifiedHeading) labeledTotals.push(key);
  }

  const suggestedColumnId = labeledTotals.length === 1
    && columns.find((column) => column.id === labeledTotals[0])?.missingCount === 0 ? labeledTotals[0] : null;
  const warnings: string[] = [];
  if (!columns.length) warnings.push("Даты распознаны, но надёжный столбец платежей не найден. Заполните суммы вручную.");
  else if (!suggestedColumnId) warnings.push("Сверьте с графиком банка и выберите нужный столбец или внесите суммы вручную.");
  if (columns.some((column) => column.missingCount > 0)) warnings.push("Нераспознанные суммы оставлены пустыми. Заполните их перед сохранением.");
  if (excluded) warnings.push("Столбцы с процентами, основным долгом и остатком не предлагаются как сумма платежа.");
  if (parsed.some((page) => page.length === 0) && pages.length > 1) {
    warnings.push("На некоторых страницах строки графика не найдены. Проверьте, что в списке есть все даты.");
  }
  return { columns, dates, suggestedColumnId, warnings, rowCount: dates.length };
}

export function loanScheduleDraftFromPdf(preview: LoanPdfPreview, columnId: string): LoanPdfDraftRow[] {
  if (columnId === LOAN_PDF_DATES_ONLY) return preview.dates.map((dueDate) => ({ dueDate, amount: null }));
  const selection = preview.columns.find((column) => column.id === columnId);
  if (!selection) throw new Error("Выберите столбец с суммой платежа.");
  return selection.rows.map((row) => ({ ...row }));
}

export function loanScheduleFromPdf(preview: LoanPdfPreview, columnId: string): LoanPdfRow[] {
  return loanScheduleDraftFromPdf(preview, columnId).map(({ dueDate, amount }) => {
    if (amount === null) throw new Error("Не все суммы распознаны. Заполните пропуски вручную.");
    return { dueDate, amount };
  });
}

export async function readLoanPdf(file: File): Promise<LoanPdfPreview> {
  if (file.size > 15 * 1024 * 1024) throw new Error("PDF должен весить не больше 15 МБ.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const firstBytes = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (!firstBytes.includes("%PDF-")) throw new Error("Это не PDF. Выберите PDF с банковским графиком.");

  // Both the parser and the worker ship with the application. The selected
  // document is processed in memory; no PDF bytes are uploaded anywhere.
  const [pdf, { default: WorkerConstructor }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline"),
  ]);
  const port = new WorkerConstructor();
  const worker = pdf.PDFWorker.create({ port });
  const task = pdf.getDocument({
    data: bytes, worker, isEvalSupported: false, useWasm: false, useWorkerFetch: false,
    disableFontFace: true, useSystemFonts: true, enableXfa: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 80) throw new Error("График может содержать до 80 страниц.");
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      pages.push((await page.getTextContent()).items);
      page.cleanup();
    }
    return previewLoanPdfPages(pages);
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new Error("PDF защищён паролем. Выберите копию без пароля.");
    }
    if (error instanceof Error && ["InvalidPDFException", "UnknownErrorException"].includes(error.name)) {
      throw new Error("Не удалось прочитать PDF. Проверьте файл или внесите график вручную.");
    }
    throw error;
  } finally {
    await task.destroy().catch(() => {});
    worker.destroy();
    port.terminate();
  }
}

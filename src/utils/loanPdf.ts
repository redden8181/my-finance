/// <reference types="vite/client" />

export interface LoanPdfRow {
  dueDate: string;
  amount: number;
}

export interface LoanPdfColumn {
  id: string;
  label: string;
  rowCount: number;
  rows: LoanPdfRow[];
}

export interface LoanPdfPreview {
  columns: LoanPdfColumn[];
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
      if (!/\p{L}{2}/u.test(fragment.text) || /\d|договор|за[её]мщик|сумма кредита|страница/iu.test(fragment.text)) continue;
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
  return new Map([...headings].map(([cell, words]) => [cell, words.join(" ").replace(/[*†‡]+$/u, "").trim()]));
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
    // Keep an apparent but incomplete line, so a missing amount can't silently
    // remove an installment from an otherwise valid selected column.
    if (!afterDate.length && payments.length === 0 && dateIndex === 0) return;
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
    payments.push({ date: asDate(date.text)!, ordinal, origin: date.x, amounts, headings });
    previousPaymentLine = i;
  });
  return payments;
}

function paymentRows(lines: PaymentLine[], select: (line: PaymentLine) => Cell | null): LoanPdfRow[] | null {
  const seen = new Map<string, number>();
  const totals = new Map<string, number>();
  for (const line of lines) {
    const cell = select(line);
    if (!cell) return null;
    const amount = asCents(cell.text);
    if (amount === null) return null;
    const identity = `${line.date}:${line.ordinal ?? ""}`;
    if (seen.has(identity)) {
      if (seen.get(identity) !== amount) return null;
      continue;
    }
    seen.set(identity, amount);
    const total = (totals.get(line.date) ?? 0) + amount;
    if (!Number.isSafeInteger(total)) return null;
    totals.set(line.date, total);
  }
  const rows = [...totals].filter(([, amount]) => amount > 0).sort(([a], [b]) => a.localeCompare(b))
    .map(([dueDate, amount]) => ({ dueDate, amount: amount / 100 }));
  return rows.length ? rows : null;
}

export function previewLoanPdfPages(pages: readonly (readonly unknown[])[]): LoanPdfPreview {
  const parsed = pages.map(readPage);
  const lines = parsed.flat();
  if (!lines.some((line) => line.amounts.length > 0)) {
    throw new Error("В PDF не найден текстовый график платежей. Сканы и фото не распознаются. Можно внести график вручную.");
  }

  const template = lines.reduce((best, line) => line.amounts.length > best.amounts.length
    || (line.amounts.length === best.amounts.length && line.headings.size > best.headings.size) ? line : best);
  const columns: LoanPdfColumn[] = [];
  const preferred: string[] = [];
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
    // A column known to be principal, interest, FX or balance is never offered
    // as the actual payment amount, even when it happens to be the only column.
    if (keys.some((label) => componentHeading.test(label))) {
      excluded++;
      continue;
    }
    const rows = paymentRows(lines, pick);
    if (!rows) {
      excluded++;
      continue;
    }
    const key = `column-${index + 1}`;
    const verifiedHeading = keys.find((label) => totalHeading.test(label) && !/\s(?:в|на|по|из)$/iu.test(label));
    const label = verifiedHeading ?? template.headings.get(column) ?? keys[0] ?? `Столбец ${index + 1}`;
    columns.push({ id: key, label, rows, rowCount: rows.length });
    if (verifiedHeading) preferred.push(key);
  }

  if (!columns.length) {
    throw new Error("Не удалось собрать полный столбец платежей. Проверьте даты и суммы в PDF или внесите график вручную.");
  }
  const suggestedColumnId = preferred.length === 1 ? preferred[0] : null;
  const warnings: string[] = [];
  if (!suggestedColumnId) warnings.push("Не удалось однозначно определить сумму платежа. Сверьте нужный столбец с графиком банка.");
  if (excluded) warnings.push("Столбцы с процентами, остатком долга или пропусками не предлагаются как сумма платежа.");
  if (parsed.some((page) => page.length === 0) && pages.length > 1) {
    warnings.push("На некоторых страницах строки графика не найдены. Проверьте, что в списке есть все даты.");
  }
  return { columns, suggestedColumnId, warnings, rowCount: Math.max(...columns.map((column) => column.rowCount)) };
}

export function loanScheduleFromPdf(preview: LoanPdfPreview, columnId: string): LoanPdfRow[] {
  const selection = preview.columns.find((column) => column.id === columnId);
  if (!selection) throw new Error("Выберите столбец с полной суммой платежа.");
  return selection.rows.map((row) => ({ ...row }));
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

/**
 * Client-first bank & UPI statement parser for XLSX and PDF files.
 * Raw binary files and ephemeral PDF passwords stay strictly in the browser
 * and are converted locally into normalized UTF-8 CSV lines for preview & dedupe.
 */

export interface ClientParseResult {
  fileName: string;
  sourceKind: 'csv' | 'xlsx' | 'pdf';
  csvText: string;
  notes: string[];
}

export class PdfPasswordRequiredError extends Error {
  public readonly incorrectPassword: boolean;
  constructor(incorrectPassword = false) {
    super(
      incorrectPassword
        ? 'That PDF password did not unlock the statement. Please try again.'
        : 'This bank statement PDF is password-protected. Enter your password locally to unlock it.'
    );
    this.name = 'PdfPasswordRequiredError';
    this.incorrectPassword = incorrectPassword;
  }
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value).replace(/\r?\n/g, ' ').trim();
  if (str.includes(',') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatExcelCell(cell: unknown): string {
  if (cell == null) return '';
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    const y = cell.getFullYear();
    const m = String(cell.getMonth() + 1).padStart(2, '0');
    const d = String(cell.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(cell).trim();
}

export async function parseStatementFileClientSide(
  file: File,
  options?: { pdfPassword?: string }
): Promise<ClientParseResult> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Statement exceeds the 10 MB client parsing limit.');
  }

  const lowerName = file.name.toLowerCase();

  // 1. Plain CSV
  if (lowerName.endsWith('.csv') || file.type === 'text/csv' || file.type === 'text/plain') {
    const csvText = await file.text();
    return {
      fileName: file.name,
      sourceKind: 'csv',
      csvText,
      notes: ['Parsed locally as UTF-8 CSV.'],
    };
  }

  // 2. Excel (.xlsx) — parsed 100% client-side with read-excel-file
  if (
    lowerName.endsWith('.xlsx') ||
    file.type.includes('spreadsheetml') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = await readSheet(file);
    if (!rows || rows.length < 2) {
      throw new Error('Excel sheet is empty or has no transaction rows.');
    }
    const csvLines = rows
      .map((row) => row.map((cell) => escapeCsvCell(formatExcelCell(cell))).join(','))
      .filter((line) => line.replace(/,/g, '').trim().length > 0);
    return {
      fileName: file.name,
      sourceKind: 'xlsx',
      csvText: csvLines.join('\n'),
      notes: [`Converted ${csvLines.length} Excel rows locally in your browser.`],
    };
  }

  // 3. Bank PDF (including encrypted password-protected PDFs) — parsed 100% client-side via pdfjs-dist
  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdfjsLib = await import('pdfjs-dist');
    const workerSrcModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrcModule.default;

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      password: options?.pdfPassword || undefined,
    });

    let pdfDoc: Awaited<typeof loadingTask.promise>;
    try {
      pdfDoc = await loadingTask.promise;
    } catch (err) {
      const e = err as { name?: string; code?: number };
      if (e?.name === 'PasswordException') {
        throw new PdfPasswordRequiredError(e.code === 2);
      }
      throw new Error('Could not read PDF statement. Check that it is a valid bank statement PDF.');
    }

    const maxPages = Math.min(pdfDoc.numPages, 25);
    const extractedLines: string[] = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      // Group text items by vertical Y coordinate to reconstruct table rows
      const rowBuckets = new Map<number, Array<{ x: number; text: string }>>();
      for (const rawItem of textContent.items) {
        if (!('str' in rawItem) || !rawItem.str.trim()) continue;
        const transform = rawItem.transform as number[];
        const yBucket = Math.round((transform[5] ?? 0) / 3) * 3;
        const xPos = transform[4] ?? 0;
        const bucket = rowBuckets.get(yBucket) ?? [];
        bucket.push({ x: xPos, text: rawItem.str.trim() });
        rowBuckets.set(yBucket, bucket);
      }

      const sortedY = [...rowBuckets.keys()].sort((a, b) => b - a);
      for (const y of sortedY) {
        const line = (rowBuckets.get(y) ?? [])
          .sort((a, b) => a.x - b.x)
          .map((item) => item.text)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (line) extractedLines.push(line);
      }
    }

    const rows = convertPdfLinesToCsv(extractedLines);
    if (rows.length < 2) {
      throw new Error(
        'Could not detect tabular transactions inside this PDF. Try exporting a CSV or XLSX statement from netbanking.'
      );
    }

    return {
      fileName: file.name,
      sourceKind: 'pdf',
      csvText: rows.join('\n'),
      notes: [
        `Extracted ${rows.length - 1} candidate rows from ${maxPages} PDF page(s) locally in your browser.`,
        options?.pdfPassword
          ? 'PDF password was used only in memory and never uploaded or saved.'
          : 'Raw PDF never left your device.',
      ],
    };
  }

  throw new Error('Unsupported file type. Upload a .csv, .xlsx, or .pdf bank statement.');
}

const PDF_DATE_RE = /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,-]*\d{2,4})\b/i;
const PDF_AMOUNT_RE = /\b\d{1,3}(?:,\d{2,3})*\.\d{2}\b|\b\d+\.\d{2}\b/g;

function convertPdfLinesToCsv(lines: string[]): string[] {
  const out: string[] = ['Date,Description,Debit,Credit,Reference'];
  for (const line of lines) {
    const dateMatch = PDF_DATE_RE.exec(line);
    if (!dateMatch) continue;
    const amounts = [...line.matchAll(PDF_AMOUNT_RE)].map((m) => m[0].replace(/,/g, ''));
    if (amounts.length === 0) continue;

    // Heuristic: last numeric value on a bank statement line is typically running balance when >= 2 amounts exist
    const txAmount = amounts.length >= 2 ? amounts[amounts.length - 2] : amounts[0];
    const lower = line.toLowerCase();
    const isCredit = /\b(cr|credit|deposit|refund|salary|received|credited)\b/.test(lower) && !/\b(dr|debit|withdrawal|paid|debited)\b/.test(lower);
    const utrMatch = /\b(\d{12})\b/.exec(line);
    const description = line
      .replace(dateMatch[0], '')
      .replace(PDF_AMOUNT_RE, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (description.length < 3) continue;

    out.push(
      [
        escapeCsvCell(dateMatch[0]),
        escapeCsvCell(description),
        isCredit ? '' : escapeCsvCell(txAmount),
        isCredit ? escapeCsvCell(txAmount) : '',
        escapeCsvCell(utrMatch?.[1] ?? ''),
      ].join(',')
    );
  }
  return out;
}

import crypto from 'node:crypto';
import {
  extractUtr12,
  inferCategoryFromText,
  inferRailFromText,
  isValidCalendarDate,
  parseFlexibleIndianDate,
  roundInr,
  SPENDY_CONSTRAINTS,
  toPaise,
  type PaymentRail,
  type TransactionCategory,
  type TransactionStatus,
  type TransactionType,
  type TransferKind,
} from '../utils/spendy.ts';

export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_STATEMENT_ROWS = 5000;

export type DetectedStatementFormat =
  | 'hdfc'
  | 'icici'
  | 'sbi'
  | 'axis'
  | 'kotak'
  | 'phonepe'
  | 'paytm'
  | 'generic';

export interface ParsedStatementRow {
  rowIndex: number;
  txDate: string;
  title: string;
  amountInr: number;
  amountPaise: number;
  type: TransactionType;
  category: TransactionCategory;
  upiHandle: string;
  rail: PaymentRail;
  utr: string | null;
  status: TransactionStatus;
  transferKind: TransferKind;
  externalTxnId: string;
  note: string;
  isDuplicate?: boolean;
  duplicateReason?: 'utr' | 'composite';
}

export interface StatementParseResult {
  format: DetectedStatementFormat;
  totalRowsRead: number;
  parsedRows: ParsedStatementRow[];
  skippedRows: number;
  warnings: string[];
}

export class StatementFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StatementFormatError';
  }
}

export function validateStatementPayload(params: {
  fileName: string;
  mimeType: string;
  csvText: string;
}): void {
  const byteLen = Buffer.byteLength(params.csvText, 'utf8');
  if (byteLen === 0) {
    throw new StatementFormatError('Statement file is empty.');
  }
  if (byteLen > MAX_STATEMENT_BYTES) {
    throw new StatementFormatError('Statement exceeds the 5 MB upload limit.');
  }

  const lowerName = params.fileName.toLowerCase();
  const lowerMime = params.mimeType.toLowerCase();
  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') || lowerMime.includes('spreadsheet')) {
    throw new StatementFormatError(
      'Binary Excel (.xlsx/.xls) files are not supported yet. Please export your bank statement as CSV and upload it.'
    );
  }
  if (lowerName.endsWith('.pdf') || lowerMime.includes('pdf') || params.csvText.startsWith('%PDF-')) {
    throw new StatementFormatError(
      'Encrypted or binary PDF statements cannot be parsed safely in this server tier. Export a CSV statement from your bank netbanking or UPI app.'
    );
  }
  if (params.csvText.startsWith('PK\x03\x04') || params.csvText.includes('\x00')) {
    throw new StatementFormatError('Unsupported binary file detected. Please upload a plain UTF-8 CSV file.');
  }
}

/**
 * RFC-4180 CSV parser handling BOM, CRLF/LF, and quoted fields with embedded commas/quotes.
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

interface ColumnMap {
  format: DetectedStatementFormat;
  headerRowIdx: number;
  dateIdx: number;
  narrationIdx: number;
  debitIdx: number;
  creditIdx: number;
  amountIdx: number;
  typeIdx: number;
  refIdx: number;
  statusIdx: number;
}

function normHeader(cell: string): string {
  return cell.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function detectFormatFromHeaders(joined: string): DetectedStatementFormat {
  if (joined.includes('chq ref no') && joined.includes('withdrawal amt')) return 'hdfc';
  if (joined.includes('transaction remarks') && joined.includes('withdrawal amount')) return 'icici';
  if (joined.includes('txn date') && joined.includes('ref no cheque no')) return 'sbi';
  if (joined.includes('tran date') && joined.includes('particulars')) return 'axis';
  if (joined.includes('sl no') && joined.includes('chq ref number')) return 'kotak';
  if (joined.includes('transaction id') && joined.includes('transaction details')) return 'phonepe';
  if (joined.includes('order id') || (joined.includes('wallet tx') && joined.includes('activity'))) {
    return 'paytm';
  }
  return 'generic';
}

function findColumnIndex(headers: string[], patterns: RegExp[]): number {
  for (const re of patterns) {
    const idx = headers.findIndex((h) => re.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

function detectHeaderAndColumns(matrix: string[][]): ColumnMap | null {
  const scanLimit = Math.min(matrix.length, 20);
  for (let r = 0; r < scanLimit; r += 1) {
    const normalized = matrix[r].map(normHeader);
    const joined = normalized.join(' | ');
    const dateIdx = findColumnIndex(normalized, [
      /^(txn|tran|transaction|value|post|tx)?\s*date$/,
      /\bdate\b/,
    ]);
    const narrationIdx = findColumnIndex(normalized, [
      /narration|particulars|transaction remarks|transaction details|description|merchant|details|remarks/,
    ]);
    const debitIdx = findColumnIndex(normalized, [
      /withdrawal|debit\s*amt|debit\s*amount|^debit$|\bdr\b/,
    ]);
    const creditIdx = findColumnIndex(normalized, [
      /deposit|credit\s*amt|credit\s*amount|^credit$|\bcr\b/,
    ]);
    const amountIdx = findColumnIndex(normalized, [/^amount|amount\s*inr|inr/]);
    const typeIdx = findColumnIndex(normalized, [/^(type|direction|dr\s*cr|transaction\s*type)$/]);
    const refIdx = findColumnIndex(normalized, [
      /\butr\b|\brrn\b/,
      /chq\s*ref|ref\s*no|reference/,
      /transaction\s*id|order\s*id/,
    ]);
    const statusIdx = findColumnIndex(normalized, [/^status$/]);

    const hasAmountCols = amountIdx >= 0 || debitIdx >= 0 || creditIdx >= 0;
    if (dateIdx >= 0 && narrationIdx >= 0 && hasAmountCols) {
      return {
        format: detectFormatFromHeaders(joined),
        headerRowIdx: r,
        dateIdx,
        narrationIdx,
        debitIdx,
        creditIdx,
        amountIdx,
        typeIdx,
        refIdx,
        statusIdx,
      };
    }
  }
  return null;
}

function parseAmountCell(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹,\s]|rs\.?|inr/gi, '').replace(/\(([^)]+)\)/, '-$1');
  if (!cleaned || cleaned === '-') return 0;
  const val = Number(cleaned);
  return Number.isFinite(val) ? roundInr(val) : 0;
}

function cleanMerchantTitle(raw: string): string {
  const withoutPrefixes = raw
    .replace(/^(UPI|IMPS|NEFT|RTGS|POS|ATM)[-/:\s]+/i, '')
    .replace(/\b\d{12}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const base = withoutPrefixes.split('/')[0]?.trim() || withoutPrefixes;
  const safe = (base || raw).replace(/\s+/g, ' ').trim().slice(0, SPENDY_CONSTRAINTS.TITLE_MAX);
  return safe.length >= 2 ? safe : 'Bank Transaction';
}

export function buildCompositeTxnKey(params: {
  txDate: string;
  amountPaise: number;
  type: TransactionType;
  title: string;
  utr: string | null;
}): string {
  const normalized = [
    params.txDate,
    String(params.amountPaise),
    params.type,
    params.utr ?? params.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32),
  ].join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 32);
}

export function parseBankStatementCsv(
  params: {
    fileName: string;
    mimeType: string;
    csvText: string;
  },
  userHints?: {
    upiHandles?: string[];
    bankNames?: string[];
  }
): StatementParseResult {
  validateStatementPayload(params);
  const matrix = parseCsvMatrix(params.csvText);
  if (matrix.length < 2) {
    throw new StatementFormatError('CSV must contain a header row and at least one transaction row.');
  }

  const colMap = detectHeaderAndColumns(matrix);
  if (!colMap) {
    throw new StatementFormatError(
      'Could not detect Date, Description/Narration, and Debit/Credit/Amount columns. Supported formats include HDFC, ICICI, SBI, Axis, Kotak, PhonePe, Paytm, and generic CSV.'
    );
  }

  const dataRows = matrix.slice(colMap.headerRowIdx + 1);
  if (dataRows.length > MAX_STATEMENT_ROWS) {
    throw new StatementFormatError(
      `Statement has ${dataRows.length} rows, exceeding the ${MAX_STATEMENT_ROWS}-row limit per upload.`
    );
  }

  const ownVpas = new Set(
    (userHints?.upiHandles ?? []).map((v) => v.trim().toLowerCase()).filter(Boolean)
  );
  const ownBanks = (userHints?.bankNames ?? [])
    .map((b) => b.trim().toLowerCase())
    .filter((b) => b.length >= 4);

  const parsedRows: ParsedStatementRow[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rawDate = row[colMap.dateIdx] ?? '';
    const txDate = parseFlexibleIndianDate(rawDate);
    if (!txDate || !isValidCalendarDate(txDate)) {
      skippedRows += 1;
      continue;
    }

    const narration = (row[colMap.narrationIdx] ?? '').trim();
    const refCell = colMap.refIdx >= 0 ? (row[colMap.refIdx] ?? '').trim() : '';
    const statusCell = colMap.statusIdx >= 0 ? (row[colMap.statusIdx] ?? '').toLowerCase() : '';
    const lowerAll = `${narration} ${refCell} ${statusCell}`.toLowerCase();

    let rawAmount = 0;
    let type: TransactionType = 'expense';

    if (colMap.debitIdx >= 0 || colMap.creditIdx >= 0) {
      const debitVal = Math.abs(parseAmountCell(colMap.debitIdx >= 0 ? row[colMap.debitIdx] : ''));
      const creditVal = Math.abs(
        parseAmountCell(colMap.creditIdx >= 0 ? row[colMap.creditIdx] : '')
      );
      if (debitVal > 0 && creditVal === 0) {
        rawAmount = debitVal;
        type = 'expense';
      } else if (creditVal > 0 && debitVal === 0) {
        rawAmount = creditVal;
        type = 'income';
      } else if (colMap.amountIdx >= 0) {
        const signed = parseAmountCell(row[colMap.amountIdx]);
        rawAmount = Math.abs(signed);
        type = signed > 0 ? 'income' : 'expense';
      } else {
        skippedRows += 1;
        continue;
      }
    } else {
      const signed = parseAmountCell(row[colMap.amountIdx]);
      if (signed === 0) {
        skippedRows += 1;
        continue;
      }
      const typeCell = colMap.typeIdx >= 0 ? (row[colMap.typeIdx] ?? '').toLowerCase() : '';
      rawAmount = Math.abs(signed);
      if (/\b(credit|cr|income|deposit|refund)\b/.test(typeCell)) {
        type = 'income';
      } else if (/\b(debit|dr|expense|withdrawal|paid)\b/.test(typeCell)) {
        type = 'expense';
      } else {
        type = signed > 0 ? 'income' : 'expense';
      }
    }

    if (rawAmount < SPENDY_CONSTRAINTS.AMOUNT_MIN || rawAmount > SPENDY_CONSTRAINTS.AMOUNT_MAX) {
      skippedRows += 1;
      continue;
    }

    const vpaMatch = /([a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,31})/.exec(
      narration
    );
    const upiHandle = vpaMatch && SPENDY_CONSTRAINTS.UPI_PATTERN.test(vpaMatch[1])
      ? vpaMatch[1].slice(0, SPENDY_CONSTRAINTS.UPI_MAX)
      : 'upi@bank';

    const utrCandidate = extractUtr12(`${refCell} ${narration}`);
    const utr = SPENDY_CONSTRAINTS.UTR_PATTERN.test(utrCandidate) ? utrCandidate : null;

    const isRefund = /\b(refund|refunded|reversal|reversed|chargeback)\b/.test(lowerAll);
    const isFailed = /\b(failed|declined|unsuccessful)\b/.test(lowerAll) && !isRefund;
    const isPending = /\b(pending|processing)\b/.test(lowerAll) && !isFailed && !isRefund;
    const matchesOwnVpa = upiHandle !== 'upi@bank' && ownVpas.has(upiHandle.toLowerCase());
    const isSelfKeyword =
      /\b(self\s*transfer|own\s*account|internal\s*transfer|sweep\s*in|sweep\s*out)\b/.test(lowerAll);
    const matchesOwnBank =
      isSelfKeyword ||
      (ownBanks.length > 0 &&
        /\b(transfer|neft|imps|upi)\b/.test(lowerAll) &&
        ownBanks.some((b) => lowerAll.includes(`to ${b}`) || lowerAll.includes(`from ${b}`)));

    const status: TransactionStatus = isRefund
      ? 'reversed'
      : isFailed
        ? 'failed'
        : isPending
          ? 'pending'
          : 'settled';

    const transferKind: TransferKind = isRefund
      ? 'refund'
      : matchesOwnVpa || matchesOwnBank
        ? 'self_transfer'
        : 'merchant';

    const rail = inferRailFromText(lowerAll, upiHandle);
    const resolvedType: TransactionType = isRefund ? 'expense' : type;
    const category = inferCategoryFromText(lowerAll, resolvedType);
    const title = cleanMerchantTitle(narration);
    const amountPaise = toPaise(rawAmount);
    const externalTxnId = buildCompositeTxnKey({
      txDate,
      amountPaise,
      type: resolvedType,
      title,
      utr,
    });

    parsedRows.push({
      rowIndex: i + 1,
      txDate,
      title,
      amountInr: rawAmount,
      amountPaise,
      type: resolvedType,
      category,
      upiHandle,
      rail,
      utr,
      status,
      transferKind,
      externalTxnId,
      note: narration.slice(0, 200),
    });
  }

  if (parsedRows.length === 0) {
    throw new StatementFormatError(
      'No valid transactions could be parsed from the CSV. Verify date format (DD/MM/YYYY or YYYY-MM-DD) and numeric amount columns.'
    );
  }
  if (skippedRows > 0) {
    warnings.push(`Skipped ${skippedRows} non-transaction, header, or summary row(s).`);
  }

  return {
    format: colMap.format,
    totalRowsRead: dataRows.length,
    parsedRows,
    skippedRows,
    warnings,
  };
}

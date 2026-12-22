import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompositeTxnKey,
  parseBankStatementCsv,
  parseCsvMatrix,
  StatementFormatError,
} from './statement-import.ts';

test('parseCsvMatrix handles UTF-8 BOM, CRLF, quoted commas, and escaped quotes', () => {
  const raw = '\uFEFFDate,Narration,Amount\r\n12/12/2026,"Zomato, ""Indiranagar""",480.50\r\n';
  const rows = parseCsvMatrix(raw);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][1], 'Zomato, "Indiranagar"');
  assert.equal(rows[1][2], '480.50');
});

test('parseBankStatementCsv rejects binary XLSX and PDF payloads with clear messages', () => {
  assert.throws(
    () =>
      parseBankStatementCsv({
        fileName: 'statement.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        csvText: 'PK\x03\x04binarydata',
      }),
    StatementFormatError
  );

  assert.throws(
    () =>
      parseBankStatementCsv({
        fileName: 'statement.pdf',
        mimeType: 'application/pdf',
        csvText: '%PDF-1.7 fake pdf content',
      }),
    StatementFormatError
  );
});

test('parseBankStatementCsv detects HDFC format, extracts 12-digit UTR, preserves paise, and tags refund/self-transfer', () => {
  const hdfcCsv = [
    'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
    '12/12/2026,UPI-ZOMATO-zomato@hdfcbank-412345678901-ORDER,412345678901,12/12/2026,480.75,,52000.25',
    '13/12/2026,UPI-REFUND ZOMATO-zomato@hdfcbank-412345678902,412345678902,13/12/2026,,120.25,52120.50',
    '14/12/2026,SELF TRANSFER TO SAVINGS me@okicici,412345678903,14/12/2026,5000.00,,47120.50',
  ].join('\n');

  const res = parseBankStatementCsv(
    { fileName: 'hdfc.csv', mimeType: 'text/csv', csvText: hdfcCsv },
    { upiHandles: ['me@okicici'], bankNames: ['HDFC Bank'] }
  );

  assert.equal(res.format, 'hdfc');
  assert.equal(res.parsedRows.length, 3);
  assert.equal(res.parsedRows[0].amountInr, 480.75);
  assert.equal(res.parsedRows[0].amountPaise, 48075);
  assert.equal(res.parsedRows[0].utr, '412345678901');
  assert.equal(res.parsedRows[1].transferKind, 'refund');
  assert.equal(res.parsedRows[2].transferKind, 'self_transfer');
});

test('parseBankStatementCsv detects PhonePe CSV and generates deterministic composite hash', () => {
  const phonePeCsv = [
    'Date,Transaction ID,Transaction Details,Type,Amount,UTR',
    '15/12/2026,T261215123456,Paid to Swiggy,DEBIT,310.50,498765432109',
  ].join('\n');

  const res = parseBankStatementCsv({
    fileName: 'phonepe_export.csv',
    mimeType: 'text/csv',
    csvText: phonePeCsv,
  });

  assert.equal(res.format, 'phonepe');
  assert.equal(res.parsedRows.length, 1);
  assert.equal(res.parsedRows[0].amountInr, 310.5);
  assert.equal(res.parsedRows[0].utr, '498765432109');

  const k1 = buildCompositeTxnKey({
    txDate: '2026-12-15',
    amountPaise: 31050,
    type: 'expense',
    title: 'Swiggy',
    utr: null,
  });
  const k2 = buildCompositeTxnKey({
    txDate: '2026-12-15',
    amountPaise: 31050,
    type: 'expense',
    title: 'swiggy ',
    utr: null,
  });
  assert.equal(k1, k2);
});

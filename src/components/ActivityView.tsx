import {
  ArrowLeftRight,
  BellRing,
  Check,
  ChevronDown,
  Download,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  categorizeMerchantsApi,
  commitStatementImportApi,
  fetchImportBatchesApi,
  previewStatementImportApi,
  rollbackImportBatchApi,
  type ImportPreviewResponse,
  type SpendyImportBatch,
} from '../lib/api';
import {
  PdfPasswordRequiredError,
  parseStatementFileClientSide,
} from '../lib/client-statement-parser';
import {
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  PAYMENT_RAILS,
  filterActivityTransactions,
  formatDisplayDate,
  formatInr,
  getCategoriesForActivityFilter,
  getLocalTodayIso,
  getRecurringDueStatus,
  getTransactionKind,
  transactionsToCsv,
  validateRecurringInput,
  validateTransactionInput,
  type ActivityFilterType,
  type ActivityKind,
  type PaymentRail,
  type SpendyRecurringItem,
  type SpendyTransaction,
  type TransactionCategory,
  type TransactionType,
} from '../utils/spendy';
import { CollapsibleDeleteItem } from './CollapsibleDeleteItem';
import { RupeeInput } from './RupeeInput';
import { CategoryBadge, RAIL_ACCENT_DOT } from './VisualPrimitives';

interface ActivityViewProps {
  defaultUpiHandle: string;
  transactions: SpendyTransaction[];
  recurringItems: SpendyRecurringItem[];
  selectedMonthKey: string;
  isSignedIn?: boolean;
  transactionsHasMore?: boolean;
  totalTransactionsCount?: number;
  onAddTransaction: (tx: Omit<SpendyTransaction, 'id'>) => Promise<void> | void;
  onEditTransaction: (tx: SpendyTransaction) => void;
  onDeleteTransaction: (txId: string) => Promise<void> | void;
  onAddRecurringItem: (item: Omit<SpendyRecurringItem, 'id'>) => Promise<void> | void;
  onDeleteRecurringItem: (itemId: string) => Promise<void> | void;
  onLogRecurringNow: (item: SpendyRecurringItem) => Promise<void> | void;
  onExportTransactionsCsv?: (monthKey: string) => void;
  onImportCommitted?: () => Promise<void>;
}

const ENTRY_KIND_OPTIONS: ReadonlyArray<{
  id: ActivityKind;
  label: string;
  submitLabel: string;
}> = [
  { id: 'expense', label: 'Expense', submitLabel: 'Add Expense' },
  { id: 'income', label: 'Income', submitLabel: 'Add Income' },
  { id: 'investment', label: 'Investment', submitLabel: 'Add Investment' },
];

const LEDGER_FILTER_TABS: ReadonlyArray<{
  id: ActivityFilterType;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Expenses' },
  { id: 'income', label: 'Income' },
  { id: 'investment', label: 'Investments' },
];

export function ActivityView({
  defaultUpiHandle,
  transactions,
  recurringItems,
  selectedMonthKey,
  isSignedIn = false,
  transactionsHasMore = false,
  totalTransactionsCount = 0,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onAddRecurringItem,
  onDeleteRecurringItem,
  onLogRecurringNow,
  onExportTransactionsCsv,
  onImportCommitted,
}: ActivityViewProps) {
  const [filterType, setFilterType] = useState<ActivityFilterType>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRecDeleteId, setConfirmRecDeleteId] = useState<string | null>(null);
  const [loggingRecId, setLoggingRecId] = useState<string | null>(null);

  const [entryKind, setEntryKind] = useState<ActivityKind>('expense');
  const [title, setTitle] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [category, setCategory] = useState<TransactionCategory>('Groceries');
  const [upiHandle, setUpiHandle] = useState(defaultUpiHandle);
  const [rail, setRail] = useState<PaymentRail>('GPay UPI');
  const [txDate, setTxDate] = useState(() => getLocalTodayIso());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [mobileEntryOpen, setMobileEntryOpen] = useState(false);

  const clearEntryError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };

  const [recFormOpen, setRecFormOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<TransactionCategory>('Rent & Bills');
  const [recRail, setRecRail] = useState<PaymentRail>('GPay UPI');
  const [recDueDay, setRecDueDay] = useState('5');
  const [recUpiHandle, setRecUpiHandle] = useState(defaultUpiHandle);
  const [recErrors, setRecErrors] = useState<Record<string, string>>({});
  const [recSaving, setRecSaving] = useState(false);

  // Statement import studio state (CSV / XLSX / PDF client-first)
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('statement.csv');
  const [importMimeType, setImportMimeType] = useState('text/csv');
  const [importSourceKind, setImportSourceKind] = useState<'csv_import' | 'pdf_import'>('csv_import');
  const [importCsvText, setImportCsvText] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreviewResponse | null>(null);
  const [importBatches, setImportBatches] = useState<SpendyImportBatch[]>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [importRowFilter, setImportRowFilter] = useState<'all' | 'new' | 'duplicates' | 'self' | 'refund'>('all');
  const [excludedRowIndexes, setExcludedRowIndexes] = useState<Set<number>>(new Set());
  const [batchCategory, setBatchCategory] = useState<TransactionCategory>('Food & Dining');
  const [aiConsentChecked, setAiConsentChecked] = useState(false);
  const [aiCategorizing, setAiCategorizing] = useState(false);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!confirmRecDeleteId) return;
    const t = window.setTimeout(() => setConfirmRecDeleteId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmRecDeleteId]);

  useEffect(() => {
    setUpiHandle(defaultUpiHandle);
    setRecUpiHandle(defaultUpiHandle);
  }, [defaultUpiHandle]);

  useEffect(() => {
    if (!importOpen || !isSignedIn) return;
    let active = true;
    fetchImportBatchesApi()
      .then((items) => {
        if (active) setImportBatches(items);
      })
      .catch(() => {
        if (active) setImportBatches([]);
      });
    return () => {
      active = false;
    };
  }, [importOpen, isSignedIn]);

  const applyEntryKind = (nextKind: ActivityKind) => {
    setEntryKind(nextKind);
    if (nextKind === 'income') {
      setCategory('Salary & Income');
    } else if (nextKind === 'investment') {
      setCategory('Investment Transfer');
    } else if (category === 'Salary & Income' || category === 'Investment Transfer') {
      setCategory('Groceries');
    }
  };

  const handleFilterTabChange = (nextTab: ActivityFilterType) => {
    setFilterType(nextTab);
    const allowedCategories = getCategoriesForActivityFilter(nextTab);
    if (
      filterCategory !== 'all' &&
      !allowedCategories.includes(filterCategory as TransactionCategory)
    ) {
      setFilterCategory('all');
    }

    if (!title.trim() && !amountInr.trim()) {
      const targetKind: ActivityKind =
        nextTab === 'income' ? 'income' : nextTab === 'investment' ? 'investment' : 'expense';
      applyEntryKind(targetKind);
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const submittedKind = entryKind;
    const derivedType: TransactionType = submittedKind === 'income' ? 'income' : 'expense';
    const derivedCategory: TransactionCategory =
      submittedKind === 'income'
        ? 'Salary & Income'
        : submittedKind === 'investment'
          ? 'Investment Transfer'
          : category === 'Salary & Income' || category === 'Investment Transfer'
            ? 'Groceries'
            : category;

    const result = validateTransactionInput({
      title,
      amountInr,
      type: derivedType,
      category: derivedCategory,
      upiHandle,
      rail,
      txDate,
    });
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onAddTransaction(result.sanitized);
      setTitle('');
      setAmountInr('');

      const nextFilterType: ActivityFilterType =
        filterType !== 'all' && filterType !== submittedKind ? submittedKind : filterType;
      if (nextFilterType !== filterType) {
        setFilterType(nextFilterType);
        setFilterCategory('all');
      } else if (filterCategory !== 'all' && filterCategory !== result.sanitized.category) {
        setFilterCategory('all');
      }

      if (nextFilterType === 'income') {
        applyEntryKind('income');
      } else if (nextFilterType === 'investment') {
        applyEntryKind('investment');
      } else {
        applyEntryKind('expense');
      }
    } catch {
      setErrors({ form: 'Could not add activity. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddRecurringSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const res = validateRecurringInput({
      title: recTitle,
      amountInr: recAmount,
      type: recCategory === 'Salary & Income' ? 'income' : 'expense',
      category: recCategory,
      rail: recRail,
      upiHandle: recUpiHandle,
      dueDay: recDueDay,
      lastLoggedMonth: '',
    });
    if (!res.valid) {
      setRecErrors(res.errors);
      return;
    }
    setRecErrors({});
    setRecSaving(true);
    try {
      await onAddRecurringItem(res.sanitized);
      setRecTitle('');
      setRecAmount('');
      setRecDueDay('5');
      setRecFormOpen(false);
    } catch {
      setRecErrors({ form: 'Could not save recurring reminder. Please try again.' });
    } finally {
      setRecSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (isSignedIn && onExportTransactionsCsv) {
      onExportTransactionsCsv(selectedMonthKey);
      return;
    }
    const csv = transactionsToCsv(filteredTransactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `spendy-transactions-${selectedMonthKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportFileSelect = async (file: File | null, password?: string) => {
    if (!file) return;
    setImportError('');
    setImportNotice('');
    setImportPreview(null);
    setExcludedRowIndexes(new Set());
    setImportBusy(true);
    try {
      const parsed = await parseStatementFileClientSide(file, { pdfPassword: password });
      setPendingPdfFile(null);
      setPdfPassword('');
      setImportFileName(parsed.fileName);
      setImportMimeType('text/csv');
      setImportSourceKind(parsed.sourceKind === 'pdf' ? 'pdf_import' : 'csv_import');
      setImportCsvText(parsed.csvText);
      setImportNotice(parsed.notes.join(' '));
    } catch (err) {
      if (err instanceof PdfPasswordRequiredError) {
        setPendingPdfFile(file);
        setImportError(err.message);
      } else {
        setPendingPdfFile(null);
        setImportError(err instanceof Error ? err.message : 'Could not read statement file.');
      }
    } finally {
      setImportBusy(false);
    }
  };

  const handlePreviewImport = async () => {
    if (!importCsvText.trim()) {
      setImportError('Select a CSV/XLSX/PDF file or paste CSV statement text first.');
      return;
    }
    setImportError('');
    setImportNotice('');
    setExcludedRowIndexes(new Set());
    setImportBusy(true);
    try {
      const preview = await previewStatementImportApi({
        fileName: importFileName.endsWith('.csv') ? importFileName : `${importFileName}.csv`,
        mimeType: importMimeType,
        csvText: importCsvText,
      });
      setImportPreview(preview);
      setImportRowFilter('all');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not parse statement.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview) return;
    const rowsToInsert = importPreview.rows
      .filter((r) => !r.isDuplicate && !excludedRowIndexes.has(r.rowIndex))
      .map((r) => ({
        txDate: r.txDate,
        title: r.title,
        amountInr: r.amountInr,
        type: r.type,
        category: r.category,
        upiHandle: r.upiHandle,
        rail: r.rail,
        utr: r.utr,
        status: r.status,
        transferKind: r.transferKind,
        externalTxnId: r.externalTxnId,
        note: r.note,
      }));
    if (rowsToInsert.length === 0) {
      setImportError('Select at least one non-duplicate row to import.');
      return;
    }
    setImportError('');
    setImportBusy(true);
    try {
      const res = await commitStatementImportApi({
        fileName: importFileName,
        source: importSourceKind,
        rows: rowsToInsert,
      });
      setImportNotice(
        `Imported ${res.insertedCount} new transactions (${res.skippedDuplicates} duplicates skipped).`
      );
      setImportPreview(null);
      setImportCsvText('');
      setExcludedRowIndexes(new Set());
      const batches = await fetchImportBatchesApi().catch(() => []);
      setImportBatches(batches);
      await onImportCommitted?.();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not import statement.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleSmartCategorize = async () => {
    if (!importPreview || !aiConsentChecked) return;
    const targets = importPreview.rows
      .filter((r) => !r.isDuplicate && !r.matchedByRule && !excludedRowIndexes.has(r.rowIndex))
      .slice(0, 50);
    if (targets.length === 0) {
      setImportNotice('No unmatched new rows need categorization.');
      return;
    }
    setAiCategorizing(true);
    setImportError('');
    try {
      const res = await categorizeMerchantsApi({
        consentGiven: true,
        items: targets.map((r) => ({
          rowIndex: r.rowIndex,
          merchantName: r.title,
          type: r.type,
        })),
      });
      const suggestionMap = new Map(res.suggestions.map((s) => [s.rowIndex, s.category]));
      setImportPreview((prev) =>
        prev
          ? {
              ...prev,
              rows: prev.rows.map((row) =>
                suggestionMap.has(row.rowIndex)
                  ? { ...row, category: suggestionMap.get(row.rowIndex)! }
                  : row
              ),
            }
          : prev
      );
      setImportNotice(
        `Updated ${res.suggestions.length} row(s) using stripped merchant names (${res.sanitizedCount} sent).`
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Smart categorization unavailable.');
    } finally {
      setAiCategorizing(false);
    }
  };

  const formCategories: TransactionCategory[] =
    entryKind === 'income'
      ? ['Salary & Income']
      : entryKind === 'investment'
        ? ['Investment Transfer']
        : [...EXPENSE_CATEGORIES];

  const availableFilterCategories = useMemo(
    () => getCategoriesForActivityFilter(filterType),
    [filterType]
  );

  const filteredTransactions = useMemo(
    () =>
      filterActivityTransactions(transactions, {
        filterType,
        filterCategory,
        searchQuery,
      }),
    [transactions, filterType, filterCategory, searchQuery]
  );

  const activeKindMeta =
    ENTRY_KIND_OPTIONS.find((opt) => opt.id === entryKind) ?? ENTRY_KIND_OPTIONS[0];

  const filteredTotalInr = useMemo(
    () => filteredTransactions.reduce((sum, tx) => sum + tx.amountInr, 0),
    [filteredTransactions]
  );

  return (
    <div className="space-y-6">
      {/* Inline Record UPI Entry — collapsible on mobile so transactions stay above the fold */}
      <section
        aria-label="Record UPI expense, income, or investment"
        className="glass-panel rounded-3xl p-4 sm:p-6"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 md:pb-4 md:border-b md:border-[#181310]/10 md:dark:border-white/10">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
              Log UPI Entry
            </h2>
            <button
              type="button"
              aria-expanded={mobileEntryOpen}
              onClick={() => setMobileEntryOpen((v) => !v)}
              className="md:hidden min-h-[40px] px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl glass-subpanel text-[#EA580C] dark:text-[#FB923C] active:scale-[0.97]"
            >
              {mobileEntryOpen ? (
                <>
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hide Form</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quick Log</span>
                </>
              )}
            </button>
          </div>
          <div
            role="group"
            aria-label="Entry type"
            className={`${mobileEntryOpen ? 'inline-flex' : 'hidden md:inline-flex'} flex-nowrap p-1 glass-subpanel rounded-xl self-start shrink-0`}
          >
            {ENTRY_KIND_OPTIONS.map((opt) => {
              const active = entryKind === opt.id;
              const activeStyle =
                opt.id === 'income'
                  ? 'bg-white dark:bg-white/18 text-emerald-700 dark:text-emerald-300 shadow-xs'
                  : opt.id === 'investment'
                    ? 'bg-white dark:bg-white/18 text-[#EA580C] dark:text-[#FB923C] shadow-xs'
                    : 'bg-white dark:bg-white/18 text-[#181310] dark:text-[#FAF8F5] shadow-xs';
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyEntryKind(opt.id)}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all ${
                    active ? activeStyle : 'text-[#6B5E53] dark:text-[#B8AFA6]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleAddSubmit}
          noValidate
          className={`${mobileEntryOpen ? 'grid' : 'hidden md:grid'} mt-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5`}
        >
          <div className="lg:col-span-3">
            <label htmlFor="activity-tx-title" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Merchant / Title
            </label>
            <input
              id="activity-tx-title"
              type="text"
              placeholder={
                entryKind === 'income'
                  ? 'Salary, Freelance, or Refund'
                  : entryKind === 'investment'
                    ? 'Nifty 50 SIP or Mutual Fund'
                    : 'Zomato, Dinner, or Metro'
              }
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearEntryError('title');
              }}
              className="w-full h-10 px-3 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            />
            {errors.title && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.title}</p>}
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="activity-tx-amount" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Amount (₹)
            </label>
            <RupeeInput
              id="activity-tx-amount"
              placeholder="450"
              value={amountInr}
              onChange={(val) => {
                setAmountInr(val);
                clearEntryError('amountInr');
              }}
              inputClassName="h-10 text-sm rounded-xl"
            />
            {errors.amountInr && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.amountInr}</p>
            )}
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="activity-tx-category" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Category
            </label>
            <div className="relative">
              <select
                id="activity-tx-category"
                value={
                  entryKind === 'income'
                    ? 'Salary & Income'
                    : entryKind === 'investment'
                      ? 'Investment Transfer'
                      : category
                }
                disabled={entryKind !== 'expense'}
                onChange={(e) => setCategory(e.target.value as TransactionCategory)}
                className="w-full h-10 pl-3 pr-9 text-sm glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316] disabled:opacity-80"
              >
                {formCategories.map((c) => (
                  <option
                    key={c}
                    value={c}
                    className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                  >
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="activity-tx-rail" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              UPI / Rail
            </label>
            <div className="relative">
              <select
                id="activity-tx-rail"
                value={rail}
                onChange={(e) => setRail(e.target.value as PaymentRail)}
                className="w-full h-10 pl-3 pr-9 text-sm glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              >
                {PAYMENT_RAILS.map((r) => (
                  <option
                    key={r}
                    value={r}
                    className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                  >
                    {r}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="activity-tx-date" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Date
            </label>
            <input
              id="activity-tx-date"
              type="date"
              value={txDate}
              onChange={(e) => {
                setTxDate(e.target.value);
                clearEntryError('txDate');
              }}
              className="w-full h-10 px-3 text-sm tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            />
            {errors.txDate && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.txDate}</p>}
          </div>

          <div className="sm:col-span-2 lg:col-span-6">
            <label htmlFor="activity-tx-upi" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Paid From / Merchant UPI ID
            </label>
            <input
              id="activity-tx-upi"
              type="text"
              value={upiHandle}
              onChange={(e) => {
                setUpiHandle(e.target.value);
                clearEntryError('upiHandle');
              }}
              className="w-full max-w-md h-10 px-3 text-sm font-medium glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            />
            {errors.upiHandle && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.upiHandle}</p>
            )}
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex items-end justify-end">
            <button
              type="submit"
              disabled={saving}
              className={`w-full lg:w-auto lg:min-w-[180px] min-h-[42px] px-6 text-sm font-semibold text-white rounded-xl active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-60 ${
                entryKind === 'income'
                  ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110'
                  : 'bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110'
              }`}
            >
              {saving ? 'Adding...' : activeKindMeta.submitLabel}
            </button>
          </div>
          {errors.form && (
            <p className="sm:col-span-2 lg:col-span-12 text-xs text-red-600 dark:text-red-400">
              {errors.form}
            </p>
          )}
        </form>
      </section>

      {/* Activity Ledger */}
      <section
        aria-label="Transaction history"
        className="glass-panel rounded-3xl overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-[#181310]/10 dark:border-white/10 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter ledger by transaction type"
              className="inline-flex flex-nowrap gap-1 p-1 glass-subpanel rounded-xl shrink-0"
            >
              {LEDGER_FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filterType === tab.id}
                  onClick={() => handleFilterTabChange(tab.id)}
                  className={`min-h-[40px] min-w-[44px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all ${
                    filterType === tab.id
                      ? 'bg-white dark:bg-white/18 text-[#181310] dark:text-[#FAF8F5] shadow-xs'
                      : 'text-[#6B5E53] dark:text-[#B8AFA6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filterType !== 'all' && filteredTransactions.length > 0 && (
              <span className="text-xs font-medium text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums whitespace-nowrap">
                {filteredTransactions.length}{' '}
                {filteredTransactions.length === 1 ? 'entry' : 'entries'} ·{' '}
                {filterType === 'income' ? '+' : ''}
                {formatInr(filteredTotalInr)}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search transactions"
                placeholder="Search merchant or UPI..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-56 h-10 pl-9 pr-8 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#6B5E53] dark:text-[#B8AFA6] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="relative shrink-0">
              <select
                aria-label="Filter by category"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="w-full sm:min-w-[152px] h-10 pl-3 pr-9 text-sm glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              >
                <option
                  value="all"
                  className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                >
                  All categories
                </option>
                {availableFilterCategories.map((c) => (
                  <option
                    key={c}
                    value={c}
                    className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                  >
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>

            {isSignedIn && (
              <button
                type="button"
                onClick={() => {
                  setImportOpen(true);
                  setImportError('');
                  setImportNotice('');
                }}
                className="min-h-[40px] px-3.5 glass-subpanel rounded-xl text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] hover:bg-white/80 dark:hover:bg-white/15 inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                Import Statement
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!isSignedIn && filteredTransactions.length === 0}
              className="min-h-[40px] px-3.5 glass-subpanel rounded-xl text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] hover:bg-white/80 dark:hover:bg-white/15 inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        {transactionsHasMore && (
          <div className="px-4 sm:px-6 py-2.5 bg-orange-500/8 border-b border-[#F97316]/20 text-[11px] text-[#52473E] dark:text-[#D6CEC5]">
            Showing the latest {transactions.length} of {totalTransactionsCount} transactions in this list. Analytics and CSV exports include your entire history.
          </div>
        )}

        {filteredTransactions.length === 0 ? (
          <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl glass-subpanel flex items-center justify-center text-[#EA580C] dark:text-[#FB923C]">
              <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5]">
                No matching UPI entries found
              </p>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                {searchQuery || filterType !== 'all' || filterCategory !== 'all'
                  ? 'Reset your active filters to see all recorded transactions.'
                  : 'Log your first UPI payment, salary credit, or SIP transfer above.'}
              </p>
            </div>
            {(searchQuery || filterType !== 'all' || filterCategory !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setFilterType('all');
                  setFilterCategory('all');
                  setSearchQuery('');
                }}
                className="min-h-[40px] px-4 text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl active:scale-[0.97] transition-all"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#181310]/8 dark:divide-white/10">
            {filteredTransactions.map((tx) => {
              const kind = getTransactionKind(tx);
              const isIncome = kind === 'income';
              const isInvest = kind === 'investment';
              const isConfirming = confirmDeleteId === tx.id;
              return (
                <CollapsibleDeleteItem
                  key={tx.id}
                  onDelete={() => onDeleteTransaction(tx.id)}
                >
                  {({ isDeleting, triggerDelete }) => (
                    <div className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3.5 hover:bg-white/45 dark:hover:bg-white/[0.04] transition-colors">
                      <div className="flex items-start sm:items-center justify-between gap-3 min-w-0 sm:flex-1">
                        <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                          <CategoryBadge category={tx.category} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                              {tx.title}
                            </p>
                            <p className="hidden sm:flex text-xs text-[#6B5E53] dark:text-[#A89D93] truncate mt-0.5 items-center gap-1.5">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${RAIL_ACCENT_DOT[tx.rail]}`}
                                aria-hidden="true"
                              />
                              <span>{CATEGORY_LABELS[tx.category]}</span>
                              <span aria-hidden="true">·</span>
                              <span>{tx.rail.replace(' UPI', '')}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium">{tx.upiHandle}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{formatDisplayDate(tx.txDate, true)}</span>
                              {tx.utr && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-[11px]">UTR {tx.utr.slice(-6)}</span>
                                </>
                              )}
                              {tx.status && tx.status !== 'settled' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-semibold uppercase">
                                  {tx.status}
                                </span>
                              )}
                              {tx.rail === 'Credit Card' && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                                  Credit Card
                                </span>
                              )}
                              {tx.note && tx.note.includes('Split bill:') && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74] text-[10px] font-semibold">
                                  Split
                                </span>
                              )}
                              {tx.transferKind === 'self_transfer' && (
                                <span className="px-1.5 py-0.5 rounded bg-stone-500/15 text-[#52473E] dark:text-[#D6CEC5] text-[10px] font-semibold">
                                  Self transfer
                                </span>
                              )}
                              {tx.transferKind === 'refund' && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                  Refund
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="text-right tabular-nums shrink-0 sm:pl-2">
                          <p
                            className={`text-sm font-bold ${
                              isIncome
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isInvest
                                  ? 'text-[#EA580C] dark:text-[#FB923C]'
                                  : 'text-[#181310] dark:text-[#FAF8F5]'
                            }`}
                          >
                            {isIncome ? '+' : '-'}
                            {formatInr(tx.amountInr)}
                          </p>
                          {(isIncome || isInvest) && (
                            <p
                              className={`text-[11px] font-medium ${
                                isIncome
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-[#EA580C] dark:text-[#FB923C]'
                              }`}
                            >
                              {isIncome ? 'Income' : 'SIP / Invest'}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 pl-[52px] sm:pl-0 shrink-0">
                        <p className="flex sm:hidden text-xs text-[#6B5E53] dark:text-[#A89D93] flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${RAIL_ACCENT_DOT[tx.rail]}`}
                            aria-hidden="true"
                          />
                          <span>{CATEGORY_LABELS[tx.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tx.rail.replace(' UPI', '')}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatDisplayDate(tx.txDate, true)}</span>
                        </p>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditTransaction(tx)}
                            aria-label={`Edit ${tx.title}`}
                            className="min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-[#8A7D72] hover:text-[#EA580C] dark:hover:text-[#FB923C] hover:bg-orange-500/10 transition-colors"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>

                          {isConfirming ? (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                triggerDelete();
                              }}
                              aria-label={`Confirm delete ${tx.title}`}
                              className="min-h-[38px] sm:min-h-[44px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold active:scale-[0.96] transition-all whitespace-nowrap disabled:opacity-50"
                            >
                              Confirm?
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(tx.id)}
                              aria-label={`Delete ${tx.title}`}
                              className="min-h-[38px] min-w-[38px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-[#8A7D72] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </CollapsibleDeleteItem>
              );
            })}
          </div>
        )}
      </section>

      {/* Recurring Bills & SIP Reminders Management */}
      <section
        aria-label="Recurring bills and SIP reminders"
        className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#181310]/10 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl glass-subpanel flex items-center justify-center text-[#EA580C] dark:text-[#FB923C]">
              <BellRing className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-[-0.025em] text-[#181310] dark:text-[#FAF8F5]">
                Recurring Bills & SIPs
              </h2>
              <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
                One-tap monthly reminders for rent, fiber, and SIPs ({selectedMonthKey})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRecFormOpen((prev) => !prev)}
            className="min-h-[40px] px-3.5 glass-subpanel rounded-xl text-xs font-semibold text-[#181310] dark:text-[#FAF8F5] hover:bg-white/80 dark:hover:bg-white/15 inline-flex items-center gap-1.5 transition-all"
          >
            {recFormOpen ? (
              <>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                Add Reminder
              </>
            )}
          </button>
        </div>

        {recFormOpen && (
          <form
            onSubmit={handleAddRecurringSubmit}
            noValidate
            className="glass-subpanel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
          >
            <div className="lg:col-span-2">
              <label htmlFor="rec-title" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Bill / SIP Name
              </label>
              <input
                id="rec-title"
                type="text"
                placeholder="House Rent or Nifty SIP"
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                className="w-full h-10 px-3 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              {recErrors.title && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{recErrors.title}</p>}
            </div>

            <div>
              <label htmlFor="rec-amount" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Amount (₹)
              </label>
              <RupeeInput
                id="rec-amount"
                placeholder="5000"
                value={recAmount}
                onChange={setRecAmount}
                inputClassName="h-10 text-sm rounded-xl"
              />
              {recErrors.amountInr && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{recErrors.amountInr}</p>
              )}
            </div>

            <div>
              <label htmlFor="rec-category" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Category
              </label>
              <div className="relative">
                <select
                  id="rec-category"
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value as TransactionCategory)}
                  className="w-full h-10 pl-3 pr-8 text-sm glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                >
                  {[...EXPENSE_CATEGORIES, 'Investment Transfer' as TransactionCategory].map((c) => (
                    <option
                      key={c}
                      value={c}
                      className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                    >
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rec-rail" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                UPI / Rail
              </label>
              <div className="relative">
                <select
                  id="rec-rail"
                  value={recRail}
                  onChange={(e) => setRecRail(e.target.value as PaymentRail)}
                  className="w-full h-10 pl-3 pr-8 text-sm glass-input rounded-xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                >
                  {PAYMENT_RAILS.map((r) => (
                    <option
                      key={r}
                      value={r}
                      className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                    >
                      {r}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-[#6B5E53] dark:text-[#A89D93] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rec-due-day" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Due Day (1–31)
              </label>
              <input
                id="rec-due-day"
                type="number"
                min={1}
                max={31}
                value={recDueDay}
                onChange={(e) => setRecDueDay(e.target.value)}
                className="w-full h-10 px-3 text-sm tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              {recErrors.dueDay && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{recErrors.dueDay}</p>
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label htmlFor="rec-upi" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                UPI Handle
              </label>
              <input
                id="rec-upi"
                type="text"
                value={recUpiHandle}
                onChange={(e) => setRecUpiHandle(e.target.value)}
                className="w-full h-10 px-3 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              {recErrors.upiHandle && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{recErrors.upiHandle}</p>
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={recSaving}
                className="w-full min-h-[42px] px-4 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 rounded-xl active:scale-[0.97] transition-all whitespace-nowrap disabled:opacity-60"
              >
                {recSaving ? 'Saving...' : 'Save Reminder'}
              </button>
            </div>
            {recErrors.form && (
              <p className="sm:col-span-2 lg:col-span-6 text-xs text-red-600 dark:text-red-400">
                {recErrors.form}
              </p>
            )}
          </form>
        )}

        {recurringItems.length === 0 ? (
          <div className="glass-subpanel rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[#181310] dark:text-[#FAF8F5]">
              No recurring bills or SIP reminders yet
            </p>
            <p className="text-xs text-[#6B5E53] dark:text-[#B8AFA6]">
              Add rent, broadband, or monthly SIPs above to log them in one tap each month.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recurringItems.map((item) => {
              const due = getRecurringDueStatus(item, selectedMonthKey);
              const isLogged = due.status === 'logged';
              const isConfirming = confirmRecDeleteId === item.id;
              const badgeClass =
                due.status === 'logged'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : due.status === 'overdue'
                    ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                    : due.status === 'due_today'
                      ? 'bg-orange-500/15 text-[#EA580C] dark:text-[#FDBA74]'
                      : 'bg-[#181310]/8 dark:bg-white/10 text-[#6B5E53] dark:text-[#B8AFA6]';

              return (
                <CollapsibleDeleteItem
                  key={item.id}
                  onDelete={() => onDeleteRecurringItem(item.id)}
                >
                  {({ isDeleting, triggerDelete }) => (
                    <div className="glass-subpanel rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryBadge category={item.category} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold text-[#181310] dark:text-[#FAF8F5] truncate">
                              {item.title}
                            </p>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${badgeClass}`}>
                              {due.label}
                            </span>
                          </div>
                          <p className="text-xs text-[#6B5E53] dark:text-[#A89D93] tabular-nums mt-0.5 truncate">
                            {formatInr(item.amountInr)} · {item.rail.replace(' UPI', '')} · Day {item.dueDay}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isLogged || loggingRecId === item.id}
                          onClick={async () => {
                            setLoggingRecId(item.id);
                            try {
                              await onLogRecurringNow(item);
                            } finally {
                              setLoggingRecId(null);
                            }
                          }}
                          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap ${
                            isLogged
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                              : 'bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white hover:brightness-110 active:scale-[0.97]'
                          } disabled:opacity-75`}
                        >
                          {isLogged ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Logged ✓
                            </>
                          ) : loggingRecId === item.id ? (
                            'Logging...'
                          ) : (
                            'Log Now'
                          )}
                        </button>

                        {isConfirming ? (
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => {
                              setConfirmRecDeleteId(null);
                              triggerDelete();
                            }}
                            aria-label={`Confirm delete ${item.title}`}
                            className="min-h-[40px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold active:scale-[0.96] transition-all whitespace-nowrap"
                          >
                            Confirm?
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmRecDeleteId(item.id)}
                            aria-label={`Delete reminder ${item.title}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#8A7D72] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </CollapsibleDeleteItem>
              );
            })}
          </div>
        )}
      </section>

      {importOpen && isSignedIn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-csv-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#120D0A]/65 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#FFFDF9]/95 dark:bg-[#1E1712]/95 border border-[#181310]/10 dark:border-white/15 rounded-3xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#181310]/10 dark:border-white/10 flex items-center justify-between gap-3">
              <div>
                <h2 id="import-csv-title" className="text-base font-extrabold text-[#181310] dark:text-[#FAF8F5]">
                  Import Bank / UPI Statement (CSV · XLSX · PDF)
                </h2>
                <p className="text-[11px] text-[#6B5E53] dark:text-[#B8AFA6]">
                  Client-first parsing for HDFC, ICICI, SBI, Axis, Kotak, PhonePe, and Paytm. Raw Excel/PDF files stay in your browser.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close statement import"
                onClick={() => setImportOpen(false)}
                className="w-9 h-9 flex items-center justify-center rounded-xl text-[#6B5E53] hover:bg-[#181310]/5 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  void handleImportFileSelect(e.dataTransfer.files?.[0] ?? null);
                }}
                className={`space-y-2.5 rounded-2xl border-2 border-dashed p-3.5 transition-colors ${
                  dragActive
                    ? 'border-[#F97316] bg-orange-500/10'
                    : 'border-[#181310]/15 dark:border-white/15 bg-[#FAF8F5]/40 dark:bg-white/[0.02]'
                }`}
              >
                <p className="text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5]">
                  Drag &amp; drop a <span className="font-mono">.csv</span>, <span className="font-mono">.xlsx</span>, or <span className="font-mono">.pdf</span> statement here
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx,.pdf,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => void handleImportFileSelect(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#52473E] dark:text-[#D6CEC5] file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-orange-500/15 file:text-[#EA580C] dark:file:text-[#FB923C]"
                />

                {pendingPdfFile && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Unlock &ldquo;{pendingPdfFile.name}&rdquo; locally (password is never sent to server)</span>
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        value={pdfPassword}
                        onChange={(e) => setPdfPassword(e.target.value)}
                        placeholder="Enter PDF password"
                        className="flex-1 h-9 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                      />
                      <button
                        type="button"
                        disabled={importBusy || !pdfPassword}
                        onClick={() => void handleImportFileSelect(pendingPdfFile, pdfPassword)}
                        className="h-9 px-3.5 rounded-xl bg-amber-600 text-white font-semibold disabled:opacity-50"
                      >
                        Unlock PDF
                      </button>
                    </div>
                  </div>
                )}

                <textarea
                  rows={4}
                  placeholder="Or paste CSV rows here (header + transactions)..."
                  value={importCsvText}
                  onChange={(e) => {
                    setImportCsvText(e.target.value);
                    setImportPreview(null);
                  }}
                  className="w-full p-3 glass-input rounded-2xl font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={importBusy || !importCsvText.trim()}
                    onClick={() => void handlePreviewImport()}
                    className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white font-semibold disabled:opacity-50"
                  >
                    {importBusy ? 'Checking...' : 'Preview & Deduplicate'}
                  </button>
                </div>
              </div>

              {importError && (
                <p className="font-semibold text-red-600 dark:text-red-400">{importError}</p>
              )}
              {importNotice && (
                <p className="font-semibold text-emerald-700 dark:text-emerald-300">{importNotice}</p>
              )}

              {importPreview && (() => {
                const visibleRows = importPreview.rows.filter((row) => {
                  if (importRowFilter === 'new') return !row.isDuplicate;
                  if (importRowFilter === 'duplicates') return row.isDuplicate;
                  if (importRowFilter === 'self') return row.transferKind === 'self_transfer';
                  if (importRowFilter === 'refund') return row.transferKind === 'refund';
                  return true;
                });
                const selectedInsertCount = importPreview.rows.filter(
                  (r) => !r.isDuplicate && !excludedRowIndexes.has(r.rowIndex)
                ).length;

                return (
                  <div className="glass-subpanel rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                        Format detected: {importPreview.format.toUpperCase()}
                      </p>
                      <span className="tabular-nums text-[#6B5E53] dark:text-[#B8AFA6]">
                        {importPreview.newCount} new · {importPreview.duplicateCount} duplicates · {importPreview.selfTransferCount} self · {importPreview.refundCount} refunds
                      </span>
                    </div>

                    {/* Filter chips & batch category assign */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {([
                          ['all', 'All'],
                          ['new', 'New'],
                          ['duplicates', 'Duplicates'],
                          ['self', 'Self'],
                          ['refund', 'Refunds'],
                        ] as const).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setImportRowFilter(key)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                              importRowFilter === key
                                ? 'bg-[#F97316] text-white'
                                : 'bg-[#181310]/6 dark:bg-white/8 text-[#52473E] dark:text-[#D6CEC5]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Batch category"
                          value={batchCategory}
                          onChange={(e) => setBatchCategory(e.target.value as TransactionCategory)}
                          className="h-7 px-2 text-[11px] glass-input rounded-lg"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c} className="bg-[#FAF8F5] dark:bg-[#1E1712]">{c}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const visibleIds = new Set(visibleRows.filter((r) => !r.isDuplicate).map((r) => r.rowIndex));
                            setImportPreview((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    rows: prev.rows.map((row) =>
                                      visibleIds.has(row.rowIndex) ? { ...row, category: batchCategory } : row
                                    ),
                                  }
                                : prev
                            );
                          }}
                          className="h-7 px-2.5 rounded-lg border border-[#181310]/12 dark:border-white/15 text-[11px] font-semibold"
                        >
                          Apply to visible
                        </button>
                      </div>
                    </div>

                    {/* Optional opt-in AI stripped-merchant categorization */}
                    <div className="rounded-xl border border-[#181310]/10 dark:border-white/10 bg-[#FAF8F5]/50 dark:bg-white/[0.03] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-[#52473E] dark:text-[#D6CEC5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={aiConsentChecked}
                          onChange={(e) => setAiConsentChecked(e.target.checked)}
                          className="accent-[#F97316]"
                        />
                        <span>Opt in: send stripped merchant names only (no VPAs, UTRs, or amounts) to categorize unmatched rows.</span>
                      </label>
                      <button
                        type="button"
                        disabled={!aiConsentChecked || aiCategorizing}
                        onClick={() => void handleSmartCategorize()}
                        className="h-7 px-2.5 rounded-lg bg-orange-500/15 text-[#EA580C] dark:text-[#FB923C] text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
                      >
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        <span>{aiCategorizing ? 'Tagging...' : 'Smart-Categorize'}</span>
                      </button>
                    </div>

                    {importPreview.warnings.length > 0 && (
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                        {importPreview.warnings.slice(0, 4).map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    )}

                    <div className="max-h-56 overflow-y-auto divide-y divide-[#181310]/8 dark:divide-white/10">
                      {visibleRows.slice(0, 60).map((row) => {
                        const included = !row.isDuplicate && !excludedRowIndexes.has(row.rowIndex);
                        return (
                          <div key={row.rowIndex} className="py-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                disabled={row.isDuplicate}
                                checked={included}
                                onChange={() =>
                                  setExcludedRowIndexes((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(row.rowIndex)) next.delete(row.rowIndex);
                                    else next.add(row.rowIndex);
                                    return next;
                                  })
                                }
                                aria-label={`Include ${row.title}`}
                                className="accent-[#F97316] shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                                  {row.title}
                                  {row.matchedByRule && (
                                    <span className="ml-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                      Rule
                                    </span>
                                  )}
                                  {row.isDuplicate && (
                                    <span className="ml-1.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                      Duplicate ({row.duplicateReason})
                                    </span>
                                  )}
                                </p>
                                <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93] truncate">
                                  {row.txDate} · {row.rail}
                                  {row.utr ? ` · UTR ${row.utr}` : ''}
                                </p>
                              </div>
                            </div>
                            <select
                              aria-label={`Category for ${row.title}`}
                              disabled={row.isDuplicate}
                              value={row.category}
                              onChange={(e) => {
                                const nextCat = e.target.value as TransactionCategory;
                                setImportPreview((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        rows: prev.rows.map((item) =>
                                          item.rowIndex === row.rowIndex
                                            ? { ...item, category: nextCat }
                                            : item
                                        ),
                                      }
                                    : prev
                                );
                              }}
                              className="h-7 px-1.5 text-[10px] glass-input rounded-lg max-w-[115px] shrink-0 disabled:opacity-50"
                            >
                              {([...EXPENSE_CATEGORIES, 'Salary & Income', 'Investment Transfer'] as TransactionCategory[]).map((c) => (
                                <option key={c} value={c} className="bg-[#FAF8F5] dark:bg-[#1E1712]">{c}</option>
                              ))}
                            </select>
                            <span className="font-bold tabular-nums shrink-0 w-20 text-right">
                              {row.type === 'income' ? '+' : '-'}{formatInr(row.amountInr)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={importBusy || selectedInsertCount === 0}
                      onClick={() => void handleCommitImport()}
                      className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                    >
                      {importBusy ? 'Importing...' : `Import ${selectedInsertCount} Selected Transaction(s)`}
                    </button>
                  </div>
                );
              })()}

              {importBatches.length > 0 && (
                <div className="pt-3 border-t border-[#181310]/10 dark:border-white/10 space-y-2">
                  <h3 className="font-bold text-[#181310] dark:text-[#FAF8F5]">
                    Recent Import Batches
                  </h3>
                  <div className="space-y-1.5">
                    {importBatches.map((batch) => (
                      <div
                        key={batch.id}
                        className="glass-subpanel rounded-xl px-3 py-2 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#181310] dark:text-[#FAF8F5] truncate">
                            {batch.fileName}
                          </p>
                          <p className="text-[10px] text-[#6B5E53] dark:text-[#A89D93] tabular-nums">
                            {batch.insertedCount} inserted · {batch.skippedDuplicates} skipped ·{' '}
                            {new Date(batch.createdAt).toLocaleDateString('en-IN')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await rollbackImportBatchApi(batch.id);
                              setImportBatches((prev) => prev.filter((b) => b.id !== batch.id));
                              setImportNotice(`Rolled back import batch "${batch.fileName}".`);
                              await onImportCommitted?.();
                            } catch (err) {
                              setImportError(
                                err instanceof Error ? err.message : 'Rollback failed.'
                              );
                            }
                          }}
                          className="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10"
                        >
                          Rollback
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

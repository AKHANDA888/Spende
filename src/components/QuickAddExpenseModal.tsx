import { AlertTriangle, BookmarkPlus, ChevronDown, ClipboardPaste, Sparkles, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ALL_CATEGORIES,
  CATEGORY_LABELS,
  EXPENSE_CATEGORIES,
  PAYMENT_RAILS,
  computeSplitBill,
  findPotentialDuplicates,
  formatInr,
  getLocalTodayIso,
  parseUpiAlertText,
  validateTransactionInput,
  type MerchantPreset,
  type MerchantRule,
  type PaymentRail,
  type SpendyTransaction,
  type TransactionCategory,
  type TransactionStatus,
  type TransactionType,
  type TransferKind,
} from '../utils/spendy';
import { RupeeInput } from './RupeeInput';
import { getCategoryIcon } from './VisualPrimitives';

interface QuickAddExpenseModalProps {
  isOpen: boolean;
  defaultUpiHandle: string;
  defaultTxDate?: string;
  initialAlertText?: string;
  budgetRemainingInr: number;
  daysLeftInMonth?: number;
  frequentPresets?: MerchantPreset[];
  existingTransactions?: SpendyTransaction[];
  merchantRules?: MerchantRule[];
  editingTransaction?: SpendyTransaction | null;
  onClose: () => void;
  onAddTransaction: (
    tx: Omit<SpendyTransaction, 'id'>,
    idempotencyKey?: string
  ) => Promise<void> | void;
  onUpdateTransaction?: (txId: string, tx: Omit<SpendyTransaction, 'id'>) => Promise<void> | void;
  onSaveMerchantRule?: (rule: {
    matchPattern: string;
    matchType: 'vpa' | 'merchant';
    category: TransactionCategory;
    rail: PaymentRail;
  }) => Promise<void> | void;
}

const QUICK_AMOUNTS = [20, 50, 100, 250, 500, 1000] as const;

type ModalEntryKind = 'expense' | 'income' | 'investment';

export function QuickAddExpenseModal({
  isOpen,
  defaultUpiHandle,
  defaultTxDate,
  initialAlertText = '',
  budgetRemainingInr,
  daysLeftInMonth = 15,
  frequentPresets = [],
  existingTransactions = [],
  merchantRules = [],
  editingTransaction = null,
  onClose,
  onAddTransaction,
  onUpdateTransaction,
  onSaveMerchantRule,
}: QuickAddExpenseModalProps) {
  const titleInputRef = useRef<HTMLInputElement>(null);
  const idempotencyKeyRef = useRef<string>('');
  const [title, setTitle] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [entryKind, setEntryKind] = useState<ModalEntryKind>('expense');
  const [category, setCategory] = useState<TransactionCategory>('Groceries');
  const [upiHandle, setUpiHandle] = useState(defaultUpiHandle);
  const [rail, setRail] = useState<PaymentRail>('GPay UPI');
  const [txDate, setTxDate] = useState(() => defaultTxDate ?? getLocalTodayIso());
  const [utr, setUtr] = useState('');
  const [status, setStatus] = useState<TransactionStatus>('settled');
  const [transferKind, setTransferKind] = useState<TransferKind>('merchant');
  const [note, setNote] = useState('');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitPeople, setSplitPeople] = useState(2);
  const [splitCustomShare, setSplitCustomShare] = useState('');
  const [rememberRule, setRememberRule] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [pasteSms, setPasteSms] = useState('');
  const [parseFeedback, setParseFeedback] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const isEditing = Boolean(editingTransaction);

  useEffect(() => {
    if (!isOpen) return;
    idempotencyKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    if (editingTransaction) {
      setTitle(editingTransaction.title);
      setAmountInr(String(editingTransaction.amountInr));
      if (editingTransaction.type === 'income') {
        setEntryKind('income');
      } else if (editingTransaction.category === 'Investment Transfer') {
        setEntryKind('investment');
      } else {
        setEntryKind('expense');
      }
      setCategory(editingTransaction.category);
      setUpiHandle(editingTransaction.upiHandle);
      setRail(editingTransaction.rail);
      setTxDate(editingTransaction.txDate);
      setUtr(editingTransaction.utr ?? '');
      setStatus(editingTransaction.status ?? 'settled');
      setTransferKind(editingTransaction.transferKind ?? 'merchant');
      setNote(editingTransaction.note ?? '');
      setDetailsOpen(
        Boolean(
          editingTransaction.utr ||
            editingTransaction.note ||
            (editingTransaction.status && editingTransaction.status !== 'settled') ||
            (editingTransaction.transferKind && editingTransaction.transferKind !== 'merchant')
        )
      );
      setSmsOpen(false);
      setPasteSms('');
      setParseFeedback('');
    } else {
      setTitle('');
      setAmountInr('');
      setEntryKind('expense');
      setCategory('Groceries');
      setUpiHandle(defaultUpiHandle);
      setRail('GPay UPI');
      setTxDate(defaultTxDate ?? getLocalTodayIso());
      setUtr('');
      setStatus('settled');
      setTransferKind('merchant');
      setNote('');
      setSplitEnabled(false);
      setSplitPeople(2);
      setSplitCustomShare('');
      setRememberRule(false);
      setDetailsOpen(false);
      if (initialAlertText.trim()) {
        setSmsOpen(true);
        setPasteSms(initialAlertText);
        const parsed = parseUpiAlertText(initialAlertText, merchantRules);
        if (parsed.matched) {
          if (parsed.title) setTitle(parsed.title);
          if (parsed.amountInr !== null) setAmountInr(String(parsed.amountInr));
          if (parsed.type === 'income') setEntryKind('income');
          else if (parsed.category === 'Investment Transfer') setEntryKind('investment');
          else setEntryKind('expense');
          setCategory(parsed.category);
          setRail(parsed.rail);
          if (parsed.upiHandle) setUpiHandle(parsed.upiHandle);
          if (parsed.utr) setUtr(parsed.utr);
          if (parsed.txDate) setTxDate(parsed.txDate);
          setStatus(parsed.status);
          setTransferKind(parsed.transferKind);
          if (parsed.utr || parsed.status !== 'settled' || parsed.transferKind !== 'merchant') {
            setDetailsOpen(true);
          }
          setParseFeedback(
            `Detected ${parsed.amountInr ? formatInr(parsed.amountInr) : 'entry'}${
              parsed.title ? ` at ${parsed.title}` : ''
            } via ${parsed.rail}${parsed.utr ? ` · UTR ${parsed.utr}` : ''}`
          );
        } else {
          setParseFeedback('Shared text loaded. Edit details below.');
        }
      } else {
        setSmsOpen(false);
        setPasteSms('');
        setParseFeedback('');
      }
    }
    setErrors({});
    const rafId = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, editingTransaction, defaultUpiHandle, defaultTxDate, initialAlertText]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const derivedType: TransactionType = entryKind === 'income' ? 'income' : 'expense';
  const derivedCategory: TransactionCategory =
    entryKind === 'income'
      ? 'Salary & Income'
      : entryKind === 'investment'
        ? 'Investment Transfer'
        : category === 'Salary & Income' || category === 'Investment Transfer'
          ? 'Groceries'
          : category;

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };

  const numericAmount = Number.parseFloat(amountInr);
  const parsedAmount = Number.isFinite(numericAmount) ? Math.max(0, Math.round(numericAmount * 100) / 100) : 0;
  const countsTowardBudget =
    entryKind === 'expense' &&
    status !== 'pending' &&
    status !== 'failed' &&
    transferKind !== 'self_transfer';
  const wasEditingLivingExpense =
    isEditing &&
    editingTransaction?.type === 'expense' &&
    editingTransaction?.category !== 'Investment Transfer' &&
    editingTransaction?.status !== 'pending' &&
    editingTransaction?.status !== 'failed' &&
    editingTransaction?.transferKind !== 'self_transfer';
  const projectedRemaining =
    countsTowardBudget
      ? wasEditingLivingExpense && editingTransaction
        ? budgetRemainingInr + editingTransaction.amountInr - parsedAmount
        : budgetRemainingInr - parsedAmount
      : budgetRemainingInr;
  const projectedDailyLimit =
    projectedRemaining > 0 ? Math.floor(projectedRemaining / Math.max(1, daysLeftInMonth)) : 0;
  const isOverCapAfter = countsTowardBudget && projectedRemaining < 0;

  const handleKindChange = (nextKind: ModalEntryKind) => {
    setEntryKind(nextKind);
    if (nextKind === 'income') {
      setCategory('Salary & Income');
    } else if (nextKind === 'investment') {
      setCategory('Investment Transfer');
    } else if (category === 'Salary & Income' || category === 'Investment Transfer') {
      setCategory('Groceries');
    }
    clearFieldError('category');
  };

  const handleBumpAmount = (delta: number) => {
    const parsed = Number.parseFloat(amountInr);
    const current = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    const next = Math.round((current + delta) * 100) / 100;
    setAmountInr(String(next));
    clearFieldError('amountInr');
  };

  const applyParsedAlert = (text: string) => {
    setPasteSms(text);
    const parsed = parseUpiAlertText(text, merchantRules);
    if (!parsed.matched) {
      setParseFeedback(text.trim() ? 'No UPI amount or merchant detected yet.' : '');
      return;
    }
    if (parsed.title) setTitle(parsed.title);
    if (parsed.amountInr !== null) setAmountInr(String(parsed.amountInr));
    if (parsed.type === 'income') {
      setEntryKind('income');
    } else if (parsed.category === 'Investment Transfer') {
      setEntryKind('investment');
    } else {
      setEntryKind('expense');
    }
    setCategory(parsed.category);
    setRail(parsed.rail);
    if (parsed.upiHandle) setUpiHandle(parsed.upiHandle);
    if (parsed.utr) setUtr(parsed.utr);
    if (parsed.txDate) setTxDate(parsed.txDate);
    setStatus(parsed.status);
    setTransferKind(parsed.transferKind);
    if (parsed.utr || parsed.status !== 'settled' || parsed.transferKind !== 'merchant') {
      setDetailsOpen(true);
    }
    setErrors({});
    setParseFeedback(
      `Detected ${parsed.amountInr ? formatInr(parsed.amountInr) : 'entry'}${
        parsed.title ? ` at ${parsed.title}` : ''
      } via ${parsed.rail}${parsed.utr ? ` · UTR ${parsed.utr}` : ''}`
    );
  };

  const applyPreset = (preset: MerchantPreset) => {
    setTitle(preset.title);
    setAmountInr(String(preset.amountInr));
    if (preset.type === 'income') {
      setEntryKind('income');
    } else if (preset.category === 'Investment Transfer') {
      setEntryKind('investment');
    } else {
      setEntryKind('expense');
    }
    setCategory(preset.category);
    setRail(preset.rail);
    setUpiHandle(preset.upiHandle);
    setErrors({});
  };

  const splitSummary =
    splitEnabled && entryKind === 'expense' && parsedAmount > 0
      ? computeSplitBill({
          totalPaidInr: parsedAmount,
          peopleCount: splitPeople,
          customMyShareInr: Number.parseFloat(splitCustomShare) || null,
        })
      : null;

  const duplicateMatches = useMemo(() => {
    if (!isOpen || existingTransactions.length === 0) return [];
    const effectiveAmount = splitSummary ? splitSummary.myShareInr : parsedAmount;
    if (effectiveAmount <= 0 && !utr.trim()) return [];
    return findPotentialDuplicates(
      {
        title,
        amountInr: effectiveAmount,
        txDate,
        utr: utr.trim() || null,
        type: derivedType,
        excludeId: editingTransaction?.id,
      },
      existingTransactions
    );
  }, [isOpen, existingTransactions, splitSummary, parsedAmount, title, txDate, utr, derivedType, editingTransaction?.id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const effectiveAmountStr = splitSummary ? String(splitSummary.myShareInr) : amountInr;
    const effectiveNote = splitSummary
      ? [note.trim(), splitSummary.noteLine].filter(Boolean).join(' · ').slice(0, 240)
      : note.trim();

    const validation = validateTransactionInput({
      title,
      amountInr: effectiveAmountStr,
      type: derivedType,
      category: derivedCategory,
      upiHandle,
      rail,
      txDate,
      utr: utr.trim() || null,
      status,
      transferKind,
      source: isEditing ? editingTransaction?.source ?? 'manual' : pasteSms.trim() ? 'sms_paste' : 'manual',
      note: effectiveNote,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.errors.utr || validation.errors.note) {
        setDetailsOpen(true);
      }
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      if (isEditing && editingTransaction && onUpdateTransaction) {
        await onUpdateTransaction(editingTransaction.id, validation.sanitized);
      } else {
        await onAddTransaction(validation.sanitized, idempotencyKeyRef.current || undefined);
      }
      if (rememberRule && onSaveMerchantRule) {
        const cleanVpa = validation.sanitized.upiHandle;
        const useVpa =
          Boolean(cleanVpa) &&
          cleanVpa !== 'upi@bank' &&
          cleanVpa !== defaultUpiHandle &&
          cleanVpa.includes('@');
        const pattern = useVpa ? cleanVpa : validation.sanitized.title;
        if (pattern.trim().length >= 2) {
          void Promise.resolve(
            onSaveMerchantRule({
              matchPattern: pattern.trim(),
              matchType: useVpa ? 'vpa' : 'merchant',
              category: validation.sanitized.category,
              rail: validation.sanitized.rail,
            })
          ).catch(() => {
            // Non-blocking dictionary save
          });
        }
      }
      setTitle('');
      setAmountInr('');
      setUtr('');
      setNote('');
      setSplitEnabled(false);
      setSplitPeople(2);
      setSplitCustomShare('');
      setRememberRule(false);
      setStatus('settled');
      setTransferKind('merchant');
      setPasteSms('');
      setParseFeedback('');
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Could not save entry. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const visibleExpenseCategories: TransactionCategory[] =
    entryKind === 'expense' ? EXPENSE_CATEGORIES : ALL_CATEGORIES.filter((c) => c !== 'Salary & Income');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#120D0A]/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="animate-sheet-up w-full sm:max-w-lg flex flex-col bg-[#FFFDF9]/95 dark:bg-[#1E1712]/95 backdrop-blur-xl border border-[#181310]/10 dark:border-white/15 rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] overflow-hidden">
        {/* Fixed Header */}
        <div className="shrink-0 px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b border-[#181310]/10 dark:border-white/10">
          <div
            aria-hidden="true"
            className="sm:hidden w-10 h-1.5 rounded-full bg-[#181310]/15 dark:bg-white/25 mx-auto mb-2.5"
          />
          <div className="flex items-center justify-between gap-4">
            <h2
              id="quick-add-title"
              className="text-lg font-extrabold tracking-[-0.02em] text-[#181310] dark:text-[#FAF8F5]"
            >
              {isEditing ? 'Edit Transaction' : 'Log UPI Entry'}
            </h2>
            <div className="flex items-center gap-1.5">
              {!isEditing && (
                <button
                  type="button"
                  aria-expanded={smsOpen}
                  onClick={() => setSmsOpen((v) => !v)}
                  className={`min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap ${
                    smsOpen
                      ? 'bg-orange-500/15 border-[#F97316]/40 text-[#EA580C] dark:text-[#FB923C]'
                      : 'glass-subpanel text-[#52473E] dark:text-[#D6CEC5] hover:text-[#181310] dark:hover:text-[#FAF8F5]'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Paste SMS</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close transaction modal"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#6B5E53] dark:text-[#B8AFA6] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 active:scale-[0.97]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3.5">
            {!isEditing && smsOpen && (
              <div className="p-3 rounded-2xl glass-subpanel space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="modal-upi-sms"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#181310] dark:text-[#FAF8F5]"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-[#F97316]" aria-hidden="true" />
                    <span>Paste UPI Alert / Bank SMS</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      applyParsedAlert(
                        'Paid Rs.480 to Zomato via GPay UPI (zomato@hdfcbank)'
                      )
                    }
                    className="text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] hover:underline"
                  >
                    Try sample
                  </button>
                </div>
                <input
                  id="modal-upi-sms"
                  type="text"
                  placeholder="e.g. Paid Rs.480 to Zomato via GPay (zomato@hdfcbank)"
                  value={pasteSms}
                  onChange={(e) => applyParsedAlert(e.target.value)}
                  className="w-full h-9 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {parseFeedback && (
                  <p className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{parseFeedback}</span>
                  </p>
                )}
              </div>
            )}

            <div
              role="group"
              aria-label="Entry type"
              className="grid grid-cols-3 gap-1 p-1 glass-subpanel rounded-2xl"
            >
              <button
                type="button"
                aria-pressed={entryKind === 'expense'}
                onClick={() => handleKindChange('expense')}
                className={`min-h-[38px] py-1.5 text-xs font-semibold rounded-xl transition-all active:scale-[0.97] whitespace-nowrap ${
                  entryKind === 'expense'
                    ? 'bg-white dark:bg-white/16 text-[#181310] dark:text-[#FAF8F5] shadow-xs'
                    : 'text-[#6B5E53] dark:text-[#D6CEC5]'
                }`}
              >
                UPI Expense
              </button>
              <button
                type="button"
                aria-pressed={entryKind === 'income'}
                onClick={() => handleKindChange('income')}
                className={`min-h-[38px] py-1.5 text-xs font-semibold rounded-xl transition-all active:scale-[0.97] whitespace-nowrap ${
                  entryKind === 'income'
                    ? 'bg-white dark:bg-white/16 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-[#6B5E53] dark:text-[#D6CEC5]'
                }`}
              >
                Income
              </button>
              <button
                type="button"
                aria-pressed={entryKind === 'investment'}
                onClick={() => handleKindChange('investment')}
                className={`min-h-[38px] py-1.5 text-xs font-semibold rounded-xl transition-all active:scale-[0.97] whitespace-nowrap ${
                  entryKind === 'investment'
                    ? 'bg-white dark:bg-white/16 text-[#EA580C] dark:text-[#FB923C] shadow-xs'
                    : 'text-[#6B5E53] dark:text-[#D6CEC5]'
                }`}
              >
                Investment
              </button>
            </div>

            {!isEditing && frequentPresets.length > 0 && (
              <div>
                <span className="block text-[11px] font-semibold text-[#6B5E53] dark:text-[#B8AFA6] mb-1">
                  Frequent (1-tap fill)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {frequentPresets.slice(0, 4).map((preset) => (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-xl glass-subpanel text-[#181310] dark:text-[#FAF8F5] hover:bg-orange-500/15 hover:text-[#EA580C] dark:hover:text-[#FB923C] active:scale-[0.96] transition-all whitespace-nowrap"
                    >
                      {preset.label} · {formatInr(preset.amountInr)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label
                  htmlFor="modal-tx-title"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Merchant or Description
                </label>
                <input
                  ref={titleInputRef}
                  id="modal-tx-title"
                  type="text"
                  placeholder={
                    entryKind === 'income'
                      ? 'e.g. Monthly Salary, Freelance Payout'
                      : entryKind === 'investment'
                        ? 'e.g. Nifty 50 SIP, Mutual Fund'
                        : 'e.g. Chai Point, Auto Fare, Zepto'
                  }
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    clearFieldError('title');
                  }}
                  className="w-full h-10 px-3.5 text-sm glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {errors.title && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.title}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="modal-tx-amount"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Amount (₹)
                </label>
                <RupeeInput
                  id="modal-tx-amount"
                  placeholder="125"
                  value={amountInr}
                  onChange={(val) => {
                    setAmountInr(val);
                    clearFieldError('amountInr');
                  }}
                  inputClassName="h-10 text-sm rounded-xl"
                />
                {errors.amountInr && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.amountInr}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="modal-tx-date"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Date
                </label>
                <input
                  id="modal-tx-date"
                  type="date"
                  value={txDate}
                  onChange={(e) => {
                    setTxDate(e.target.value);
                    clearFieldError('txDate');
                  }}
                  className="w-full h-10 px-3 text-sm tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {errors.txDate && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.txDate}</p>
                )}
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#6B5E53] dark:text-[#B8AFA6] mr-1">
                  Quick add:
                </span>
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleBumpAmount(amt)}
                    className="min-h-[32px] px-2.5 py-1 text-xs font-semibold tabular-nums rounded-xl glass-subpanel text-[#181310] dark:text-[#FAF8F5] hover:bg-orange-500/15 hover:text-[#EA580C] dark:hover:text-[#FB923C] active:scale-[0.95] transition-all"
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {entryKind === 'expense' && (
              <div>
                <span className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1.5">
                  Category
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {visibleExpenseCategories.map((cat) => {
                    const active = derivedCategory === cat;
                    const CatIcon = getCategoryIcon(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`min-h-[36px] px-2.5 py-1.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl border transition-all active:scale-[0.97] whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-[#F97316] to-[#EA580C] border-[#F97316]/70 text-white shadow-xs'
                            : 'glass-subpanel text-[#52473E] dark:text-[#FAF8F5] hover:bg-white/80 dark:hover:bg-white/12'
                        }`}
                      >
                        <CatIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{CATEGORY_LABELS[cat]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="modal-tx-rail"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  UPI App / Rail
                </label>
                <div className="relative">
                  <select
                    id="modal-tx-rail"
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

              <div>
                <label
                  htmlFor="modal-tx-upi"
                  className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                >
                  Paid From / Merchant UPI ID
                </label>
                <input
                  id="modal-tx-upi"
                  type="text"
                  placeholder="merchant@upi"
                  value={upiHandle}
                  onChange={(e) => {
                    setUpiHandle(e.target.value);
                    clearFieldError('upiHandle');
                  }}
                  className="w-full h-10 px-3 text-sm font-medium glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                />
                {errors.upiHandle && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.upiHandle}</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[#181310]/10 dark:border-white/10">
              <button
                type="button"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] hover:text-[#181310] dark:hover:text-[#FAF8F5]"
              >
                <span>More details (UTR, status, transfer type, note)</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {detailsOpen && (
                <div className="px-3.5 pb-3.5 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#181310]/8 dark:border-white/10">
                  <div>
                    <label
                      htmlFor="modal-tx-utr"
                      className="block text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                    >
                      UTR / RRN (12 digits, optional)
                    </label>
                    <input
                      id="modal-tx-utr"
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      placeholder="412345678901"
                      value={utr}
                      onChange={(e) => {
                        setUtr(e.target.value.replace(/\D/g, '').slice(0, 12));
                        clearFieldError('utr');
                      }}
                      className="w-full h-9 px-3 text-xs font-mono tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    />
                    {errors.utr && (
                      <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">{errors.utr}</p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="modal-tx-status"
                      className="block text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                    >
                      Settlement Status
                    </label>
                    <select
                      id="modal-tx-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                      className="w-full h-9 px-2.5 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    >
                      <option value="settled" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Settled</option>
                      <option value="pending" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Pending (excluded)</option>
                      <option value="failed" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Failed (excluded)</option>
                      <option value="reversed" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Reversed (netted)</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="modal-tx-kind"
                      className="block text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                    >
                      Transfer Kind
                    </label>
                    <select
                      id="modal-tx-kind"
                      value={transferKind}
                      onChange={(e) => setTransferKind(e.target.value as TransferKind)}
                      className="w-full h-9 px-2.5 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    >
                      <option value="merchant" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Merchant payment</option>
                      <option value="p2p" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Person-to-person (P2P)</option>
                      <option value="self_transfer" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Self transfer (excluded)</option>
                      <option value="refund" className="bg-[#FAF8F5] dark:bg-[#1E1712]">Refund / Reversal</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="modal-tx-note"
                      className="block text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1"
                    >
                      Note (optional)
                    </label>
                    <input
                      id="modal-tx-note"
                      type="text"
                      maxLength={240}
                      placeholder="Order ID or short remark"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full h-9 px-3 text-xs glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Phase 2: Split-Bill Toggle & Merchant Auto-Remember */}
            {entryKind === 'expense' && (
              <div className="rounded-2xl border border-[#181310]/10 dark:border-white/10 bg-[#FAF8F5]/60 dark:bg-white/[0.03] px-3.5 py-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={splitEnabled}
                      onChange={(e) => setSplitEnabled(e.target.checked)}
                      className="rounded accent-[#F97316]"
                    />
                    <Users className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                    <span>Split this bill</span>
                  </label>

                  {onSaveMerchantRule && (title.trim().length >= 2 || (upiHandle && upiHandle !== defaultUpiHandle && upiHandle !== 'upi@bank')) && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B5E53] dark:text-[#B8AFA6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberRule}
                        onChange={(e) => setRememberRule(e.target.checked)}
                        className="rounded accent-[#F97316]"
                      />
                      <BookmarkPlus className="w-3.5 h-3.5 text-[#EA580C] dark:text-[#FB923C]" aria-hidden="true" />
                      <span>Remember category</span>
                    </label>
                  )}
                </div>

                {splitEnabled && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#181310]/8 dark:border-white/10">
                    <div>
                      <label htmlFor="modal-split-people" className="block text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                        People (incl. you)
                      </label>
                      <input
                        id="modal-split-people"
                        type="number"
                        min={2}
                        max={20}
                        value={splitPeople}
                        onChange={(e) => setSplitPeople(Math.max(2, Math.min(20, Number(e.target.value) || 2)))}
                        className="w-full h-9 px-3 text-xs tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                      />
                    </div>
                    <div>
                      <label htmlFor="modal-split-share" className="block text-[11px] font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                        My share (₹, optional)
                      </label>
                      <input
                        id="modal-split-share"
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder={parsedAmount > 0 ? String(Math.round((parsedAmount / splitPeople) * 100) / 100) : 'Auto equal'}
                        value={splitCustomShare}
                        onChange={(e) => setSplitCustomShare(e.target.value)}
                        className="w-full h-9 px-3 text-xs tabular-nums glass-input rounded-xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                      />
                    </div>
                    {splitSummary && (
                      <p className="col-span-2 text-[11px] font-semibold text-[#EA580C] dark:text-[#FB923C] tabular-nums">
                        Logs your share {formatInr(splitSummary.myShareInr)} · {splitSummary.peopleCount - 1} {splitSummary.peopleCount - 1 === 1 ? 'friend owes' : 'friends owe'} {formatInr(splitSummary.friendsOweInr)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Phase 2: Inline Duplicate Warning Banner */}
            {duplicateMatches.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-bold">Possible duplicate detected</p>
                  <p className="text-[11px] opacity-90">
                    Looks similar to {formatInr(duplicateMatches[0].transaction.amountInr)}{' '}
                    {duplicateMatches[0].transaction.title} on {duplicateMatches[0].transaction.txDate}
                    {duplicateMatches[0].reason === 'utr' ? ' (exact UTR match)' : ''}. Save only if this is a separate payment.
                  </p>
                </div>
              </div>
            )}

            {errors.form && (
              <p className="text-xs text-red-600 dark:text-red-400">{errors.form}</p>
            )}
          </div>

          {/* Sticky Footer: always visible without scrolling */}
          <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-[#181310]/10 dark:border-white/10 bg-[#FFFDF9]/95 dark:bg-[#1E1712]/95 space-y-2.5">
            {entryKind === 'expense' && (
              <div
                data-testid="modal-live-remaining"
                className={`px-3.5 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  isOverCapAfter
                    ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <div className="min-w-0">
                  <span className="font-semibold">
                    {isOverCapAfter ? 'Over budget by' : 'Remaining budget'}
                  </span>
                  <span className="text-[11px] opacity-85 tabular-nums ml-1.5 hidden sm:inline">
                    · Safe-to-spend {formatInr(projectedDailyLimit)}/day ({daysLeftInMonth}d left)
                  </span>
                  <span className="text-[11px] opacity-85 tabular-nums block sm:hidden">
                    New safe-to-spend: {formatInr(projectedDailyLimit)}/day ({daysLeftInMonth} days left)
                  </span>
                </div>
                <span className="font-bold tabular-nums text-sm shrink-0">
                  {formatInr(Math.abs(projectedRemaining))}
                </span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-[#52473E] dark:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 rounded-xl active:scale-[0.97] whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 shadow-md shadow-orange-950/25 rounded-xl active:scale-[0.97] whitespace-nowrap disabled:opacity-60"
              >
                {submitting
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : entryKind === 'income'
                      ? 'Save Income'
                      : entryKind === 'investment'
                        ? 'Save Investment'
                        : 'Save Expense'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

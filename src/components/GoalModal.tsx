import { ChevronDown, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  GOAL_CATEGORIES,
  formatInr,
  getLocalTodayIso,
  validateGoalInput,
  type GoalCategory,
  type SpendyGoal,
} from '../utils/spendy';
import { RupeeInput } from './RupeeInput';

interface GoalModalProps {
  isOpen: boolean;
  editingGoal: SpendyGoal | null;
  onClose: () => void;
  onSaveGoal: (goal: Omit<SpendyGoal, 'id'>, existingId?: string) => Promise<void> | void;
}

function getDefaultTargetDate(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  return getLocalTodayIso(d);
}

export function GoalModal({
  isOpen,
  editingGoal,
  onClose,
  onSaveGoal,
}: GoalModalProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [targetInr, setTargetInr] = useState('');
  const [savedInr, setSavedInr] = useState('');
  const [targetDate, setTargetDate] = useState(() => getDefaultTargetDate());
  const [category, setCategory] = useState<GoalCategory>('Travel');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingGoal) {
      setName(editingGoal.name);
      setTargetInr(String(editingGoal.targetInr));
      setSavedInr(String(editingGoal.savedInr));
      setTargetDate(editingGoal.targetDate);
      setCategory(editingGoal.category);
    } else {
      setName('');
      setTargetInr('');
      setSavedInr('0');
      setTargetDate(getDefaultTargetDate());
      setCategory('Travel');
    }
    setErrors({});
    const rafId = window.requestAnimationFrame(() => nameRef.current?.focus());
    return () => window.cancelAnimationFrame(rafId);
  }, [isOpen, editingGoal]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const targetNum = Math.max(0, Math.round(Number(targetInr) || 0));
  const savedNum = Math.max(0, Math.round(Number(savedInr) || 0));
  const pct = targetNum > 0 ? Math.min(100, Math.round((savedNum / targetNum) * 100)) : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validated = validateGoalInput({
      name,
      targetInr,
      savedInr: savedInr === '' ? '0' : savedInr,
      targetDate,
      category,
    });
    if (!validated.valid) {
      setErrors(validated.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSaveGoal(validated.sanitized, editingGoal?.id);
      onClose();
    } catch {
      setErrors({ form: 'Could not save savings goal. Please try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#120D0A]/65 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="animate-sheet-up w-full sm:max-w-md bg-[#FFFDF9]/92 dark:bg-[#1E1712]/90 backdrop-blur-xl border border-[#181310]/10 dark:border-white/15 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1.5 rounded-full bg-[#181310]/15 dark:bg-white/25 mx-auto mb-3"
        />
        <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-[#181310]/10 dark:border-white/10">
          <h2 id="goal-modal-title" className="text-lg font-extrabold tracking-[-0.02em] text-[#181310] dark:text-[#FAF8F5]">
            {editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl text-[#6B5E53] dark:text-[#B8AFA6] hover:text-[#181310] dark:hover:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 active:scale-[0.97]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="goal-name" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
              Goal Name
            </label>
            <input
              ref={nameRef}
              id="goal-name"
              type="text"
              placeholder="e.g. Emergency Reserve, Japan Trip"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 text-sm glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
            />
            {errors.name && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="goal-target" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Target Amount (₹)
              </label>
              <RupeeInput
                id="goal-target"
                placeholder="120000"
                value={targetInr}
                onChange={setTargetInr}
                inputClassName="h-11 text-sm rounded-2xl"
              />
              {errors.targetInr && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.targetInr}</p>}
            </div>

            <div>
              <label htmlFor="goal-saved" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Saved So Far (₹)
              </label>
              <RupeeInput
                id="goal-saved"
                placeholder="25000"
                value={savedInr}
                onChange={setSavedInr}
                inputClassName="h-11 text-sm rounded-2xl"
              />
              {errors.savedInr && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.savedInr}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="goal-category" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Goal Type
              </label>
              <div className="relative">
                <select
                  id="goal-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GoalCategory)}
                  className="w-full h-11 pl-3.5 pr-9 text-sm glass-input rounded-2xl appearance-none focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                >
                  {GOAL_CATEGORIES.map((cat) => (
                    <option
                      key={cat}
                      value={cat}
                      className="bg-[#FAF8F5] dark:bg-[#1E1712] text-[#181310] dark:text-[#FAF8F5]"
                    >
                      {cat}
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
              <label htmlFor="goal-date" className="block text-xs font-semibold text-[#52473E] dark:text-[#D6CEC5] mb-1">
                Target Date
              </label>
              <input
                id="goal-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full h-11 px-3.5 text-sm tabular-nums glass-input rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#F97316]"
              />
              {errors.targetDate && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.targetDate}</p>}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl glass-subpanel space-y-2">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-semibold text-[#52473E] dark:text-[#D6CEC5]">
                Progress Preview
              </span>
              <span className="font-bold text-[#EA580C] dark:text-[#FB923C]">
                {pct}% · {formatInr(Math.max(0, targetNum - savedNum))} to go
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#181310]/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#FB923C] transition-all duration-300"
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
          </div>

          {errors.form && <p className="text-xs text-red-600 dark:text-red-400">{errors.form}</p>}

          <div className="pt-3 border-t border-[#181310]/10 dark:border-white/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-[#52473E] dark:text-[#FAF8F5] hover:bg-[#181310]/5 dark:hover:bg-white/10 rounded-2xl active:scale-[0.97]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:brightness-110 border border-white/20 shadow-md shadow-orange-950/25 rounded-2xl active:scale-[0.97] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingGoal ? 'Update Goal' : 'Create Goal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

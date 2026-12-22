import { useId, type ChangeEvent } from 'react';
import { formatInr } from '../utils/spendy';

interface RupeeInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  inputClassName?: string;
  wrapperClassName?: string;
  showPreview?: boolean;
  previewMin?: number;
  previewPrefix?: string;
}

export function RupeeInput({
  id,
  value,
  onChange,
  placeholder,
  ariaLabel,
  inputClassName = 'h-11 px-3.5 text-sm',
  wrapperClassName = '',
  showPreview = true,
  previewMin = 1000,
  previewPrefix = '',
}: RupeeInputProps) {
  const hintId = useId();
  const parsedVal = Number(value);
  const numericVal = Number.isFinite(parsedVal) ? Math.max(0, parsedVal) : 0;
  const shouldShowPreview = showPreview && value.trim() !== '' && Number.isFinite(parsedVal) && numericVal >= previewMin;

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.replace(/[^\d.]/g, '');
    const dotIndex = cleaned.indexOf('.');
    if (dotIndex === -1) {
      onChange(cleaned);
      return;
    }
    const intPart = cleaned.slice(0, dotIndex);
    const fracPart = cleaned.slice(dotIndex + 1).replace(/\./g, '').slice(0, 2);
    onChange(`${intPart}.${fracPart}`);
  };

  return (
    <div className={wrapperClassName}>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10 text-xs font-bold text-[#6B5E53] dark:text-[#A89D93] select-none"
        >
          ₹
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          aria-label={ariaLabel}
          aria-describedby={shouldShowPreview ? hintId : undefined}
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          className={`w-full pl-7 pr-3 font-semibold tabular-nums text-[#181310] dark:text-[#FAF8F5] glass-input focus:outline-none focus:ring-2 focus:ring-[#F97316] ${inputClassName}`}
        />
      </div>
      {shouldShowPreview && (
        <p
          id={hintId}
          className="mt-1 text-[11px] font-medium text-[#6B5E53] dark:text-[#B8AFA6] tabular-nums"
        >
          {previewPrefix}
          {formatInr(numericVal)}
        </p>
      )}
    </div>
  );
}

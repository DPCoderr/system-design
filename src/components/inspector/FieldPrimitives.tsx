import { useId } from 'react';

const BASE_INPUT_CLASS =
  'w-full rounded-md border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-secondary/60 focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  mono?: boolean;
}

export function TextField({
  label,
  value,
  onChange,
  disabled,
  placeholder,
  maxLength,
  mono,
}: TextFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-[11px] font-medium text-text-secondary">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        className={`${BASE_INPUT_CLASS} ${mono ? 'font-mono' : ''}`}
      />
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  unit?: string;
  disabled?: boolean;
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  integer,
  unit,
  disabled,
}: NumberFieldProps) {
  const id = useId();

  const handleChange = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return;
    }
    let next = integer ? Math.round(parsed) : parsed;
    if (min !== undefined) {
      next = Math.max(min, next);
    }
    if (max !== undefined) {
      next = Math.min(max, next);
    }
    onChange(next);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-medium text-text-secondary">
          {label}
        </label>
        {unit && <span className="font-mono text-[10px] text-text-secondary">{unit}</span>}
      </div>
      <input
        id={id}
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => handleChange(e.target.value)}
        className={`${BASE_INPUT_CLASS} font-mono`}
      />
    </div>
  );
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: SelectFieldProps<T>) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-[11px] font-medium text-text-secondary">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const matched = options.find((opt) => opt.value === e.target.value);
          if (matched) {
            onChange(matched.value);
          }
        }}
        className={BASE_INPUT_CLASS}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-surface text-text-primary">
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

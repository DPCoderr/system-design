import { useId } from 'react';

interface PercentFieldProps {
  label: string;
  value: number; // stored as 0..1
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function PercentField({ label, value, onChange, disabled }: PercentFieldProps) {
  const id = useId();
  const pct = Math.round(value * 100);

  const handlePctChange = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return;
    }
    const clamped = Math.max(0, Math.min(100, parsed));
    onChange(Number((clamped / 100).toFixed(4)));
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-medium text-text-secondary">
          {label}
        </label>
        <span className="font-mono text-[11px] text-text-primary">{pct}%</span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          disabled={disabled}
          aria-label={`${label} slider`}
          onChange={(e) => handlePctChange(e.target.value)}
          className="h-1.5 flex-1 cursor-pointer accent-accent-blue disabled:cursor-not-allowed disabled:opacity-60"
        />
        <input
          id={id}
          type="number"
          min={0}
          max={100}
          step={1}
          value={pct}
          disabled={disabled}
          onChange={(e) => handlePctChange(e.target.value)}
          className="w-16 rounded-md border border-border-subtle bg-canvas px-2 py-1 font-mono text-xs text-text-primary focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
    </div>
  );
}

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function SliderField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}: SliderFieldProps) {
  const id = useId();

  const handleChange = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    onChange(Number(clamped.toFixed(2)));
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-medium text-text-secondary">
          {label}
        </label>
        <span className="font-mono text-[11px] text-text-primary">{value.toFixed(1)}x</span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={`${label} slider`}
          onChange={(e) => handleChange(e.target.value)}
          className="h-1.5 flex-1 cursor-pointer accent-accent-blue disabled:cursor-not-allowed disabled:opacity-60"
        />
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          className="w-16 rounded-md border border-border-subtle bg-canvas px-2 py-1 font-mono text-xs text-text-primary focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />
      </div>
    </div>
  );
}

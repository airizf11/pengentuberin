import type { ReactNode } from 'react';

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-t border-white/10 pt-3 first:border-0 first:pt-0">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wide text-white/60 uppercase">{title}</h2>
        {right}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  hint?: string;
  accent?: string;
  onChange: (v: number) => void;
}) {
  const { label, value, min, max, step, unit, hint, accent, onChange } = props;
  return (
    <label className="block" title={hint}>
      <div className="flex justify-between text-[13px]">
        <span className="flex items-center gap-1.5">
          {accent && <span className="inline-block h-2.5 w-1 rounded-sm" style={{ background: accent }} />}
          {label}
        </span>
        <span className="text-white/60 tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        className="mt-1 w-full accent-rose-500"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function Toggle({ checked, onChange, label, ariaLabel }: { checked: boolean; onChange: (v: boolean) => void; label?: string; ariaLabel?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13px]">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? label}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? 'bg-rose-500' : 'bg-white/20'}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
      {label && <span>{label}</span>}
    </label>
  );
}

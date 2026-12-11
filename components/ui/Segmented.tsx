"use client";

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  disabled?: boolean;
};

export function Segmented<T extends string>({ label, value, options, onChange, disabled }: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="kaca flex gap-1 p-1"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`min-h-11 flex-1 rounded-xl px-3 text-sm font-medium transition-colors ${
              active
                ? "bg-[var(--color-sinar)] text-[#1a0b06]"
                : "bg-transparent text-[var(--color-teks-dim)] hover:bg-white/10 hover:text-[var(--color-teks)]"
            } disabled:opacity-40`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

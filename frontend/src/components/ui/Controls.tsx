import {
  forwardRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import clsx from 'clsx';
import styles from './Controls.module.css';

export const Checkbox = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }
>(function Checkbox({ label, className, ...input }, ref) {
  return (
    <label className={clsx(styles.check, className)}>
      <input ref={ref} type="checkbox" {...input} />
      <span className={styles.box} aria-hidden="true">
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12.5 10 17 19 7" />
        </svg>
      </span>
      <span>{label}</span>
    </label>
  );
});

export const RadioCard = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
    title: ReactNode;
    description?: ReactNode;
  }
>(function RadioCard({ title, description, className, ...input }, ref) {
  return (
    <label className={clsx(styles.radio, className)}>
      <input ref={ref} type="radio" {...input} />
      <span className={styles.dot} aria-hidden="true" />
      <span>
        <span className={styles.radioTitle}>{title}</span>
        {description && <span className={styles.radioDesc}>{description}</span>}
      </span>
    </label>
  );
});

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'> {
  /** Accessible name; render a visible label elsewhere and pass it here or via aria-labelledby. */
  label?: string;
}

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { label, className, ...input },
  ref,
) {
  return (
    <label className={clsx(styles.switch, className)}>
      <input ref={ref} type="checkbox" role="switch" aria-label={label} {...input} />
      <span className={styles.track} aria-hidden="true" />
    </label>
  );
});

export function ProgressBar({
  value,
  label,
  onDark,
  thin,
  className,
}: {
  value: number;
  label: string;
  onDark?: boolean;
  thin?: boolean;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={clsx(styles.progress, onDark && styles.onDark, thin && styles.thin, className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <span className={styles.progressFill} style={{ width: `${pct}%` }} />
    </div>
  );
}

export interface SliderProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'disabled'
> {
  label: string;
  disabled?: boolean;
  valueText?: string;
}

export const Slider = forwardRef<HTMLInputElement, SliderProps>(function Slider(
  { label, disabled, valueText, className, value, min = 0, max = 100, onChange, ...rest },
  ref,
) {
  const fill = ((Number(value) - Number(min)) / (Number(max) - Number(min))) * 100;
  return (
    <input
      ref={ref}
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      className={clsx(styles.slider, className)}
      style={{ '--_fill': `${fill}%` } as CSSProperties}
      value={value}
      min={min}
      max={max}
      onChange={(event) => {
        if (!disabled) onChange?.(event);
      }}
      {...rest}
    />
  );
});

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> {
  size?: 'sm' | 'md';
  pill?: boolean;
  active?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}

export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  {
    size = 'md',
    pill,
    active,
    disabled,
    icon,
    className,
    children,
    onClick,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={clsx(
        styles.chip,
        size === 'sm' && styles.chipSm,
        pill && styles.chipPill,
        active && styles.active,
        className,
      )}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        if (disabled) return;
        onClick?.(event);
      }}
      {...rest}
    >
      {icon && (
        <span aria-hidden="true" style={{ display: 'inline-flex' }}>
          {icon}
        </span>
      )}
      {children}
    </button>
  );
});

export function StaticChip({
  children,
  className,
  size = 'md',
  pill,
  icon,
}: {
  children: ReactNode;
  className?: string;
  size?: 'sm' | 'md';
  pill?: boolean;
  icon?: ReactNode;
}) {
  return (
    <span
      className={clsx(
        styles.chip,
        size === 'sm' && styles.chipSm,
        pill && styles.chipPill,
        className,
      )}
    >
      {icon && (
        <span aria-hidden="true" style={{ display: 'inline-flex' }}>
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}

export function Badge({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'brand' | 'muted' | 'dark';
  className?: string;
}) {
  return (
    <span
      className={clsx(
        styles.badge,
        tone === 'brand' && styles.badgeBrand,
        tone === 'muted' && styles.badgeMuted,
        tone === 'dark' && styles.badgeDark,
        className,
      )}
    >
      {children}
    </span>
  );
}

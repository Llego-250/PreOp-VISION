import { useId, type ReactNode } from 'react';
import clsx from 'clsx';
import { AlertTriangle, Info, RotateCw, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import styles from './Feedback.module.css';

/**
 * Wraps a control and exposes an explanation on hover and keyboard focus.
 * The reason is also linked through aria-describedby so screen readers announce it (FR-034).
 */
export function Tooltip({
  content,
  children,
  placement = 'top',
  className,
}: {
  content: ReactNode;
  children: (describedBy: string | undefined) => ReactNode;
  placement?: 'top' | 'bottom';
  className?: string;
}) {
  const id = useId();
  if (!content) return <>{children(undefined)}</>;
  return (
    <span className={clsx(styles.tipWrap, className)}>
      {children(id)}
      <span
        id={id}
        role="tooltip"
        className={clsx(styles.tip, placement === 'bottom' && styles.tipBottom)}
      >
        {content}
      </span>
    </span>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

/** Single-choice pill group (filters, view switches). Uses aria-pressed buttons inside a labelled group. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={clsx(styles.segmented, className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={styles.segment}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const segmentedClasses = { group: styles.segmented, item: styles.segment };

export function Notice({
  children,
  tone = 'shield',
  inset,
  className,
}: {
  children: ReactNode;
  tone?: 'shield' | 'info' | 'warn';
  inset?: boolean;
  className?: string;
}) {
  const Icon = tone === 'shield' ? ShieldAlert : tone === 'warn' ? AlertTriangle : Info;
  return (
    <div
      className={clsx(
        styles.notice,
        inset && styles.noticeInset,
        tone === 'warn' && styles.noticeWarn,
        className,
      )}
    >
      <Icon size={16} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Skeleton({
  width = '100%',
  height = 14,
  className,
}: {
  width?: number | string;
  height?: number | string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={clsx(styles.skeleton, className)}
      style={{ display: 'block', width, height }}
    />
  );
}

export function Spinner({ label }: { label: string }) {
  return <span role="status" aria-label={label} className={styles.spinner} />;
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.state}>
      {icon && (
        <span className={styles.stateIcon} aria-hidden="true">
          {icon}
        </span>
      )}
      <p className={styles.stateTitle}>{title}</p>
      {children && <div>{children}</div>}
      {action}
    </div>
  );
}

export function ErrorState({ title, onRetry }: { title?: ReactNode; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.state} role="alert">
      <span className={styles.stateIcon} aria-hidden="true">
        <AlertTriangle size={20} />
      </span>
      <p className={styles.stateTitle}>{title ?? t('errors.generic')}</p>
      {onRetry && (
        <Button size="sm" iconLeft={<RotateCw size={14} />} onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      )}
    </div>
  );
}

export function Avatar({ initials, size = 'md' }: { initials: string; size?: 'md' | 'lg' }) {
  return (
    <span className={clsx(styles.avatar, size === 'lg' && styles.avatarLg)} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx(styles.eyebrow, className)}>{children}</span>;
}

/** Two-weight page title used across the app: light lead + bold emphasis ("Search & **library**"). */
export function PageTitle({
  light,
  strong,
  lead,
  as: Heading = 'h1',
  id,
}: {
  light: ReactNode;
  strong: ReactNode;
  lead?: ReactNode;
  as?: 'h1' | 'h2';
  id?: string;
}) {
  return (
    <div>
      <Heading id={id} className={styles.pageTitle}>
        {light} <strong>{strong}</strong>
      </Heading>
      {lead && <p className={styles.lead}>{lead}</p>}
    </div>
  );
}

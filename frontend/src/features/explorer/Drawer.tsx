import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui';
import { useMediaQuery } from '@/lib/hooks';
import styles from './Explorer.module.css';

/**
 * Side panel that is inline on wide screens and an off-canvas drawer below the
 * breakpoint (SRS §4.3). Escape closes; focus moves in on open and returns on close.
 */
export function PanelOrDrawer({
  id,
  open,
  onClose,
  side,
  label,
  children,
  className,
  wideQuery = '(min-width: 1280px)',
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  side: 'left' | 'right';
  label: string;
  children: ReactNode;
  className?: string;
  wideQuery?: string;
}) {
  const { t } = useTranslation();
  const wide = useMediaQuery(wideQuery);
  const ref = useRef<HTMLElement>(null);
  const returnTo = useRef<Element | null>(null);

  useEffect(() => {
    if (wide || !open) return;
    returnTo.current = document.activeElement;
    ref.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      (returnTo.current as HTMLElement | null)?.focus?.();
    };
  }, [wide, open, onClose]);

  if (wide) {
    return (
      <aside id={id} aria-label={label} className={className}>
        {children}
      </aside>
    );
  }
  return (
    <>
      {open && <div className={styles.backdrop} onClick={onClose} aria-hidden="true" />}
      <aside
        id={id}
        ref={ref}
        tabIndex={-1}
        aria-label={label}
        className={clsx(
          styles.drawer,
          side === 'left' ? styles.drawerLeft : styles.drawerRight,
          open && styles.drawerOpen,
          className,
        )}
        hidden={!open}
        role="dialog"
        aria-modal="true"
      >
        <div className={styles.drawerClose}>
          <IconButton
            size="sm"
            label={t('actions.close')}
            icon={<X size={16} />}
            onClick={onClose}
          />
        </div>
        {children}
      </aside>
    </>
  );
}

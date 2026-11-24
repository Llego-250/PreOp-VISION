import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';
import styles from './IconButton.module.css';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'disabled' | 'aria-label'
> {
  /** Required: icon-only controls need an accessible name. */
  label: string;
  icon: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'raised' | 'flat';
  disabled?: boolean;
  pressed?: boolean;
  badge?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    icon,
    size = 'md',
    variant = 'raised',
    disabled,
    pressed,
    badge,
    className,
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
      aria-label={label}
      title={rest.title ?? label}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      className={clsx(
        styles.iconButton,
        size !== 'md' && styles[size],
        variant === 'flat' && styles.flat,
        className,
      )}
      onClick={(event) => {
        if (disabled) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      {...rest}
    >
      {icon}
      {badge && <span className={styles.badge} aria-hidden="true" />}
    </button>
  );
});

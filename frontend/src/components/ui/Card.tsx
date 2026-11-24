import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';
import styles from './Card.module.css';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  variant?: 'raised' | 'inset' | 'dark' | 'flat';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function Card({
  as: Component = 'div',
  variant = 'raised',
  padding = 'lg',
  className,
  ...rest
}: CardProps) {
  return (
    <Component
      className={clsx(
        styles.card,
        variant !== 'raised' && styles[variant],
        styles[`pad-${padding}`],
        className,
      )}
      {...rest}
    />
  );
}

export function CardHeader({
  title,
  action,
  titleId,
  as: Heading = 'h2',
}: {
  title: ReactNode;
  action?: ReactNode;
  titleId?: string;
  as?: 'h2' | 'h3';
}) {
  return (
    <div className={styles.header}>
      <Heading id={titleId} className={styles.title}>
        {title}
      </Heading>
      {action}
    </div>
  );
}

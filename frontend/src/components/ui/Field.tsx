import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import clsx from 'clsx';
import styles from './Field.module.css';

interface FieldChrome {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  labelAction?: ReactNode;
  hideLabel?: boolean;
  className?: string;
}

function useFieldIds(id?: string) {
  const generated = useId();
  const fieldId = id ?? generated;
  return { fieldId, hintId: `${fieldId}-hint`, errorId: `${fieldId}-error` };
}

function Chrome({
  label,
  hint,
  error,
  labelAction,
  hideLabel,
  className,
  fieldId,
  hintId,
  errorId,
  children,
}: FieldChrome & ReturnType<typeof useFieldIds> & { children: ReactNode }) {
  return (
    <div className={clsx(styles.field, className)}>
      <div className={clsx(styles.labelRow, hideLabel && 'visually-hidden')}>
        <label htmlFor={fieldId} className={styles.label}>
          {label}
        </label>
        {labelAction}
      </div>
      {children}
      {hint && !error && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const describedBy = (
  hint: ReactNode,
  error: string | null | undefined,
  ids: ReturnType<typeof useFieldIds>,
) =>
  [error ? ids.errorId : null, hint && !error ? ids.hintId : null].filter(Boolean).join(' ') ||
  undefined;

export interface TextFieldProps
  extends FieldChrome, Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  leadingIcon?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, labelAction, hideLabel, className, leadingIcon, id, ...input },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Chrome {...{ label, hint, error, labelAction, hideLabel, className }} {...ids}>
      <div className={leadingIcon ? styles.withIcon : undefined}>
        {leadingIcon && (
          <span className={styles.leadingIcon} aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          id={ids.fieldId}
          className={styles.control}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(hint, error, ids)}
          {...input}
        />
      </div>
    </Chrome>
  );
});

export interface TextAreaProps
  extends FieldChrome, Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> {}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hint, error, labelAction, hideLabel, className, id, ...input },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Chrome {...{ label, hint, error, labelAction, hideLabel, className }} {...ids}>
      <textarea
        ref={ref}
        id={ids.fieldId}
        className={styles.control}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy(hint, error, ids)}
        {...input}
      />
    </Chrome>
  );
});

export interface SelectFieldProps
  extends FieldChrome, Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'> {
  options: { value: string; label: string }[];
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, hint, error, labelAction, hideLabel, className, id, options, ...select },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Chrome {...{ label, hint, error, labelAction, hideLabel, className }} {...ids}>
      <select
        ref={ref}
        id={ids.fieldId}
        className={styles.control}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy(hint, error, ids)}
        {...select}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Chrome>
  );
});

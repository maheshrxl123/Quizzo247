import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

interface FieldWrapperProps {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
  required?: boolean;
}

function FieldLabel({ id, label, required }: Pick<FieldWrapperProps, 'id' | 'label' | 'required'>) {
  return (
    <label
      htmlFor={id}
      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
    >
      {label}
      {required && (
        <span className="ml-0.5 text-rose-500" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

function FieldMessages({
  helperId,
  errorId,
  helperText,
  error,
}: {
  helperId: string;
  errorId: string;
  helperText?: string;
  error?: string;
}) {
  if (error) {
    return (
      <p id={errorId} role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
        {error}
      </p>
    );
  }
  if (helperText) {
    return (
      <p id={helperId} className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {helperText}
      </p>
    );
  }
  return null;
}

const CONTROL_BASE =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-950 dark:text-slate-50 dark:placeholder:text-slate-500';
const CONTROL_OK =
  'border-slate-300 focus:border-brand-500 focus:ring-brand-500/20 dark:border-slate-700 dark:focus:border-brand-400';
const CONTROL_ERR =
  'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20 dark:border-rose-500';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, error, id: idProp, required, className = '', ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  return (
    <div>
      <FieldLabel id={id} label={label} required={required} />
      <input
        ref={ref}
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`${CONTROL_BASE} ${error ? CONTROL_ERR : CONTROL_OK} ${className}`}
        {...rest}
      />
      <FieldMessages helperId={helperId} errorId={errorId} helperText={helperText} error={error} />
    </div>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, helperText, error, id: idProp, required, className = '', ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  return (
    <div>
      <FieldLabel id={id} label={label} required={required} />
      <textarea
        ref={ref}
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`${CONTROL_BASE} ${error ? CONTROL_ERR : CONTROL_OK} ${className}`}
        {...rest}
      />
      <FieldMessages helperId={helperId} errorId={errorId} helperText={helperText} error={error} />
    </div>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, helperText, error, id: idProp, required, className = '', children, ...rest },
  ref,
) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  return (
    <div>
      <FieldLabel id={id} label={label} required={required} />
      <select
        ref={ref}
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`${CONTROL_BASE} ${error ? CONTROL_ERR : CONTROL_OK} ${className}`}
        {...rest}
      >
        {children}
      </select>
      <FieldMessages helperId={helperId} errorId={errorId} helperText={helperText} error={error} />
    </div>
  );
});

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  rightAdornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, rightAdornment, id, className = '', 'aria-describedby': ariaDescribedBy, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = error
    ? errorId
    : hint
      ? hintId
      : ariaDescribedBy;

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-slate-300">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`w-full h-9 rounded-lg border bg-slate-950/80 px-3 text-sm text-slate-100 placeholder:text-slate-500 transition-colors ${
            error
              ? 'border-rose-500/80 focus:border-rose-400'
              : 'border-slate-700 hover:border-slate-600 focus:border-sky-400'
          } ${rightAdornment ? 'pr-12' : ''} disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
          {...props}
        />
        {rightAdornment && (
          <div className="absolute right-2 flex items-center text-xs text-slate-400">
            {rightAdornment}
          </div>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={hintId} className="text-[11px] text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
});

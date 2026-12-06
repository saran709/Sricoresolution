import React from 'react';
import { cn } from '../../utils/cn';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  helperText?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full">
        <label htmlFor={inputId} className="block text-sm font-medium text-[var(--text-primary)] mb-1">
          {label}
        </label>
        <textarea
          id={inputId}
          ref={ref}
          className={cn(
            "flex min-h-[120px] w-full rounded-md border border-[var(--border-color)] bg-[var(--theme-card)] text-[var(--text-primary)] px-3 py-2 text-sm placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-yellow)] focus:border-[var(--brand-yellow)] disabled:cursor-not-allowed disabled:opacity-50 transition-colors resize-y",
            error && "border-[var(--status-error)] focus:ring-[var(--status-error)]",
            className
          )}
          {...props}
        />
        {error && <p className="mt-1 text-sm text-[var(--status-error)]">{error}</p>}
        {helperText && !error && <p className="mt-1 text-sm text-[var(--text-secondary)]">{helperText}</p>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';

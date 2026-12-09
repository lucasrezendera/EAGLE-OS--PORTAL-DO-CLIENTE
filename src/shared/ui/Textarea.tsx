import React, { useId } from 'react';
import { FieldWrapper } from './FieldWrapper';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export function Textarea({
  id,
  label,
  helperText,
  error,
  required,
  className = '',
  rows = 3,
  ...props
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <FieldWrapper
      id={fieldId}
      label={label}
      helperText={helperText}
      error={error}
      required={required}
      className={className}
    >
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={Boolean(error)}
        className={`w-full rounded-2xl bg-elevated px-4 py-3 text-[14px] text-ink-strong placeholder:text-ink-secondary/60 border transition-colors resize-y focus:outline-none focus:border-accent ${
          error ? 'border-status-danger/60' : 'border-white/[0.08] hover:border-white/[0.14]'
        }`}
        {...props}
      />
    </FieldWrapper>
  );
}

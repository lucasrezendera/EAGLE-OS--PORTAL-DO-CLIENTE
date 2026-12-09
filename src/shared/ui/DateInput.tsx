import React, { useId } from 'react';
import { FieldWrapper } from './FieldWrapper';

export interface DateInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  helperText?: string;
  error?: string;
  mode?: 'date' | 'time';
}

export function DateInput({
  id,
  label,
  helperText,
  error,
  required,
  mode = 'date',
  className = '',
  ...props
}: DateInputProps) {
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
      <input
        id={fieldId}
        type={mode}
        aria-invalid={Boolean(error)}
        className={`w-full h-11 rounded-2xl bg-elevated px-4 text-[14px] text-ink-strong border transition-colors focus:outline-none focus:border-accent ${
          error ? 'border-status-danger/60' : 'border-white/[0.08] hover:border-white/[0.14]'
        }`}
        {...props}
      />
    </FieldWrapper>
  );
}

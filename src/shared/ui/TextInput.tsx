import React, { useId } from 'react';
import { FieldWrapper } from './FieldWrapper';

export interface TextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  error?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export function TextInput({
  id,
  label,
  helperText,
  error,
  required,
  leftSlot,
  rightSlot,
  className = '',
  ...props
}: TextInputProps) {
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
      <div className="relative flex items-center">
        {leftSlot && (
          <div className="absolute left-3.5 text-ink-secondary pointer-events-none">{leftSlot}</div>
        )}
        <input
          id={fieldId}
          aria-invalid={Boolean(error)}
          className={`w-full h-11 rounded-2xl bg-elevated text-[14px] text-ink-strong placeholder:text-ink-secondary/60 border transition-colors focus:outline-none focus:border-accent ${
            error ? 'border-status-danger/60' : 'border-white/[0.08] hover:border-white/[0.14]'
          } ${leftSlot ? 'pl-10' : 'pl-4'} ${rightSlot ? 'pr-10' : 'pr-4'}`}
          {...props}
        />
        {rightSlot && <div className="absolute right-3 flex items-center">{rightSlot}</div>}
      </div>
    </FieldWrapper>
  );
}

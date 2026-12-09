import React from 'react';
import { AlertCircle } from 'lucide-react';

export interface FieldWrapperProps {
  id: string;
  label?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function FieldWrapper({
  id,
  label,
  helperText,
  error,
  required,
  children,
  className = '',
}: FieldWrapperProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-[13px] font-medium text-ink-primary">
          {label}
          {required && <span className="text-accent ml-1">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-[12px] text-status-danger flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p className="text-[12px] text-ink-secondary">{helperText}</p>
      ) : null}
    </div>
  );
}

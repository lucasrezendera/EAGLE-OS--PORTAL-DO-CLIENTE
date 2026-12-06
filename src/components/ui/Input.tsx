import React, { useId } from 'react';
import { Search, Upload, AlertCircle } from 'lucide-react';

interface FieldWrapperProps {
  id: string;
  label: string;
  required?: boolean;
  helpText?: string;
  error?: string;
  readOnlyNotice?: boolean;
  children: React.ReactNode;
}

export function FieldWrapper({
  id,
  label,
  required,
  helpText,
  error,
  readOnlyNotice,
  children,
}: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-[#E6E9ED]">
          {label}
          {required && <span className="text-[#9FDCE6] ml-1" aria-hidden="true">*</span>}
        </label>
        {readOnlyNotice && (
          <span className="text-[12px] text-[#A3AEBA]">Somente leitura</span>
        )}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] text-red-300 flex items-center gap-1.5 mt-0.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : (
        helpText && <p className="text-[12px] text-[#A3AEBA]">{helpText}</p>
      )}
    </div>
  );
}

interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helpText?: string;
  error?: string;
  maskFn?: (value: string) => string;
  onValueChange?: (value: string) => void;
}

export function TextInput({
  label,
  helpText,
  error,
  required,
  readOnly,
  maskFn,
  onValueChange,
  onChange,
  className = '',
  id: providedId,
  ...rest
}: TextInputProps) {
  const autoId = useId();
  const id = providedId ?? autoId;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const formatted = maskFn ? maskFn(raw) : raw;
    if (onValueChange) {
      onValueChange(formatted);
    } else if (onChange) {
      onChange(e);
    }
  };

  const inputEl = (
    <input
      id={id}
      required={required}
      readOnly={readOnly}
      aria-invalid={Boolean(error)}
      onChange={handleChange}
      className={`w-full h-10 px-3.5 rounded-[12px] text-[14px] text-[#F2F4F7] placeholder:text-[#A3AEBA]/55 transition-colors duration-150 ${
        readOnly
          ? 'bg-[#151922] border border-white/[0.05] text-[#A3AEBA] cursor-default'
          : error
            ? 'bg-[#1C2129] border border-red-400/50 focus:border-red-300'
            : 'bg-[#1C2129] border border-white/[0.08] hover:border-white/[0.15] focus:border-[#9FDCE6]'
      } focus:outline-none disabled:opacity-45 ${className}`}
      {...rest}
    />
  );

  if (!label) return inputEl;
  return (
    <FieldWrapper
      id={id}
      label={label}
      required={required}
      helpText={helpText}
      error={error}
      readOnlyNotice={readOnly}
    >
      {inputEl}
    </FieldWrapper>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helpText?: string;
  error?: string;
}

export function Textarea({
  label,
  helpText,
  error,
  required,
  readOnly,
  className = '',
  id: providedId,
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const id = providedId ?? autoId;

  const el = (
    <textarea
      id={id}
      required={required}
      readOnly={readOnly}
      aria-invalid={Boolean(error)}
      className={`w-full px-3.5 py-2.5 rounded-[12px] text-[14px] text-[#F2F4F7] placeholder:text-[#A3AEBA]/55 transition-colors duration-150 resize-y min-h-[88px] ${
        error
          ? 'bg-[#1C2129] border border-red-400/50 focus:border-red-300'
          : 'bg-[#1C2129] border border-white/[0.08] hover:border-white/[0.15] focus:border-[#9FDCE6]'
      } focus:outline-none disabled:opacity-45 ${className}`}
      {...rest}
    />
  );

  if (!label) return el;
  return (
    <FieldWrapper id={id} label={label} required={required} helpText={helpText} error={error} readOnlyNotice={readOnly}>
      {el}
    </FieldWrapper>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  error?: string;
  helpText?: string;
}

export function Select({
  label,
  options,
  error,
  helpText,
  required,
  className = '',
  id: providedId,
  ...rest
}: SelectProps) {
  const autoId = useId();
  const id = providedId ?? autoId;

  const el = (
    <select
      id={id}
      required={required}
      aria-invalid={Boolean(error)}
      className={`h-10 px-3 rounded-[12px] text-[14px] bg-[#1C2129] text-[#F2F4F7] border border-white/[0.08] hover:border-white/[0.15] focus:border-[#9FDCE6] focus:outline-none disabled:opacity-45 ${className}`}
      {...rest}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} className="bg-[#151922] text-[#F2F4F7]">
          {opt.label}
        </option>
      ))}
    </select>
  );

  if (!label) return el;
  return (
    <FieldWrapper id={id} label={label} required={required} helpText={helpText} error={error}>
      {el}
    </FieldWrapper>
  );
}

interface SearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Buscar...',
  ariaLabel = 'Buscar',
  className = '',
}: SearchInputProps) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-[#A3AEBA] absolute left-3.5 pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 pl-10 pr-3.5 rounded-[12px] text-[14px] bg-[#1C2129] text-[#F2F4F7] placeholder:text-[#A3AEBA]/60 border border-white/[0.08] hover:border-white/[0.14] focus:border-[#9FDCE6] focus:outline-none transition-colors"
      />
    </div>
  );
}

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 p-1 rounded-[13px] bg-[#151922] border border-white/[0.06] overflow-x-auto max-w-full"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`px-3.5 h-8 rounded-[9px] text-[13px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 flex items-center gap-1.5 ${
              active
                ? 'bg-[#F2F4F7] text-[#0F1115]'
                : 'text-[#A3AEBA] hover:text-[#F2F4F7] hover:bg-white/[0.04]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`tabular-nums text-[12px] ${
                  active ? 'text-[#0F1115]/70' : 'text-[#A3AEBA]/70'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function ToggleSwitch({ checked, onChange, label, description, disabled }: ToggleProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[14px] font-medium text-[#F2F4F7] block cursor-pointer">
          {label}
        </label>
        {description && <p className="text-[13px] text-[#A3AEBA] mt-0.5">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-150 disabled:opacity-40 ${
          checked ? 'bg-[#9FDCE6]' : 'bg-[#1C2129] border border-white/[0.12]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-4 w-4 rounded-full transform transition-transform duration-150 mt-1 ${
            checked ? 'translate-x-6 bg-[#0F1115]' : 'translate-x-1 bg-[#A3AEBA]'
          }`}
        />
      </button>
    </div>
  );
}

interface FileDropzoneProps {
  label: string;
  acceptHint: string;
  onFileSelected: (file: { name: string; size: number }) => void;
  error?: string;
  disabled?: boolean;
}

export function FileDropzone({
  label,
  acceptHint,
  onFileSelected,
  error,
  disabled,
}: FileDropzoneProps) {
  const inputId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className={`flex flex-col items-center justify-center gap-2 p-5 rounded-[16px] border border-dashed transition-colors ${
          disabled
            ? 'border-white/[0.06] bg-[#151922] opacity-50 cursor-not-allowed'
            : error
              ? 'border-red-400/50 bg-red-500/5 cursor-pointer'
              : 'border-white/[0.14] bg-[#1C2129]/60 hover:border-[#9FDCE6]/60 hover:bg-[#1C2129] cursor-pointer'
        }`}
      >
        <Upload className="w-5 h-5 text-[#9FDCE6]" aria-hidden="true" />
        <span className="text-[14px] font-medium text-[#F2F4F7] text-center">{label}</span>
        <span className="text-[12px] text-[#A3AEBA] text-center">{acceptHint}</span>
        <input
          id={inputId}
          type="file"
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onFileSelected({ name: file.name, size: file.size });
              e.target.value = '';
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-[12px] text-red-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

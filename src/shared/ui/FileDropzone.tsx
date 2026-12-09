import React, { useId, useState } from 'react';
import { AlertCircle, Upload } from 'lucide-react';
import { validateFileUpload } from '../validators';

export interface FileDropzoneProps {
  label: string;
  helperText?: string;
  allowedExtensions: string[];
  maxSizeMb?: number;
  onFileAccepted: (file: { name: string; sizeBytes: number }) => void;
  disabled?: boolean;
}

export function FileDropzone({
  label,
  helperText,
  allowedExtensions,
  maxSizeMb = 15,
  onFileAccepted,
  disabled = false,
}: FileDropzoneProps) {
  const inputId = useId();
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const validation = validateFileUpload(file.name, file.size, allowedExtensions, maxSizeMb);
    if (!validation.valid) {
      setError(validation.message ?? 'Arquivo inválido.');
      return;
    }
    setError(null);
    onFileAccepted({ name: file.name, sizeBytes: file.size });
  };

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (!disabled) handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-col items-center justify-center text-center p-6 rounded-2xl border border-dashed transition-colors ${
          disabled
            ? 'opacity-40 cursor-not-allowed border-white/[0.08] bg-surface'
            : dragOver
              ? 'border-accent bg-accent/10 cursor-pointer'
              : 'border-white/[0.14] bg-elevated/60 hover:border-accent/50 cursor-pointer'
        }`}
      >
        <div className="w-10 h-10 rounded-full bg-surface border border-white/[0.08] flex items-center justify-center mb-2.5 text-accent">
          <Upload className="w-4 h-4" />
        </div>
        <span className="text-[14px] font-medium text-ink-strong">{label}</span>
        <span className="text-[12px] text-ink-secondary mt-1">
          {helperText ??
            `Formatos aceitos: ${allowedExtensions
              .map((ext) => ext.toUpperCase())
              .join(', ')} · até ${maxSizeMb} MB`}
        </span>
        <input
          id={inputId}
          type="file"
          disabled={disabled}
          accept={allowedExtensions.map((ext) => `.${ext}`).join(',')}
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </label>

      {error && (
        <p role="alert" className="text-[12px] text-status-danger flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

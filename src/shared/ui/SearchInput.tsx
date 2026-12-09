import { Search, X } from 'lucide-react';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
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
      <Search className="w-4 h-4 text-ink-secondary absolute left-4 pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="w-full h-10 rounded-full bg-elevated pl-10 pr-9 text-[13px] text-ink-strong placeholder:text-ink-secondary/70 border border-white/[0.08] hover:border-white/[0.14] focus:outline-none focus:border-accent transition-colors"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpar busca"
          className="absolute right-3 p-1 text-ink-secondary hover:text-ink-strong"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

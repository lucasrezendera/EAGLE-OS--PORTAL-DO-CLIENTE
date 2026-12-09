import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { FieldWrapper } from './FieldWrapper';
import { FAST_TRANSITION } from '../motion/presets';
import { computeFloatingPosition, type FloatingPositionResult } from '../utils/floatingPosition';

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectChangeEvent {
  target: {
    value: string;
    name?: string;
  };
}

export interface SelectProps {
  id?: string;
  name?: string;
  label?: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  options: SelectOption[];
  onChange?: (event: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  className?: string;
  triggerClassName?: string;
  size?: 'sm' | 'md';
  variant?: 'default' | 'subtle';
  align?: 'left' | 'right';
  minMenuWidth?: number;
  searchable?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export function Select({
  id,
  name,
  label,
  helperText,
  error,
  required,
  disabled = false,
  value,
  defaultValue,
  placeholder = 'Selecionar...',
  options,
  onChange,
  onValueChange,
  className = '',
  triggerClassName = '',
  size = 'md',
  variant = 'default',
  align = 'left',
  minMenuWidth,
  searchable,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const listboxId = `${fieldId}-listbox`;

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue ?? options[0]?.value ?? '',
  );
  const currentValue = isControlled ? value : internalValue;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [position, setPosition] = useState<FloatingPositionResult | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeaheadRef = useRef<{ buffer: string; timer: number | null }>({
    buffer: '',
    timer: null,
  });

  const showSearch = searchable ?? options.length >= 9;

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(trimmed) ||
        opt.description?.toLowerCase().includes(trimmed),
    );
  }, [options, query]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === currentValue),
    [options, currentValue],
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const estimatedRows = Math.min(filteredOptions.length || 1, 7);
    const preferredHeight = estimatedRows * 40 + (showSearch ? 52 : 16);

    setPosition(
      computeFloatingPosition({
        trigger: rect,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        menuWidth: rect.width,
        preferredHeight: Math.min(320, Math.max(120, preferredHeight)),
        align,
        offset: 6,
        viewportPadding: 10,
        matchTriggerWidth: true,
        minWidth: minMenuWidth ?? (size === 'sm' ? 190 : 210),
      }),
    );
  }, [align, filteredOptions.length, minMenuWidth, showSearch, size]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const commitValue = useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setInternalValue(nextValue);
      }
      onChange?.({ target: { value: nextValue, name } });
      onValueChange?.(nextValue);
      closeMenu(true);
    },
    [closeMenu, isControlled, name, onChange, onValueChange],
  );

  const openMenu = useCallback(() => {
    if (disabled) return;
    setQuery('');
    const currentIdx = options.findIndex((opt) => opt.value === currentValue && !opt.disabled);
    const firstEnabledIdx = options.findIndex((opt) => !opt.disabled);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : firstEnabledIdx);
    setOpen(true);
  }, [currentValue, disabled, options]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    if (showSearch) {
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu(false);
    };

    const handleKeyDownCapture = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }

      if (event.key === 'Tab') {
        closeMenu(false);
        return;
      }

      const enabledIndices = filteredOptions
        .map((opt, idx) => (opt.disabled ? -1 : idx))
        .filter((idx) => idx >= 0);

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (enabledIndices.length === 0) return;
        setHighlightedIndex((prev) => {
          const nextPos = enabledIndices.find((idx) => idx > prev);
          return nextPos !== undefined ? nextPos : enabledIndices[0];
        });
        return;
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (enabledIndices.length === 0) return;
        setHighlightedIndex((prev) => {
          const prevMatches = enabledIndices.filter((idx) => idx < prev);
          return prevMatches.length > 0
            ? prevMatches[prevMatches.length - 1]
            : enabledIndices[enabledIndices.length - 1];
        });
        return;
      }

      if (event.key === 'Home' && !showSearch) {
        event.preventDefault();
        if (enabledIndices.length > 0) setHighlightedIndex(enabledIndices[0]);
        return;
      }

      if (event.key === 'End' && !showSearch) {
        event.preventDefault();
        if (enabledIndices.length > 0) {
          setHighlightedIndex(enabledIndices[enabledIndices.length - 1]);
        }
        return;
      }

      if (event.key === 'Enter' || (event.key === ' ' && !showSearch)) {
        const activeOpt = filteredOptions[highlightedIndex];
        if (activeOpt && !activeOpt.disabled) {
          event.preventDefault();
          commitValue(activeOpt.value);
        }
        return;
      }

      if (
        !showSearch &&
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        const state = typeaheadRef.current;
        state.buffer = `${state.buffer}${event.key.toLowerCase()}`;
        if (state.timer) window.clearTimeout(state.timer);
        state.timer = window.setTimeout(() => {
          state.buffer = '';
        }, 500);

        const matchIndex = filteredOptions.findIndex(
          (opt) => !opt.disabled && opt.label.toLowerCase().startsWith(state.buffer),
        );
        if (matchIndex >= 0) {
          setHighlightedIndex(matchIndex);
        }
      }
    };

    const handleReposition = (event?: Event) => {
      if (event?.type === 'scroll' && menuRef.current?.contains(event.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDownCapture, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDownCapture, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [closeMenu, commitValue, filteredOptions, highlightedIndex, open, showSearch, updatePosition]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, open]);

  useEffect(() => {
    if (!open) return;
    if (highlightedIndex >= filteredOptions.length) {
      setHighlightedIndex(filteredOptions.findIndex((o) => !o.disabled));
    }
  }, [filteredOptions, highlightedIndex, open]);

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      if (!open) {
        event.preventDefault();
        openMenu();
      }
    }
  };

  const sizeStyles =
    size === 'sm'
      ? 'h-8 pl-3 pr-2.5 text-[12px] gap-1.5'
      : 'h-10 pl-4 pr-3.5 text-[13px] gap-2';

  const surfaceBg = variant === 'subtle' ? 'bg-canvas' : 'bg-elevated';

  const triggerNode = (
    <button
      ref={triggerRef}
      id={fieldId}
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? listboxId : undefined}
      aria-invalid={Boolean(error)}
      aria-required={required}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      onClick={() => (open ? closeMenu(false) : openMenu())}
      onKeyDown={handleTriggerKeyDown}
      className={`w-full inline-flex items-center justify-between rounded-full ${surfaceBg} ${sizeStyles} font-medium border transition-all focus:outline-none ${
        disabled
          ? 'opacity-50 cursor-not-allowed border-white/[0.06] text-ink-secondary'
          : error
            ? 'border-status-danger/60 text-ink-strong focus:border-status-danger'
            : open
              ? 'border-accent ring-2 ring-accent/15 text-ink-strong'
              : 'border-white/[0.09] hover:border-white/[0.18] text-ink-strong'
      } ${triggerClassName}`}
    >
      <span className={`truncate text-left ${selectedOption ? 'text-ink-strong' : 'text-ink-secondary'}`}>
        {selectedOption ? selectedOption.label : placeholder}
      </span>
      <ChevronDown
        className={`${size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} shrink-0 text-ink-secondary transition-transform duration-150 ${
          open ? 'rotate-180 text-accent' : ''
        }`}
      />
    </button>
  );

  const portalMenu =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && position && (
              <motion.div
                ref={menuRef}
                data-portal-floating="true"
                data-select-menu={fieldId}
                initial={{
                  opacity: 0,
                  y: position.placement === 'bottom' ? -5 : 5,
                  scale: 0.985,
                }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: FAST_TRANSITION }}
                exit={{
                  opacity: 0,
                  y: position.placement === 'bottom' ? -4 : 4,
                  scale: 0.985,
                  transition: FAST_TRANSITION,
                }}
                style={{
                  position: 'fixed',
                  left: position.left,
                  top: position.top,
                  bottom: position.bottom,
                  width: position.width,
                  zIndex: 120,
                }}
                className="rounded-2xl bg-surface/98 backdrop-blur-xl border border-white/[0.12] shadow-[var(--shadow-floating)] overflow-hidden"
              >
                {showSearch && (
                  <div className="p-2 border-b border-white/[0.06]">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-ink-secondary absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setHighlightedIndex(0);
                        }}
                        placeholder="Filtrar opções..."
                        className="w-full h-8 pl-8 pr-2.5 rounded-xl bg-canvas border border-white/[0.08] text-[12px] text-ink-strong placeholder:text-ink-secondary/70 focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                )}

                <div
                  id={listboxId}
                  role="listbox"
                  aria-label={ariaLabel ?? label ?? 'Opções'}
                  style={{ maxHeight: position.maxHeight - (showSearch ? 48 : 0) }}
                  className="overflow-y-auto p-1.5 space-y-0.5"
                >
                  {filteredOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-[12px] text-ink-secondary">
                      Nenhuma opção encontrada
                    </div>
                  ) : (
                    filteredOptions.map((option, index) => {
                      const isSelected = option.value === currentValue;
                      const isHighlighted = index === highlightedIndex;
                      return (
                        <button
                          key={option.value}
                          ref={(el) => {
                            optionRefs.current[index] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          disabled={option.disabled}
                          onMouseEnter={() => !option.disabled && setHighlightedIndex(index)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            if (!option.disabled) commitValue(option.value);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors ${
                            option.disabled
                              ? 'opacity-45 cursor-not-allowed text-ink-secondary'
                              : isSelected
                                ? 'bg-accent/14 text-accent font-semibold'
                                : isHighlighted
                                  ? 'bg-elevated text-ink-strong'
                                  : 'text-ink-primary hover:bg-elevated/80'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="block text-[13px] leading-snug truncate">
                              {option.label}
                            </span>
                            {option.description && (
                              <span className="block text-[11px] text-ink-secondary truncate mt-0.5">
                                {option.description}
                              </span>
                            )}
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-accent" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )
      : null;

  if (!label && !helperText && !error) {
    return (
      <div className={`relative ${className}`}>
        {triggerNode}
        {portalMenu}
      </div>
    );
  }

  return (
    <FieldWrapper
      id={fieldId}
      label={label}
      helperText={helperText}
      error={error}
      required={required}
      className={className}
    >
      <div className="relative">
        {triggerNode}
        {portalMenu}
      </div>
    </FieldWrapper>
  );
}

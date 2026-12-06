/**
 * Visual input masks for Brazilian documents, contacts, currency, percentages, and dates.
 * Masks format user typing only; validation is handled separately in validators.ts.
 */

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function maskPhoneBR(value: string): string {
  const digits = digitsOnly(value).slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function maskCpfOrCnpj(value: string): string {
  const digits = digitsOnly(value).slice(0, 14);
  if (digits.length <= 11) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function maskCep(value: string): string {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function maskCurrencyBRL(value: string): string {
  const digits = digitsOnly(value);
  if (!digits) return '';
  const cents = Number(digits) / 100;
  return cents.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function parseCurrencyBRL(masked: string): number {
  const digits = digitsOnly(masked);
  if (!digits) return 0;
  return Number(digits) / 100;
}

export function maskPercent(value: string, maxDecimals = 1): string {
  const cleaned = value.replace(/[^\d,.-]/g, '').replace('.', ',');
  const [integerPart = '', decimalPart] = cleaned.split(',');
  const safeInt = integerPart.slice(0, 3);
  if (decimalPart !== undefined) {
    return `${safeInt},${decimalPart.slice(0, maxDecimals)}%`;
  }
  return safeInt ? `${safeInt}%` : '';
}

export function maskDateBR(value: string): string {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function maskTime(value: string): string {
  const digits = digitsOnly(value).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function maskDecimal(value: string, maxDecimals = 2): string {
  const normalized = value.replace(/[^\d,]/g, '');
  const parts = normalized.split(',');
  if (parts.length === 1) return parts[0];
  return `${parts[0]},${parts[1].slice(0, maxDecimals)}`;
}

import { digitsOnly } from '../masks';

export interface ValidationResult {
  valid: boolean;
  message?: string;
}

export function validateRequired(value: string, fieldLabel: string): ValidationResult {
  if (!value || !value.trim()) {
    return { valid: false, message: `Informe ${fieldLabel.toLowerCase()} para continuar.` };
  }
  return { valid: true };
}

export function validateEmail(email: string): ValidationResult {
  const trimmed = email.trim();
  if (!trimmed) {
    return { valid: false, message: 'Informe um endereço de e-mail válido.' };
  }
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!regex.test(trimmed)) {
    return {
      valid: false,
      message: 'Formato de e-mail inválido. Use um endereço como nome@empresa.com.br.',
    };
  }
  return { valid: true };
}

export function validatePhoneBR(phone: string): ValidationResult {
  const digits = digitsOnly(phone);
  if (digits.length !== 10 && digits.length !== 11) {
    return {
      valid: false,
      message: 'Informe DDD e número completo (10 ou 11 dígitos).',
    };
  }
  return { valid: true };
}

export function validateCpfOrCnpj(doc: string): ValidationResult {
  const digits = digitsOnly(doc);
  if (digits.length !== 11 && digits.length !== 14) {
    return {
      valid: false,
      message: 'Informe um CPF com 11 dígitos ou CNPJ com 14 dígitos.',
    };
  }
  if (/^(\d)\1+$/.test(digits)) {
    return { valid: false, message: 'Documento inválido. Verifique os números digitados.' };
  }
  return { valid: true };
}

export function validateMinLength(value: string, min: number, fieldLabel: string): ValidationResult {
  if (value.trim().length < min) {
    return {
      valid: false,
      message: `${fieldLabel} precisa ter pelo menos ${min} caracteres para orientar a equipe.`,
    };
  }
  return { valid: true };
}

export function validatePasswordConfirmation(password: string, confirm: string): ValidationResult {
  if (password.length < 8) {
    return { valid: false, message: 'A senha deve conter no mínimo 8 caracteres.' };
  }
  if (password !== confirm) {
    return { valid: false, message: 'A confirmação não coincide com a senha informada.' };
  }
  return { valid: true };
}

export function validateDateRange(startIso: string, endIso: string): ValidationResult {
  if (!startIso || !endIso) {
    return { valid: false, message: 'Selecione as datas de início e término.' };
  }
  if (new Date(endIso).getTime() < new Date(startIso).getTime()) {
    return {
      valid: false,
      message: 'A data final precisa ser igual ou posterior à data inicial.',
    };
  }
  return { valid: true };
}

export function validateFileUpload(
  fileName: string,
  sizeBytes: number,
  allowedExtensions: string[],
  maxSizeMb = 15,
): ValidationResult {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  if (!allowedExtensions.includes(ext)) {
    return {
      valid: false,
      message: `Formato .${ext || 'desconhecido'} não aceito. Envie ${allowedExtensions
        .map((e) => e.toUpperCase())
        .join(', ')}.`,
    };
  }
  if (sizeBytes > maxSizeMb * 1024 * 1024) {
    return {
      valid: false,
      message: `O arquivo excede o limite de ${maxSizeMb} MB. Comprima ou divida o anexo.`,
    };
  }
  return { valid: true };
}

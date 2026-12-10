export type PasswordStrength = 'weak' | 'medium' | 'strong';

export interface ValidationOutcome {
  valid: boolean;
  message?: string;
}

export function validateFullName(raw: string): ValidationOutcome {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, message: 'Informe o nome completo.' };
  }
  if (trimmed.length < 3) {
    return { valid: false, message: 'O nome completo deve ter pelo menos 3 caracteres.' };
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    return { valid: false, message: 'Informe nome e sobrenome.' };
  }
  if (trimmed.length > 120) {
    return { valid: false, message: 'O nome pode ter no máximo 120 caracteres.' };
  }
  return { valid: true };
}

export function validateAuthEmail(raw: string): ValidationOutcome {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, message: 'Informe o e-mail.' };
  }
  const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!pattern.test(trimmed)) {
    return { valid: false, message: 'Informe um endereço de e-mail válido.' };
  }
  if (trimmed.length > 200) {
    return { valid: false, message: 'O e-mail excede o limite permitido.' };
  }
  return { valid: true };
}

export function validatePassword(raw: string): ValidationOutcome {
  if (!raw) {
    return { valid: false, message: 'Informe uma senha.' };
  }
  if (raw.length < 6) {
    return { valid: false, message: 'A senha deve ter no mínimo 6 caracteres.' };
  }
  if (raw.length > 128) {
    return { valid: false, message: 'A senha pode ter no máximo 128 caracteres.' };
  }
  return { valid: true };
}

export function evaluatePasswordStrength(password: string): {
  level: PasswordStrength;
  label: string;
} {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;

  if (password.length < 6 || score <= 1) {
    return { level: 'weak', label: 'Fraca' };
  }
  if (score <= 3) {
    return { level: 'medium', label: 'Média' };
  }
  return { level: 'strong', label: 'Forte' };
}

export function validateRegistrationInput(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): ValidationOutcome {
  const nameCheck = validateFullName(input.fullName);
  if (!nameCheck.valid) return nameCheck;

  const emailCheck = validateAuthEmail(input.email);
  if (!emailCheck.valid) return emailCheck;

  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid) return passwordCheck;

  if (input.password !== input.confirmPassword) {
    return { valid: false, message: 'As senhas digitadas não coincidem.' };
  }

  return { valid: true };
}

export function validateMemberCreationInput(input: {
  fullName: string;
  email: string;
  password: string;
}): ValidationOutcome {
  const nameCheck = validateFullName(input.fullName);
  if (!nameCheck.valid) return nameCheck;

  const emailCheck = validateAuthEmail(input.email);
  if (!emailCheck.valid) return emailCheck;

  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid) return passwordCheck;

  return { valid: true };
}

export function generateSecurePassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = `${upper}${lower}${digits}${symbols}`;

  const targetLength = Math.max(8, Math.min(length, 32));
  const bytes = new Uint32Array(targetLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < targetLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  const chars: string[] = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = 4; i < targetLength; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }

  // Deterministic Fisher-Yates shuffle using crypto random bytes
  const shuffleBytes = new Uint32Array(chars.length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(shuffleBytes);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function validateInviteInput(input: {
  fullName: string;
  email: string;
}): ValidationOutcome {
  const nameCheck = validateFullName(input.fullName);
  if (!nameCheck.valid) return nameCheck;

  const emailCheck = validateAuthEmail(input.email);
  if (!emailCheck.valid) return emailCheck;

  return { valid: true };
}

export function validatePasswordResetUpdate(input: {
  password: string;
  confirmPassword: string;
}): ValidationOutcome {
  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid) return passwordCheck;

  if (input.password !== input.confirmPassword) {
    return { valid: false, message: 'As senhas digitadas não coincidem.' };
  }

  return { valid: true };
}

export function validateTotpCode(raw: string): ValidationOutcome {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{6}$/.test(digits)) {
    return { valid: false, message: 'Informe o código de 6 dígitos do aplicativo autenticador.' };
  }
  return { valid: true };
}

export function isUnconfirmedEmailError(message: string | undefined): boolean {
  const lower = (message ?? '').trim().toLowerCase();
  return lower.includes('email not confirmed') || lower.includes('confirme seu endereço de e-mail');
}

export function mapSupabaseAuthError(
  message: string | undefined,
  fallbackMessage?: string,
): string {
  const raw = (message ?? '').trim();
  const lower = raw.toLowerCase();
  if (!lower) {
    return fallbackMessage ?? 'Não foi possível concluir a autenticação. Tente novamente.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu endereço de e-mail pelo link enviado antes de entrar.';
  }
  if (
    lower.includes('access_denied') ||
    lower.includes('user denied') ||
    lower.includes('user cancelled') ||
    lower.includes('user_cancelled')
  ) {
    return 'Acesso com Google cancelado ou negado. Tente novamente quando quiser entrar.';
  }
  if (
    lower.includes('provider is not enabled') ||
    lower.includes('provider_disabled') ||
    lower.includes('unsupported provider')
  ) {
    return 'Este provedor de login (ex.: Google) ainda precisa ser ativado no Supabase Auth.';
  }
  if (
    lower.includes('bad_oauth_callback') ||
    lower.includes('bad_oauth_state') ||
    lower.includes('flow_state_not_found') ||
    lower.includes('flow_state_expired') ||
    lower.includes('invalid_state') ||
    lower.includes('missing_state') ||
    lower.includes('oauth state') ||
    lower.includes('state parameter') ||
    lower.includes('code_verifier') ||
    lower.includes('invalid_grant')
  ) {
    return 'A sessão de login com Google expirou ou ficou inválida. Tente entrar novamente.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already been registered') ||
    lower.includes('identity_already_exists') ||
    lower.includes('email_exists') ||
    lower.includes('email already exists') ||
    lower.includes('account_exists_with_different_credential') ||
    lower.includes('manual_linking_disabled')
  ) {
    return 'Este e-mail já está cadastrado por outro método de acesso. Entre com sua senha ou use outra conta.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'O endereço de e-mail informado é inválido.';
  }
  if (lower.includes('new password should be different') || lower.includes('same password')) {
    return 'A nova senha deve ser diferente da senha atual.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'A senha escolhida é muito fraca. Utilize pelo menos 6 caracteres.';
  }
  if (lower.includes('invalid totp') || lower.includes('invalid mfa') || lower.includes('verification code')) {
    return 'Código de verificação inválido ou expirado. Confira o código no seu aplicativo autenticador.';
  }
  if (lower.includes('mfa') && (lower.includes('not enabled') || lower.includes('disabled'))) {
    return 'A autenticação em duas etapas (MFA TOTP) precisa estar habilitada no servidor Supabase Auth.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (
    lower.includes('server_error') ||
    lower.includes('temporarily_unavailable') ||
    lower.includes('unexpected_failure') ||
    lower.includes('unable to exchange external code') ||
    lower.includes('oauth_provider_error') ||
    lower.includes('invalid_client') ||
    lower.includes('unauthorized_client')
  ) {
    return 'Não foi possível concluir o login com Google no momento. Tente novamente em instantes.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'Sem conexão com o servidor de autenticação. Verifique sua internet.';
  }
  if (fallbackMessage) {
    return fallbackMessage;
  }
  if (/(?:access_token|refresh_token|id_token|token=)/i.test(raw)) {
    return 'Não foi possível concluir a autenticação. Tente novamente.';
  }
  return raw;
}

const OAUTH_ERROR_PARAM_KEYS = ['error', 'error_code', 'error_description'] as const;
const GENERIC_OAUTH_ERROR_MESSAGE =
  'Não foi possível concluir o login com Google. Tente novamente.';

export interface OAuthRedirectErrorResult {
  hasError: boolean;
  hasErrorParams: boolean;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  message: string | null;
  cleanedSearch: string;
  cleanedHash: string;
}

export function parseOAuthRedirectError(
  search: string,
  hash: string,
): OAuthRedirectErrorResult {
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const hasSearchErrorParams = OAUTH_ERROR_PARAM_KEYS.some((key) => searchParams.has(key));
  const hasHashErrorParams = OAUTH_ERROR_PARAM_KEYS.some((key) => hashParams.has(key));
  const hasErrorParams = hasSearchErrorParams || hasHashErrorParams;

  const error = (searchParams.get('error') ?? hashParams.get('error'))?.trim() || null;
  const errorCode =
    (searchParams.get('error_code') ?? hashParams.get('error_code'))?.trim() || null;
  const errorDescription =
    (searchParams.get('error_description') ?? hashParams.get('error_description'))?.trim() ||
    null;

  const hasError = Boolean(error || errorCode || errorDescription);

  let cleanedSearch = search;
  if (hasSearchErrorParams) {
    for (const key of OAUTH_ERROR_PARAM_KEYS) {
      searchParams.delete(key);
    }
    const nextSearch = searchParams.toString();
    cleanedSearch = nextSearch ? `?${nextSearch}` : '';
  }

  let cleanedHash = hash;
  if (hasHashErrorParams) {
    for (const key of OAUTH_ERROR_PARAM_KEYS) {
      hashParams.delete(key);
    }
    const nextHash = hashParams.toString();
    cleanedHash = nextHash ? `#${nextHash}` : '';
  }

  const combined = [errorCode, error, errorDescription].filter(Boolean).join(' ');
  const message = hasError
    ? mapSupabaseAuthError(combined, GENERIC_OAUTH_ERROR_MESSAGE)
    : null;

  return {
    hasError,
    hasErrorParams,
    error,
    errorCode,
    errorDescription,
    message,
    cleanedSearch,
    cleanedHash,
  };
}

export interface SupabaseUserEmailCheckInput {
  email_confirmed_at?: string | null;
  identities?: Array<{
    provider?: string | null;
    identity_data?: Record<string, unknown> | null;
  }> | null;
}

export function isSupabaseUserEmailConfirmed(
  user: SupabaseUserEmailCheckInput | null | undefined,
): boolean {
  if (!user) return false;
  if (user.email_confirmed_at) return true;
  return Boolean(
    user.identities?.some(
      (identity) =>
        identity.provider === 'google' && identity.identity_data?.email_verified === true,
    ),
  );
}

export const GENERIC_INVITE_ERROR_MESSAGE =
  'Convite inválido ou não corresponde a esta conta.';

export function sanitizeInviteErrorMessage(message: string | undefined): string {
  const raw = (message ?? '').trim();
  if (!raw) return GENERIC_INVITE_ERROR_MESSAGE;
  const lower = raw.toLowerCase();
  if (
    lower.includes('outro endereço de e-mail') ||
    lower.includes('não corresponde a esta conta') ||
    lower.includes('convite inválido') ||
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(raw)
  ) {
    return GENERIC_INVITE_ERROR_MESSAGE;
  }
  return raw;
}

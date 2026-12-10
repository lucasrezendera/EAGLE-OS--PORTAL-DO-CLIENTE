import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  isSupabaseUserEmailConfirmed,
  isUnconfirmedEmailError,
  mapSupabaseAuthError,
  parseOAuthRedirectError,
  sanitizeInviteErrorMessage,
  validateAuthEmail,
  validateFullName,
  validateInviteInput,
  validateMemberCreationInput,
  validatePassword,
  validatePasswordResetUpdate,
  validateRegistrationInput,
  validateTotpCode,
} from './authValidation';

test('validateFullName requires name and surname', () => {
  assert.equal(validateFullName('').valid, false);
  assert.equal(validateFullName('Lucas').valid, false);
  assert.equal(validateFullName('Lucas Andrade').valid, true);
});

test('validateAuthEmail rejects malformed emails and accepts valid ones', () => {
  assert.equal(validateAuthEmail('').valid, false);
  assert.equal(validateAuthEmail('sem-arroba.com').valid, false);
  assert.equal(validateAuthEmail('ana@eagle.com.br').valid, true);
});

test('validatePassword enforces minimum 6 chars and strength meter classifies accurately', () => {
  assert.equal(validatePassword('12345').valid, false);
  assert.equal(validatePassword('123456').valid, true);
  assert.equal(evaluatePasswordStrength('123456').level, 'weak');
  assert.equal(evaluatePasswordStrength('Eagle2026').level, 'medium');
  assert.equal(evaluatePasswordStrength('Eagle#2026Portal!').level, 'strong');
});

test('validateRegistrationInput checks full name, email, password, and confirmation match', () => {
  const mismatch = validateRegistrationInput({
    fullName: 'Marina Costa',
    email: 'marina@marca.com.br',
    password: 'Password123!',
    confirmPassword: 'Password123',
  });
  assert.equal(mismatch.valid, false);

  const ok = validateRegistrationInput({
    fullName: 'Marina Costa',
    email: 'marina@marca.com.br',
    password: 'Password123!',
    confirmPassword: 'Password123!',
  });
  assert.equal(ok.valid, true);
});

test('validateMemberCreationInput validates full name, email, and initial password', () => {
  assert.equal(
    validateMemberCreationInput({ fullName: 'Bruno', email: 'b@c.com', password: 'abc' }).valid,
    false,
  );
  assert.equal(
    validateMemberCreationInput({
      fullName: 'Bruno Ferreira',
      email: 'bruno@empresa.com.br',
      password: 'Eagle#2026',
    }).valid,
    true,
  );
});

test('generateSecurePassword produces a strong password with all character classes', () => {
  const pwd = generateSecurePassword(12);
  assert.equal(pwd.length, 12);
  assert.match(pwd, /[A-Z]/);
  assert.match(pwd, /[a-z]/);
  assert.match(pwd, /\d/);
  assert.match(pwd, /[!@#$%&*]/);
  assert.equal(evaluatePasswordStrength(pwd).level, 'strong');
});

test('validateInviteInput validates full name and email without password', () => {
  assert.equal(validateInviteInput({ fullName: 'Ana', email: 'ana@marca.com' }).valid, false);
  assert.equal(validateInviteInput({ fullName: 'Ana Paula', email: 'invalido' }).valid, false);
  assert.equal(validateInviteInput({ fullName: 'Ana Paula', email: 'ana@marca.com' }).valid, true);
});

test('mapSupabaseAuthError translates common Supabase Auth messages', () => {
  assert.match(mapSupabaseAuthError('Invalid login credentials'), /incorretos/);
  assert.match(mapSupabaseAuthError('Email not confirmed'), /Confirme seu endereço/);
  assert.match(mapSupabaseAuthError('User already registered'), /já está cadastrado/);
  assert.match(mapSupabaseAuthError('Unsupported provider: provider is not enabled'), /Supabase Auth/);
  assert.match(mapSupabaseAuthError('Invalid TOTP code'), /autenticador/);
  assert.match(mapSupabaseAuthError('MFA factor is disabled'), /MFA TOTP/);
});

test('validatePasswordResetUpdate checks length and confirmation match', () => {
  assert.equal(validatePasswordResetUpdate({ password: '123', confirmPassword: '123' }).valid, false);
  assert.equal(
    validatePasswordResetUpdate({ password: 'NewPassword1!', confirmPassword: 'Different1!' }).valid,
    false,
  );
  assert.equal(
    validatePasswordResetUpdate({ password: 'NewPassword1!', confirmPassword: 'NewPassword1!' }).valid,
    true,
  );
});

test('validateTotpCode accepts 6 digits (with optional spaces/hyphens) and rejects invalid codes', () => {
  assert.equal(validateTotpCode('123456').valid, true);
  assert.equal(validateTotpCode('123 456').valid, true);
  assert.equal(validateTotpCode('123-456').valid, true);
  assert.equal(validateTotpCode('12345').valid, false);
  assert.equal(validateTotpCode('12345a').valid, false);
});

test('isUnconfirmedEmailError detects English and Portuguese unconfirmed email errors', () => {
  assert.equal(isUnconfirmedEmailError('Email not confirmed'), true);
  assert.equal(
    isUnconfirmedEmailError('Confirme seu endereço de e-mail pelo link enviado antes de entrar.'),
    true,
  );
  assert.equal(isUnconfirmedEmailError('Invalid login credentials'), false);
});

test('sanitizeInviteErrorMessage never reveals invited email addresses', () => {
  const sanitizedLegacy = sanitizeInviteErrorMessage(
    'Este convite foi emitido para outro endereço de e-mail (secreto@cliente.com.br).',
  );
  assert.equal(sanitizedLegacy, 'Convite inválido ou não corresponde a esta conta.');
  assert.equal(sanitizedLegacy.includes('secreto@cliente.com.br'), false);

  const sanitizedAnyEmail = sanitizeInviteErrorMessage('Convite para outro@dominio.com falhou');
  assert.equal(sanitizedAnyEmail, 'Convite inválido ou não corresponde a esta conta.');
  assert.equal(sanitizedAnyEmail.includes('@'), false);

  assert.equal(
    sanitizeInviteErrorMessage(undefined),
    'Convite inválido ou não corresponde a esta conta.',
  );
});

test('mapSupabaseAuthError translates OAuth error codes and sanitizes token leaks', () => {
  assert.match(mapSupabaseAuthError('access_denied'), /cancelado ou negado/);
  assert.match(mapSupabaseAuthError('provider_disabled'), /Supabase Auth/);
  assert.match(mapSupabaseAuthError('bad_oauth_callback'), /expirou ou ficou inválida/);
  assert.match(mapSupabaseAuthError('flow_state_not_found'), /expirou ou ficou inválida/);
  assert.match(mapSupabaseAuthError('identity_already_exists'), /outro método/);
  assert.match(mapSupabaseAuthError('server_error'), /login com Google/);

  const tokenLeak = mapSupabaseAuthError('unexpected access_token=ya29.secret_token');
  assert.equal(tokenLeak.includes('ya29.secret_token'), false);
  assert.match(tokenLeak, /Não foi possível concluir/);
});

test('parseOAuthRedirectError parses query and hash errors, cleans only error params, and never exposes raw text', () => {
  const fromQuery = parseOAuthRedirectError(
    '?utm_source=email&error=access_denied&error_code=access_denied&error_description=User+denied+access',
    '',
  );
  assert.equal(fromQuery.hasError, true);
  assert.equal(fromQuery.hasErrorParams, true);
  assert.match(fromQuery.message ?? '', /cancelado ou negado/);
  assert.equal(fromQuery.cleanedSearch, '?utm_source=email');
  assert.equal(fromQuery.cleanedHash, '');

  const fromHash = parseOAuthRedirectError(
    '?invite_keep=1',
    '#error=server_error&error_code=unexpected_failure&error_description=raw_internal_secret_token_123',
  );
  assert.equal(fromHash.hasError, true);
  assert.equal(fromHash.hasErrorParams, true);
  assert.match(fromHash.message ?? '', /login com Google/);
  assert.equal(fromHash.message?.includes('raw_internal_secret_token_123'), false);
  assert.equal(fromHash.cleanedSearch, '?invite_keep=1');
  assert.equal(fromHash.cleanedHash, '');

  const unknownRaw = parseOAuthRedirectError(
    '?error=unknown_provider_fault&error_description=internal_stack_trace_xyz',
    '',
  );
  assert.equal(unknownRaw.hasError, true);
  assert.equal(unknownRaw.message?.includes('internal_stack_trace_xyz'), false);
  assert.equal(unknownRaw.message?.includes('unknown_provider_fault'), false);
  assert.equal(unknownRaw.message, 'Não foi possível concluir o login com Google. Tente novamente.');

  const noError = parseOAuthRedirectError('?foo=bar', '#access_token=abc&refresh_token=def');
  assert.equal(noError.hasError, false);
  assert.equal(noError.hasErrorParams, false);
  assert.equal(noError.message, null);
  assert.equal(noError.cleanedSearch, '?foo=bar');
  assert.equal(noError.cleanedHash, '#access_token=abc&refresh_token=def');
});

test('isSupabaseUserEmailConfirmed allows verified Google identity without relaxing email/password rule', () => {
  assert.equal(isSupabaseUserEmailConfirmed(null), false);
  assert.equal(
    isSupabaseUserEmailConfirmed({ email_confirmed_at: '2026-12-09T10:00:00Z', identities: [] }),
    true,
  );
  assert.equal(
    isSupabaseUserEmailConfirmed({
      email_confirmed_at: null,
      identities: [{ provider: 'google', identity_data: { email_verified: true } }],
    }),
    true,
  );
  assert.equal(
    isSupabaseUserEmailConfirmed({
      email_confirmed_at: null,
      identities: [{ provider: 'google', identity_data: { email_verified: false } }],
    }),
    false,
  );
  assert.equal(
    isSupabaseUserEmailConfirmed({
      email_confirmed_at: null,
      identities: [{ provider: 'email', identity_data: { email_verified: true } }],
    }),
    false,
  );
});

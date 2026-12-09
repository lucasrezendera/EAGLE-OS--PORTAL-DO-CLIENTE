import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  mapFirebaseAuthError,
  validateAuthEmail,
  validateFullName,
  validateMemberCreationInput,
  validatePassword,
  validateRegistrationInput,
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

test('mapFirebaseAuthError translates auth/operation-not-allowed with actionable console guidance', () => {
  const msg = mapFirebaseAuthError('auth/operation-not-allowed', 'gen-lang-client-0660381066');
  assert.match(msg, /E-mail\/senha/);
  assert.match(msg, /gen-lang-client-0660381066/);
  assert.match(mapFirebaseAuthError('auth/email-already-in-use'), /já está cadastrado/);
  assert.match(mapFirebaseAuthError('auth/invalid-credential'), /incorretos/);
});

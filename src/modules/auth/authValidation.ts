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

export function mapFirebaseAuthError(code: string | undefined, projectId?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado em uma conta. Tente entrar com sua senha ou use outro e-mail.';
    case 'auth/invalid-email':
      return 'O endereço de e-mail informado é inválido.';
    case 'auth/weak-password':
      return 'A senha escolhida é muito fraca. Utilize pelo menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada pelo administrador.';
    case 'auth/network-request-failed':
      return 'Sem conexão com o servidor de autenticação. Verifique sua internet.';
    case 'auth/operation-not-allowed':
      return projectId
        ? `O login por E-mail e Senha ainda precisa ser ativado no Firebase Console (Authentication > Sign-in method > E-mail/senha no projeto ${projectId}).`
        : 'O login por E-mail e Senha ainda precisa ser ativado no Firebase Console (Authentication > Sign-in method > E-mail/senha).';
    case 'auth/popup-closed-by-user':
      return 'A janela de login do Google foi fechada antes da conclusão.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou o popup de login. Permita popups para continuar.';
    case 'auth/unauthorized-domain':
      return 'Este domínio não está autorizado no Firebase Authentication.';
    default:
      return 'Não foi possível concluir a autenticação. Tente novamente.';
  }
}

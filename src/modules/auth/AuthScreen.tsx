import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { EagleLogo } from '../../shared/ui';
import { useSession } from '../../app/providers';
import { ThemeToggle } from '../../app/layout/ThemeToggle';
import { CaptchaWidget, IS_CAPTCHA_ENABLED } from './CaptchaWidget';
import {
  evaluatePasswordStrength,
  validateAuthEmail,
  validatePassword,
  validatePasswordResetUpdate,
  validateRegistrationInput,
  validateTotpCode,
} from './authValidation';

const HERO_IMAGE = '/src/assets/images/eagle_login_sculpture_1796559584733.jpg';

type AuthMode = 'login' | 'register' | 'reset';

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.69-3.77H1.38v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.37 14.32A7.2 7.2 0 0 1 5 12c0-.8.14-1.58.37-2.32V6.59H1.38A12 12 0 0 0 0 12c0 1.94.46 3.77 1.38 5.41l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.38 6.59l3.99 3.09A7.17 7.17 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

export function AuthScreen() {
  const {
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendConfirmationEmail,
    clearPendingConfirmation,
    updateRecoveryPassword,
    verifyMfaLogin,
    signInWithGoogle,
    logout,
    clearAuthError,
    authLoading,
    authError,
    pendingConfirmationEmail,
    passwordRecoveryRequired,
    mfaRequired,
  } = useSession();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const displayedError = localError ?? authError;
  const strength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setResetSent(false);
    setResendSuccess(false);
    setCaptchaResetSignal((prev) => prev + 1);
    clearPendingConfirmation();
    clearAuthError();
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmationEmail || authLoading || resendCooldown > 0) return;
    setLocalError(null);
    setResendSuccess(false);
    const res = await resendConfirmationEmail(pendingConfirmationEmail);
    if (res.ok) {
      setResendSuccess(true);
      setResendCooldown(60);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setLocalError(null);
    clearAuthError();
    const check = validatePasswordResetUpdate({ password, confirmPassword });
    if (!check.valid) {
      setLocalError(check.message ?? 'Revise a nova senha.');
      return;
    }
    const res = await updateRecoveryPassword(password);
    if (res.ok) {
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setLocalError(null);
    clearAuthError();
    const check = validateTotpCode(totpCode);
    if (!check.valid) {
      setLocalError(check.message ?? 'Informe o código de 6 dígitos.');
      return;
    }
    await verifyMfaLogin(totpCode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    setLocalError(null);
    setResetSent(false);
    clearAuthError();

    if (mode === 'login') {
      const emailCheck = validateAuthEmail(email);
      if (!emailCheck.valid) {
        setLocalError(emailCheck.message ?? 'Informe um e-mail válido.');
        return;
      }
      const passwordCheck = validatePassword(password);
      if (!passwordCheck.valid) {
        setLocalError(passwordCheck.message ?? 'Informe sua senha.');
        return;
      }
      if (IS_CAPTCHA_ENABLED && !captchaToken) {
        setLocalError('Complete a verificação anti-robô antes de entrar.');
        return;
      }
      const res = await signInWithEmail(email, password, captchaToken ?? undefined);
      if (!res.ok) setCaptchaResetSignal((prev) => prev + 1);
      return;
    }

    if (mode === 'register') {
      const validation = validateRegistrationInput({
        fullName,
        email,
        password,
        confirmPassword,
      });
      if (!validation.valid) {
        setLocalError(validation.message ?? 'Revise os campos do cadastro.');
        return;
      }
      if (IS_CAPTCHA_ENABLED && !captchaToken) {
        setLocalError('Complete a verificação anti-robô antes de criar sua conta.');
        return;
      }
      const res = await registerWithEmail({
        fullName,
        email,
        password,
        captchaToken: captchaToken ?? undefined,
      });
      if (!res.ok) setCaptchaResetSignal((prev) => prev + 1);
      return;
    }

    // Reset mode
    const emailCheck = validateAuthEmail(email);
    if (!emailCheck.valid) {
      setLocalError(emailCheck.message ?? 'Informe um e-mail válido.');
      return;
    }
    if (IS_CAPTCHA_ENABLED && !captchaToken) {
      setLocalError('Complete a verificação anti-robô antes de enviar o link.');
      return;
    }
    const result = await sendPasswordReset(email, captchaToken ?? undefined);
    setCaptchaResetSignal((prev) => prev + 1);
    if (result.ok) {
      setResetSent(true);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink-primary grid grid-cols-1 lg:grid-cols-12 p-4 sm:p-6 gap-6">
      {/* Left Architectural Editorial Showcase */}
      <div className="media-dark-surface relative lg:col-span-7 min-h-[260px] lg:min-h-[calc(100vh-48px)] rounded-[30px] overflow-hidden bg-surface border border-white/[0.06] flex flex-col justify-between p-7 sm:p-10">
        <img
          src={HERO_IMAGE}
          alt="Escultura visual EAGLE — lâminas de titânio escovado e anéis de vidro em fundo escuro"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-canvas/40 via-transparent to-canvas/85"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <EagleLogo size={26} />
          <span className="text-[13px] font-normal text-ink-strong/80">Portal do Cliente</span>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="text-[26px] sm:text-[38px] lg:text-[44px] font-light text-ink-strong tracking-tight leading-[1.12]">
            Sua operação criativa e de performance em tempo real.
          </h1>
        </div>
      </div>

      {/* Right Borderless Auth Column */}
      <div className="lg:col-span-5 relative flex flex-col justify-center px-3 py-4 sm:px-8">
        <div className="flex justify-end mb-4 lg:mb-0 lg:absolute lg:top-2 lg:right-2">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-[400px] mx-auto space-y-6">
          {passwordRecoveryRequired ? (
            <form onSubmit={(e) => void handleRecoverySubmit(e)} className="space-y-5" noValidate>
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent mb-2">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h2 className="text-[28px] font-normal text-ink-strong tracking-tight leading-tight">
                  Definir nova senha
                </h2>
                <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                  Escolha uma nova senha para sua conta no Portal Eagle OS.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-new-password"
                  className="block text-[12.5px] font-medium text-ink-primary"
                >
                  Nova senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full h-11 pl-10 pr-11 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[13.5px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="w-8 h-8 rounded-full text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password.length > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          strength.level === 'weak'
                            ? 'bg-status-danger'
                            : strength.level === 'medium'
                              ? 'bg-status-warning'
                              : 'bg-status-success'
                        }`}
                      />
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          strength.level === 'medium'
                            ? 'bg-status-warning'
                            : strength.level === 'strong'
                              ? 'bg-status-success'
                              : 'bg-white/[0.08]'
                        }`}
                      />
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          strength.level === 'strong' ? 'bg-status-success' : 'bg-white/[0.08]'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-ink-secondary">
                      Força: {strength.label}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-new-password"
                  className="block text-[12.5px] font-medium text-ink-primary"
                >
                  Confirmar nova senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Repita a nova senha"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[13.5px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                    required
                  />
                </div>
              </div>

              {displayedError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-4 py-3 text-[12.5px] text-status-danger leading-relaxed"
                >
                  <p>{displayedError}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-12 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 disabled:opacity-60 font-medium text-[14px] inline-flex items-center justify-center gap-2.5 transition-opacity cursor-pointer px-5"
              >
                <span>{authLoading ? 'Salvando senha...' : 'Salvar nova senha'}</span>
                {!authLoading && <ArrowRight className="w-4 h-4 opacity-80" />}
              </button>
            </form>
          ) : mfaRequired ? (
            <form onSubmit={(e) => void handleMfaSubmit(e)} className="space-y-5" noValidate>
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent mb-2">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h2 className="text-[28px] font-normal text-ink-strong tracking-tight leading-tight">
                  Verificação em duas etapas
                </h2>
                <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                  Sua conta está protegida por 2FA. Digite o código de 6 dígitos do seu aplicativo autenticador.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-mfa-code"
                  className="block text-[12.5px] font-medium text-ink-primary"
                >
                  Código do autenticador
                </label>
                <input
                  id="auth-mfa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={totpCode}
                  onChange={(e) => {
                    setTotpCode(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="000000"
                  className="w-full h-12 px-4 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[18px] tracking-[0.28em] text-center font-mono text-ink-strong placeholder:text-ink-secondary/45 transition-colors"
                  required
                />
              </div>

              {displayedError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-4 py-3 text-[12.5px] text-status-danger leading-relaxed"
                >
                  <p>{displayedError}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full h-12 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 disabled:opacity-60 font-medium text-[14px] inline-flex items-center justify-center gap-2.5 transition-opacity cursor-pointer px-5"
              >
                <span>{authLoading ? 'Verificando...' : 'Verificar e entrar'}</span>
                {!authLoading && <ArrowRight className="w-4 h-4 opacity-80" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTotpCode('');
                  void logout();
                }}
                className="w-full h-10 rounded-full text-[13px] font-medium text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
              >
                Sair e entrar com outra conta
              </button>
            </form>
          ) : pendingConfirmationEmail ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent mb-2">
                  <Mail className="w-5 h-5" />
                </div>
                <h2 className="text-[28px] font-normal text-ink-strong tracking-tight leading-tight">
                  Confirme seu e-mail
                </h2>
                <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                  Enviamos um link de confirmação para{' '}
                  <strong className="text-ink-strong">{pendingConfirmationEmail}</strong>. Abra o
                  e-mail e clique no link para ativar seu acesso ao portal.
                </p>
              </div>

              <div className="rounded-2xl bg-surface border border-white/[0.08] p-4 text-[12.5px] text-ink-secondary space-y-1.5 leading-relaxed">
                <p>Não encontrou na caixa de entrada?</p>
                <p>Verifique a pasta de spam ou promoções, ou solicite um novo envio abaixo.</p>
              </div>

              {displayedError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-4 py-3 text-[12.5px] text-status-danger leading-relaxed"
                >
                  <p>{displayedError}</p>
                </div>
              )}

              {resendSuccess && (
                <div
                  role="status"
                  className="rounded-2xl bg-status-success/10 border border-status-success/25 px-4 py-3 text-[12.5px] text-status-success flex items-start gap-2.5 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Novo e-mail de confirmação enviado!</span>
                </div>
              )}

              <button
                type="button"
                disabled={authLoading || resendCooldown > 0}
                onClick={() => void handleResendConfirmation()}
                className="w-full h-12 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 disabled:opacity-60 font-medium text-[14px] inline-flex items-center justify-center gap-2.5 transition-opacity cursor-pointer px-5"
              >
                <RefreshCw className={`w-4 h-4 ${authLoading ? 'animate-spin' : ''}`} />
                <span>
                  {resendCooldown > 0
                    ? `Reenviar em ${resendCooldown}s`
                    : authLoading
                      ? 'Reenviando...'
                      : 'Reenviar e-mail de confirmação'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full h-10 rounded-full text-[13px] font-medium text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar para entrar</span>
              </button>
            </div>
          ) : (
          <>
          <div className="space-y-2">
            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-secondary hover:text-accent transition-colors mb-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar para entrar</span>
              </button>
            )}
            <h2 className="text-[30px] font-normal text-ink-strong tracking-tight leading-tight">
              {mode === 'login'
                ? 'Entrar no EAGLE OS'
                : mode === 'register'
                  ? 'Criar sua conta'
                  : 'Recuperar senha'}
            </h2>
            <p className="text-[13.5px] text-ink-secondary leading-relaxed">
              {mode === 'login'
                ? 'Acesse sua conta com e-mail e senha para acompanhar projetos, aprovações e conversas.'
                : mode === 'register'
                  ? 'Cadastre-se com nome completo, e-mail e senha para gerenciar ou criar workspaces.'
                  : 'Informe seu e-mail cadastrado para receber o link de redefinição de senha.'}
            </p>
          </div>

          {mode !== 'reset' && (
            <div
              role="tablist"
              aria-label="Modo de acesso"
              className="grid grid-cols-2 p-1 rounded-full bg-surface border border-white/[0.08]"
            >
              {(
                [
                  { value: 'login', label: 'Entrar' },
                  { value: 'register', label: 'Criar conta' },
                ] as const
              ).map((tabOption) => {
                const active = mode === tabOption.value;
                return (
                  <button
                    key={tabOption.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchMode(tabOption.value)}
                    className={`h-9 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-contrast text-ink-on-accent shadow-xs'
                        : 'text-ink-secondary hover:text-ink-strong'
                    }`}
                  >
                    {tabOption.label}
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-fullname"
                  className="block text-[12.5px] font-medium text-ink-primary"
                >
                  Nome completo
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Ex.: Mariana Ferreira"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[13.5px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-[12.5px] font-medium text-ink-primary"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="voce@empresa.com.br"
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[13.5px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                  required
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="block text-[12.5px] font-medium text-ink-primary"
                  >
                    Senha
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[12px] font-medium text-accent hover:underline cursor-pointer"
                    >
                      Esqueci minha senha
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Digite sua senha'}
                    className="w-full h-11 pl-10 pr-11 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[13.5px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="w-8 h-8 rounded-full text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {mode === 'register' && password.length > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          strength.level === 'weak'
                            ? 'bg-status-danger'
                            : strength.level === 'medium'
                              ? 'bg-status-warning'
                              : 'bg-status-success'
                        }`}
                      />
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          strength.level === 'medium'
                            ? 'bg-status-warning'
                            : strength.level === 'strong'
                              ? 'bg-status-success'
                              : 'bg-white/[0.08]'
                        }`}
                      />
                      <span
                        className={`h-1 rounded-full transition-colors ${
                          strength.level === 'strong' ? 'bg-status-success' : 'bg-white/[0.08]'
                        }`}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-ink-secondary">
                      Força: {strength.label}
                    </span>
                  </div>
                )}
              </div>
            )}

            {mode === 'register' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-[12.5px] font-medium text-ink-primary"
                >
                  Confirmar senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Repita sua senha"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl bg-surface border border-white/[0.1] hover:border-white/[0.18] focus:border-accent focus:outline-none text-[13.5px] text-ink-strong placeholder:text-ink-secondary/65 transition-colors"
                    required
                  />
                </div>
              </div>
            )}

            {displayedError && (
              <div
                role="alert"
                className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-4 py-3 text-[12.5px] text-status-danger leading-relaxed"
              >
                <p>{displayedError}</p>
              </div>
            )}

            {resetSent && (
              <div
                role="status"
                className="rounded-2xl bg-status-success/10 border border-status-success/25 px-4 py-3 text-[12.5px] text-status-success flex items-start gap-2.5 leading-relaxed"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Enviamos um link de redefinição para <strong>{email.trim()}</strong>. Confira sua caixa de entrada e spam.
                </span>
              </div>
            )}

            <CaptchaWidget
              onTokenChange={setCaptchaToken}
              resetSignal={captchaResetSignal}
            />

            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-12 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 disabled:opacity-60 font-medium text-[14px] inline-flex items-center justify-center gap-2.5 transition-opacity cursor-pointer px-5"
            >
              <span>
                {authLoading
                  ? mode === 'login'
                    ? 'Entrando...'
                    : mode === 'register'
                      ? 'Criando conta...'
                      : 'Enviando link...'
                  : mode === 'login'
                    ? 'Entrar'
                    : mode === 'register'
                      ? 'Criar conta'
                      : 'Enviar link de recuperação'}
              </span>
              {!authLoading && <ArrowRight className="w-4 h-4 opacity-80" />}
            </button>
          </form>

          {mode !== 'reset' && (
            <>
              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-white/[0.08]" />
                <span className="px-3 text-[11.5px] text-ink-secondary">ou</span>
                <div className="flex-1 border-t border-white/[0.08]" />
              </div>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogle()}
                className="w-full h-11 rounded-full bg-surface hover:bg-elevated border border-white/[0.1] disabled:opacity-60 text-ink-strong font-medium text-[13.5px] inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer px-5"
              >
                <GoogleGlyph />
                <span>Continuar com Google</span>
              </button>
            </>
          )}
          </>
          )}

          <div className="pt-2 flex items-center justify-center gap-3 text-[12px] text-ink-secondary">
            <a
              href="/privacidade"
              className="hover:text-ink-strong underline underline-offset-4 transition-colors"
            >
              Política de Privacidade
            </a>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <a
              href="/termos"
              className="hover:text-ink-strong underline underline-offset-4 transition-colors"
            >
              Termos de Uso
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { EagleMark } from '../../shared/ui';
import { useSession } from '../../app/providers';
import { ThemeToggle } from '../../app/layout/ThemeToggle';
import { FIREBASE_CONFIG_META } from '../../app/firebase/config';
import {
  evaluatePasswordStrength,
  validateAuthEmail,
  validatePassword,
  validateRegistrationInput,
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
    signInWithGoogle,
    clearAuthError,
    authLoading,
    authError,
  } = useSession();

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const displayedError = localError ?? authError;
  const strength = evaluatePasswordStrength(password);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setResetSent(false);
    clearAuthError();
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
      await signInWithEmail(email, password);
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
      await registerWithEmail({ fullName, email, password });
      return;
    }

    // Reset mode
    const emailCheck = validateAuthEmail(email);
    if (!emailCheck.valid) {
      setLocalError(emailCheck.message ?? 'Informe um e-mail válido.');
      return;
    }
    const result = await sendPasswordReset(email);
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
          <div className="inline-flex items-center gap-2">
            <EagleMark size={22} />
            <span className="text-[17px] font-semibold tracking-tight text-ink-strong lowercase">
              eagle
            </span>
          </div>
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
                className="rounded-2xl bg-status-danger/10 border border-status-danger/25 px-4 py-3 text-[12.5px] text-status-danger leading-relaxed space-y-1.5"
              >
                <p>{displayedError}</p>
                {displayedError.includes('E-mail/senha') && (
                  <a
                    href={FIREBASE_CONFIG_META.authConsoleUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline font-medium text-status-danger"
                  >
                    Abrir Firebase Authentication Console
                  </a>
                )}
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
        </div>
      </div>
    </div>
  );
}

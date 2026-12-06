import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, KeyRound, MailCheck, ArrowLeft } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { EagleMark } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { TextInput } from '../../components/ui/Input';
import { validateEmail, validateRequired } from '../../utils/validators';
import { DEMO_MEDIA, DEMO_USERS } from '../../data/demoData';

type AuthMode = 'login' | 'two_factor' | 'recovery' | 'recovery_sent';

export function AuthScreen() {
  const { loginAsUser } = usePortal();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('helena@verticearq.com.br');
  const [password, setPassword] = useState('Eagle@2026');
  const [code, setCode] = useState('482910');
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emailCheck = validateEmail(email);
    const passCheck = validateRequired(password, 'sua senha');
    if (!emailCheck.valid || !passCheck.valid) {
      setErrors({ email: emailCheck.message, password: passCheck.message });
      return;
    }
    setErrors({});
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setMode('two_factor');
    }, 260);
  };

  const handleVerifyTwoFactor = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.replace(/\D/g, '').length !== 6) {
      setErrors({ code: 'Informe o código numérico de 6 dígitos enviado ao seu autenticador.' });
      return;
    }
    setErrors({});
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      loginAsUser(email);
    }, 220);
  };

  const handleRecoverySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      setErrors({ email: emailCheck.message });
      return;
    }
    setErrors({});
    setMode('recovery_sent');
  };

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#E6E9ED] grid lg:grid-cols-12">
      {/* Left Studio Visual Showcase (Inspired by Ref 1 & 2) */}
      <div className="hidden lg:flex lg:col-span-7 p-6">
        <div className="relative w-full rounded-[28px] overflow-hidden border border-white/[0.07] bg-[#151922] flex flex-col justify-between">
          <img
            src={DEMO_MEDIA.verticeVideo}
            alt="Campanha Casa Brisa produzida pela EAGLE Digital House"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1115] via-[#0F1115]/45 to-[#0F1115]/25" />

          <div className="relative z-10 p-8 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <EagleMark className="w-7 h-7" />
              <span className="text-[18px] font-bold tracking-tight text-[#F2F4F7]">EAGLE OS</span>
            </div>
            <span className="text-[13px] text-[#E6E9ED]/85">EAGLE Digital House</span>
          </div>

          <div className="relative z-10 p-8 max-w-xl">
            <p className="text-[13px] text-[#9FDCE6] font-medium mb-2">
              Portal do Cliente · Ambiente demonstrativo
            </p>
            <h1 className="text-[34px] font-semibold text-[#F2F4F7] leading-[1.15]">
              Projetos, aprovações criativas, calendário e resultados em um só lugar.
            </h1>
            <p className="text-[15px] text-[#E6E9ED]/80 mt-4 leading-relaxed">
              Acompanhe entregas em tempo real, aprove peças com histórico de versões e consulte
              faturas e notas fiscais com acesso exclusivo para sua empresa.
            </p>
          </div>
        </div>
      </div>

      {/* Right Authentication Column */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <EagleMark className="w-6 h-6" />
            <span className="text-[17px] font-bold text-[#F2F4F7]">EAGLE OS</span>
          </div>

          {mode === 'login' && (
            <div>
              <h2 className="text-[26px] font-semibold text-[#F2F4F7]">Entrar no portal</h2>
              <p className="text-[14px] text-[#A3AEBA] mt-1.5">
                Acesso individual protegido por empresa e nível de permissão.
              </p>

              <form onSubmit={handleLoginSubmit} noValidate className="mt-7 space-y-4">
                <TextInput
                  label="E-mail corporativo"
                  type="email"
                  required
                  value={email}
                  onValueChange={setEmail}
                  error={errors.email}
                  placeholder="nome@empresa.com.br"
                  autoComplete="email"
                />
                <TextInput
                  label="Senha"
                  type="password"
                  required
                  value={password}
                  onValueChange={setPassword}
                  error={errors.password}
                  autoComplete="current-password"
                />

                <div className="flex items-center justify-between text-[13px] pt-1">
                  <span className="text-[#A3AEBA] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#9FDCE6]" aria-hidden="true" />
                    <span>Verificação em 2 etapas ativa</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrors({});
                      setMode('recovery');
                    }}
                    className="text-[#9FDCE6] hover:text-[#C9EEF5] font-medium"
                  >
                    Esqueci minha senha
                  </button>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  className="w-full mt-2"
                >
                  Continuar com segurança
                </Button>
              </form>

              {/* Quick Demo Account Selector */}
              <div className="mt-8 pt-6 border-t border-white/[0.06]">
                <p className="text-[12px] text-[#A3AEBA] mb-3">
                  Perfis demonstrativos disponíveis para teste rápido
                </p>
                <div className="space-y-2">
                  {DEMO_USERS.slice(0, 3).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => loginAsUser(u.email)}
                      className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#151922] hover:bg-[#1C2129] border border-white/[0.06] flex items-center justify-between gap-3 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#F2F4F7] truncate">{u.name}</p>
                        <p className="text-[12px] text-[#A3AEBA] truncate">
                          {u.roleLabel} · {u.email}
                        </p>
                      </div>
                      <span className="text-[12px] font-medium text-[#9FDCE6] shrink-0">Entrar</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'two_factor' && (
            <div>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="inline-flex items-center gap-1.5 text-[13px] text-[#A3AEBA] hover:text-[#F2F4F7] mb-5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <div className="w-11 h-11 rounded-2xl bg-[#151922] border border-white/[0.08] flex items-center justify-center text-[#9FDCE6] mb-4">
                <KeyRound className="w-5 h-5" />
              </div>
              <h2 className="text-[24px] font-semibold text-[#F2F4F7]">Verificação de identidade</h2>
              <p className="text-[14px] text-[#A3AEBA] mt-1.5">
                Informe o código de 6 dígitos do seu aplicativo autenticador para acessar a conta{' '}
                <span className="text-[#E6E9ED]">{email}</span>.
              </p>

              <form onSubmit={handleVerifyTwoFactor} noValidate className="mt-6 space-y-4">
                <TextInput
                  label="Código de verificação"
                  required
                  value={code}
                  onValueChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                  error={errors.code}
                  helpText="Código demonstrativo preenchido para agilizar a avaliação."
                  className="font-mono tracking-[0.25em] text-center text-[18px]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  className="w-full"
                >
                  Confirmar e acessar portal
                </Button>
              </form>
            </div>
          )}

          {mode === 'recovery' && (
            <div>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="inline-flex items-center gap-1.5 text-[13px] text-[#A3AEBA] hover:text-[#F2F4F7] mb-5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar ao login</span>
              </button>
              <h2 className="text-[24px] font-semibold text-[#F2F4F7]">Recuperar acesso</h2>
              <p className="text-[14px] text-[#A3AEBA] mt-1.5">
                Enviaremos um link temporário de redefinição para o e-mail cadastrado na sua empresa.
              </p>
              <form onSubmit={handleRecoverySubmit} noValidate className="mt-6 space-y-4">
                <TextInput
                  label="E-mail corporativo"
                  type="email"
                  required
                  value={email}
                  onValueChange={setEmail}
                  error={errors.email}
                />
                <Button type="submit" variant="primary" size="lg" className="w-full">
                  Enviar instruções de recuperação
                </Button>
              </form>
            </div>
          )}

          {mode === 'recovery_sent' && (
            <div className="p-6 rounded-[20px] bg-[#151922] border border-white/[0.06]">
              <div className="w-11 h-11 rounded-2xl bg-[#9FDCE6]/15 text-[#9FDCE6] flex items-center justify-center mb-4">
                <MailCheck className="w-5 h-5" />
              </div>
              <h2 className="text-[20px] font-semibold text-[#F2F4F7]">Link enviado</h2>
              <p className="text-[14px] text-[#A3AEBA] mt-1.5 leading-relaxed">
                Caso o endereço <strong className="text-[#F2F4F7]">{email}</strong> esteja ativo no
                portal, você receberá as orientações de redefinição nos próximos minutos.
              </p>
              <Button variant="secondary" className="mt-5 w-full" onClick={() => setMode('login')}>
                Retornar ao login
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

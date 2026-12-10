import { Clock, LogOut, Mail } from 'lucide-react';
import { Button, EagleLogo } from '../../shared/ui';
import { useSession } from '../../app/providers';
import { ThemeToggle } from '../../app/layout/ThemeToggle';

export function AwaitingAccessScreen() {
  const { currentUser, logout } = useSession();

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-6 py-5 flex items-center justify-between">
        <EagleLogo size={24} />
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void logout()}
            leftIcon={<LogOut className="w-4 h-4" />}
          >
            Sair
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-lg rounded-[28px] bg-surface border border-white/[0.06] p-7 sm:p-9 space-y-6">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-accent">
            <Clock className="w-5 h-5" />
          </div>

          <div className="space-y-2">
            <p className="text-[12px] font-medium text-accent">
              Bem-vindo(a), {currentUser.name || currentUser.email}
            </p>
            <h1 className="text-[28px] sm:text-[32px] font-normal text-ink-strong tracking-tight leading-tight">
              Aguardando acesso
            </h1>
            <p className="text-[14px] text-ink-secondary leading-relaxed">
              Sua conta já está autenticada, mas ainda não possui vínculo com nenhuma marca no portal. A equipe da Eagle precisa enviar um convite para liberar o acesso ao seu workspace.
            </p>
          </div>

          {currentUser.email && (
            <div className="rounded-2xl bg-canvas/60 border border-white/[0.06] px-4 py-3 space-y-1">
              <p className="text-[11.5px] uppercase tracking-wider text-ink-secondary">
                Conta conectada
              </p>
              <p className="text-[13.5px] font-medium text-ink-strong break-all">
                {currentUser.email}
              </p>
            </div>
          )}

          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-4 py-3.5 flex items-start gap-3">
            <Mail className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <p className="text-[13px] text-ink-secondary leading-relaxed">
              Precisa de acesso agora ou entrou com outro e-mail? Fale com nossa equipe em{' '}
              <a
                href="mailto:lucas@eagledigitalhouse.com"
                className="text-ink-strong underline underline-offset-4 hover:text-accent transition-colors"
              >
                lucas@eagledigitalhouse.com
              </a>
              .
            </p>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full h-11 rounded-full bg-surface hover:bg-elevated border border-white/[0.1] text-ink-strong font-medium text-[13.5px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer px-5"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair desta conta</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

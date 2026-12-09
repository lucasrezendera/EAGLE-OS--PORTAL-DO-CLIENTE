import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { EagleMark } from '../../shared/ui';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message ?? 'Erro inesperado na aplicação.';
    const lower = raw.toLowerCase();
    return {
      hasError: true,
      message: raw,
      isPermissionError:
        lower.includes('permission') || lower.includes('insufficient permissions'),
      isQuotaError: lower.includes('quota exceeded') || lower.includes('resource-exhausted'),
    };
  }

  componentDidCatch(error: Error) {
    console.error('[EAGLE OS ErrorBoundary]', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-canvas text-ink-primary flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[28px] bg-surface border border-white/[0.08] p-7 space-y-5 shadow-[var(--shadow-floating)]">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2">
              <EagleMark size={20} />
              <span className="text-[15px] font-semibold text-ink-strong lowercase">eagle</span>
            </div>
            <span className="w-9 h-9 rounded-full bg-status-danger/15 text-status-danger inline-flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-[19px] font-semibold text-ink-strong">
              {this.state.isQuotaError
                ? 'Limite diário do banco atingido'
                : this.state.isPermissionError
                  ? 'Permissão insuficiente para esta operação'
                  : 'Algo interrompeu esta tela'}
            </h1>
            <p className="text-[13px] text-ink-secondary leading-relaxed">
              {this.state.isQuotaError
                ? 'A cota diária gratuita do Firestore foi atingida e será reiniciada à meia-noite (horário do Pacífico).'
                : this.state.isPermissionError
                  ? 'Sua conta não possui autorização para ler ou gravar este recurso nesta marca. Verifique seu nível de acesso em Configurações.'
                  : 'Ocorreu uma falha de comunicação com os dados em nuvem. Recarregue para restabelecer a sessão.'}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-4 rounded-full bg-contrast text-ink-on-accent text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recarregar portal</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

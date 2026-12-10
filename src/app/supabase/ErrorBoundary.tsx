import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Portal ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-ink-primary flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[24px] bg-surface border border-white/[0.08] p-7 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-status-danger/10 text-status-danger flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-[18px] font-medium text-ink-strong">
                Algo saiu do esperado
              </h1>
              <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                {this.state.error?.message ||
                  'Não foi possível sincronizar esta tela com o servidor.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-10 rounded-full bg-contrast text-ink-on-accent text-[13px] font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recarregar portal</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

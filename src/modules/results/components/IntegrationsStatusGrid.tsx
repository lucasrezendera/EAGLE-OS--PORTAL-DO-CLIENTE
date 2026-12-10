import { Component, type ReactNode } from 'react';
import { ArrowLeftRight, CheckCircle2, Link2, PlugZap, RefreshCw, Unlink } from 'lucide-react';
import { Button } from '../../../shared/ui/Button';
import { StatusIndicator, type StatusDescriptor } from '../../../shared/ui/StatusIndicator';
import { Surface } from '../../../shared/ui/Surface';
import {
  formatLastSyncRelative,
  type IntegrationProviderId,
  type IntegrationStatusSnapshot,
} from '../integrations';

function ProviderLogo({ id }: { id: IntegrationProviderId }) {
  if (id === 'google_ads') {
    return (
      <span className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
          <path d="M3.6 17.5 9.8 6.8l3.5 2-6.2 10.7a2 2 0 0 1-3.5-2Z" fill="#FBBC04" />
          <path d="M14.2 6.8 20.4 17.5a2 2 0 0 1-3.5 2L10.7 8.8l3.5-2Z" fill="#4285F4" />
          <circle cx="5.4" cy="18.5" r="2.1" fill="#34A853" />
        </svg>
      </span>
    );
  }

  if (id === 'ga4') {
    return (
      <span className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
          <rect x="16" y="4" width="3.5" height="16" rx="1.75" fill="#F9AB00" />
          <rect x="10.25" y="10" width="3.5" height="10" rx="1.75" fill="#E37400" />
          <circle cx="6.25" cy="18" r="2" fill="#E37400" />
        </svg>
      </span>
    );
  }

  if (id === 'meta_ads') {
    return (
      <span className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
          <path
            d="M4.5 14.5c0-3.2 2-6 4.3-6 1.7 0 2.8 1.3 3.2 2.4.4-1.1 1.5-2.4 3.2-2.4 2.3 0 4.3 2.8 4.3 6 0 2.2-1.3 3.5-3 3.5-1.5 0-2.5-1-3.8-3.1l-.7-1.2-.7 1.2C10 17 9 18 7.5 18c-1.7 0-3-1.3-3-3.5Z"
            fill="none"
            stroke="#0668E1"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <span className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center shrink-0">
      <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="5"
          fill="none"
          stroke="#E1306C"
          strokeWidth="1.9"
        />
        <circle cx="12" cy="12" r="4" fill="none" stroke="#E1306C" strokeWidth="1.9" />
        <circle cx="17.2" cy="6.8" r="1.1" fill="#E1306C" />
      </svg>
    </span>
  );
}

function buildStatusDescriptor(item: IntegrationStatusSnapshot): StatusDescriptor {
  if (!item.available) {
    return { label: 'Em breve', tone: 'neutral' };
  }
  if (item.status === 'connected') {
    return { label: 'Conectado', tone: 'success' };
  }
  if (item.status === 'pending_account') {
    return { label: 'Selecionar conta', tone: 'warning' };
  }
  if (item.status === 'expired' || item.status === 'revoked') {
    return { label: 'Reconectar', tone: 'warning' };
  }
  if (item.status === 'error') {
    return { label: 'Atenção', tone: 'danger' };
  }
  return { label: 'Não conectado', tone: 'neutral' };
}

interface ConnectorCardErrorBoundaryProps {
  children: ReactNode;
}

interface ConnectorCardErrorBoundaryState {
  hasError: boolean;
}

class ConnectorCardErrorBoundary extends Component<
  ConnectorCardErrorBoundaryProps,
  ConnectorCardErrorBoundaryState
> {
  state: ConnectorCardErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ConnectorCardErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 rounded-2xl border bg-elevated/30 border-white/[0.06] flex items-center justify-center min-h-[140px]">
          <p className="text-[12px] text-ink-secondary text-center [text-wrap:balance]">
            Não foi possível exibir este conector.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface IntegrationsStatusGridProps {
  providers: IntegrationStatusSnapshot[];
  busyProvider?: IntegrationProviderId | null;
  syncingProvider?: IntegrationProviderId | null;
  onConnect?: (item: IntegrationStatusSnapshot) => void;
  onRequestDisconnect?: (item: IntegrationStatusSnapshot) => void;
  onOpenAccountPicker?: (item: IntegrationStatusSnapshot) => void;
  onSyncNow?: (providerId: IntegrationProviderId) => void;
  embedded?: boolean;
}

export function IntegrationsStatusGrid({
  providers,
  busyProvider = null,
  syncingProvider = null,
  onConnect,
  onRequestDisconnect,
  onOpenAccountPicker,
  onSyncNow,
  embedded = false,
}: IntegrationsStatusGridProps) {
  const connectedCount = providers.filter((item) => item.status === 'connected').length;

  const gridContent = (
    <div
      className={
        embedded
          ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
          : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5'
      }
    >
      {providers.map((item) => {
        const isBusy = busyProvider === item.id;
        const isSyncing = syncingProvider === item.id;
        const descriptor = buildStatusDescriptor(item);
        const lastSyncText = formatLastSyncRelative(item.lastSyncedAt);
        const needsReconnect = item.status === 'expired' || item.status === 'revoked';
        const hasSyncError = item.status === 'error';
        const showAccountBox =
          (item.status === 'connected' || item.status === 'error') && Boolean(item.accountName);

        return (
          <ConnectorCardErrorBoundary key={item.id}>
            <div
              className={`p-4 sm:p-5 rounded-2xl border flex flex-col justify-between gap-4 transition-opacity ${
                item.available
                  ? 'bg-elevated/60 border-white/[0.07]'
                  : 'bg-elevated/30 border-white/[0.04] opacity-75'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProviderLogo id={item.id} />
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-semibold text-ink-strong truncate">
                        {item.name}
                      </p>
                      <StatusIndicator descriptor={descriptor} showDot />
                    </div>
                  </div>

                  {!item.available && (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/[0.05] text-ink-secondary border border-white/[0.08]">
                      Em breve
                    </span>
                  )}
                </div>

                <p className="text-[12.5px] text-ink-secondary leading-relaxed [text-wrap:balance]">
                  {item.description}
                </p>

                {showAccountBox && (
                  <div className="rounded-xl bg-canvas/60 border border-white/[0.06] px-3.5 py-2.5 space-y-0.5">
                    <p className="text-[11px] text-ink-secondary">Conta conectada</p>
                    <p className="text-[13px] font-medium text-ink-strong truncate">
                      {item.accountName}
                    </p>
                    {lastSyncText && (
                      <p className="text-[11px] text-ink-secondary/80">{lastSyncText}</p>
                    )}
                  </div>
                )}

                {(needsReconnect || hasSyncError) && (
                  <p className="text-[11.5px] text-status-warning leading-relaxed [text-wrap:balance]">
                    {item.lastError ||
                      (needsReconnect
                        ? 'Reconecte sua conta para continuar atualizando os dados.'
                        : 'Não foi possível atualizar os dados desta conta.')}
                  </p>
                )}
              </div>

              {item.canManage && item.available && (
                <div className="pt-3 border-t border-white/[0.06] space-y-2">
                  {item.status === 'connected' || item.status === 'error' ? (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        fullWidth
                        loading={isSyncing}
                        disabled={isBusy}
                        leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        onClick={() => onSyncNow?.(item.id)}
                      >
                        Sincronizar agora
                      </Button>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy || isSyncing}
                          leftIcon={<ArrowLeftRight className="w-3.5 h-3.5" />}
                          onClick={() => onOpenAccountPicker?.(item)}
                        >
                          Trocar conta
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isBusy || isSyncing}
                          leftIcon={<Unlink className="w-3.5 h-3.5" />}
                          onClick={() => onRequestDisconnect?.(item)}
                        >
                          Desconectar
                        </Button>
                      </div>
                    </>
                  ) : item.status === 'pending_account' ? (
                    <div className="space-y-2">
                      <Button
                        variant="primary"
                        size="sm"
                        fullWidth
                        loading={isBusy}
                        onClick={() => onOpenAccountPicker?.(item)}
                      >
                        Selecionar conta
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        fullWidth
                        disabled={isBusy}
                        onClick={() => onRequestDisconnect?.(item)}
                      >
                        Desconectar
                      </Button>
                    </div>
                  ) : needsReconnect ? (
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      loading={isBusy}
                      leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                      onClick={() => onConnect?.(item)}
                    >
                      Reconectar
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      loading={isBusy}
                      leftIcon={<Link2 className="w-3.5 h-3.5" />}
                      onClick={() => onConnect?.(item)}
                    >
                      Conectar
                    </Button>
                  )}
                </div>
              )}
            </div>
          </ConnectorCardErrorBoundary>
        );
      })}
    </div>
  );

  if (embedded) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium bg-elevated text-ink-secondary border border-white/[0.06]">
            {connectedCount > 0 ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-status-success" />
                <span>
                  {connectedCount === 1
                    ? '1 conta conectada'
                    : `${connectedCount} contas conectadas`}
                </span>
              </>
            ) : (
              <span>Nenhuma conta conectada</span>
            )}
          </span>
        </div>
        {gridContent}
      </div>
    );
  }

  return (
    <Surface padding="lg" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold text-ink-strong inline-flex items-center gap-2">
            <PlugZap className="w-4 h-4 text-accent" />
            <span>Conexões de resultados</span>
          </h2>
          <p className="text-[12px] text-ink-secondary mt-0.5 [text-wrap:balance]">
            Conecte suas contas de anúncio e análise para atualizar os indicadores automaticamente.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-elevated text-ink-secondary border border-white/[0.06]">
          {connectedCount > 0 ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-status-success" />
              <span>
                {connectedCount === 1
                  ? '1 conta conectada'
                  : `${connectedCount} contas conectadas`}
              </span>
            </>
          ) : (
            <span>Nenhuma conta conectada</span>
          )}
        </span>
      </div>

      {gridContent}
    </Surface>
  );
}

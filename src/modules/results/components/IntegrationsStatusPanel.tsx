import { useCallback, useEffect, useState } from 'react';
import { useSession, useToast } from '../../../app/providers';
import { Button, ConfirmDialog, Modal, TextInput } from '../../../shared/ui';
import {
  getDefaultIntegrationStatuses,
  PROVIDER_NAME_MAP,
  resultsIntegrationService,
  type BrandIntegrationDailyRow,
  type BrandIntegrationMediaRow,
  type BrandIntegrationMetricsRow,
  type IntegrationAccountSummary,
  type IntegrationProviderId,
  type IntegrationStatusSnapshot,
} from '../integrations';
import { IntegrationMetricsSummary } from './IntegrationMetricsSummary';
import { IntegrationsStatusGrid } from './IntegrationsStatusGrid';

export { IntegrationsStatusGrid, type IntegrationsStatusGridProps } from './IntegrationsStatusGrid';

export interface IntegrationsStatusPanelProps {
  providers?: IntegrationStatusSnapshot[];
  connectionsModalOpen?: boolean;
  onCloseConnectionsModal?: () => void;
  onConnectedCountChange?: (connectedCount: number, totalCount: number) => void;
  showSummary?: boolean;
}

export function IntegrationsStatusPanel({
  providers: overrideProviders,
  connectionsModalOpen = false,
  onCloseConnectionsModal,
  onConnectedCountChange,
  showSummary = true,
}: IntegrationsStatusPanelProps) {
  const { activeBrand, currentUser, isSystemAdmin } = useSession();
  const { pushToast } = useToast();
  const canManage = isSystemAdmin || currentUser.role === 'admin';

  const [items, setItems] = useState<IntegrationStatusSnapshot[]>(
    () => overrideProviders ?? getDefaultIntegrationStatuses(canManage),
  );
  const [metricsRows, setMetricsRows] = useState<BrandIntegrationMetricsRow[]>([]);
  const [dailyRows, setDailyRows] = useState<BrandIntegrationDailyRow[]>([]);
  const [mediaRows, setMediaRows] = useState<BrandIntegrationMediaRow[]>([]);
  const [busyProvider, setBusyProvider] = useState<IntegrationProviderId | null>(null);
  const [syncingProvider, setSyncingProvider] = useState<IntegrationProviderId | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<IntegrationStatusSnapshot | null>(
    null,
  );

  // Modal de seleção de conta
  const [accountModalProvider, setAccountModalProvider] = useState<IntegrationProviderId | null>(null);
  const [accountChoices, setAccountChoices] = useState<IntegrationAccountSummary[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  // Modal genérico de chave de API
  const [keyModalItem, setKeyModalItem] = useState<IntegrationStatusSnapshot | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const loadStatuses = useCallback(async () => {
    if (overrideProviders) {
      setItems(overrideProviders);
      return;
    }
    const [next, nextMetrics, nextDaily, nextMedia] = await Promise.all([
      resultsIntegrationService.listProviderStatuses(activeBrand.id, canManage),
      resultsIntegrationService.listBrandIntegrationMetrics(activeBrand.id),
      resultsIntegrationService.listBrandIntegrationDaily(activeBrand.id),
      resultsIntegrationService.listBrandIntegrationMedia(activeBrand.id),
    ]);
    setItems(next);
    setMetricsRows(nextMetrics);
    setDailyRows(nextDaily);
    setMediaRows(nextMedia);
    onConnectedCountChange?.(
      next.filter((p) => p.status === 'connected').length,
      next.length,
    );
  }, [activeBrand.id, canManage, onConnectedCountChange, overrideProviders]);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  const openAccountSelectionFlow = useCallback(
    async (providerId: IntegrationProviderId, autoSelectSingle: boolean) => {
      setLoadingAccounts(true);
      setAccountModalProvider(providerId);
      setAccountChoices([]);
      try {
        const res = await resultsIntegrationService.listAccounts(activeBrand.id, providerId);
        if (!res.ok || !res.data) {
          setAccountModalProvider(null);
          pushToast({
            tone: 'error',
            title: 'Não foi possível listar as contas.',
            description: res.message ?? 'Tente novamente em alguns instantes.',
          });
          return;
        }

        const list = res.data.accounts;
        if (list.length === 0) {
          setAccountModalProvider(null);
          pushToast({
            tone: 'info',
            title: 'Nenhuma conta encontrada.',
            description:
              res.data.message ?? 'Verifique se o seu acesso possui uma conta ativa vinculada.',
          });
          return;
        }

        if (autoSelectSingle && list.length === 1) {
          const single = list[0]!;
          const selRes = await resultsIntegrationService.selectAccount(
            activeBrand.id,
            providerId,
            single.id,
          );
          setAccountModalProvider(null);
          if (selRes.ok) {
            pushToast({
              tone: 'success',
              title: `${PROVIDER_NAME_MAP[providerId]} conectado.`,
              description: single.name,
            });
            await loadStatuses();
          } else {
            pushToast({
              tone: 'error',
              title: 'Não foi possível selecionar a conta.',
              description: selRes.message,
            });
          }
          return;
        }

        setAccountChoices(list);
      } finally {
        setLoadingAccounts(false);
      }
    },
    [activeBrand.id, loadStatuses, pushToast],
  );

  useEffect(() => {
    if (overrideProviders || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const integrationParam = url.searchParams.get('integration');
    const providerParam = url.searchParams.get('provider');

    if (!integrationParam) return;

    const validProvider =
      providerParam && providerParam in PROVIDER_NAME_MAP
        ? (providerParam as IntegrationProviderId)
        : null;

    url.searchParams.delete('integration');
    url.searchParams.delete('provider');
    url.searchParams.delete('reason');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);

    if (integrationParam === 'ok' && validProvider) {
      void loadStatuses();
      void openAccountSelectionFlow(validProvider, true);
    } else if (integrationParam === 'erro') {
      pushToast({
        tone: 'error',
        title: 'Não foi possível conectar.',
        description: 'Tente de novo em alguns instantes.',
      });
      void loadStatuses();
    }
  }, [loadStatuses, openAccountSelectionFlow, overrideProviders, pushToast]);

  const handleConnect = async (item: IntegrationStatusSnapshot) => {
    if (item.authType === 'api_key') {
      setApiKeyInput('');
      setKeyModalItem(item);
      return;
    }

    setBusyProvider(item.id);
    try {
      const res = await resultsIntegrationService.startConnection(activeBrand.id, item.id);
      if (!res.ok || !res.data?.url) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível conectar.',
          description: res.message ?? 'Tente de novo em alguns instantes.',
        });
        return;
      }
      window.location.assign(res.data.url);
    } finally {
      setBusyProvider(null);
    }
  };

  const handleConnectKeySubmit = async () => {
    if (!keyModalItem || !apiKeyInput.trim()) return;
    setBusyProvider(keyModalItem.id);
    try {
      const res = await resultsIntegrationService.connectWithKey(
        activeBrand.id,
        keyModalItem.id,
        apiKeyInput.trim(),
      );
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível conectar.',
          description: res.message ?? 'Verifique a chave informada.',
        });
        return;
      }
      pushToast({
        tone: 'success',
        title: `${keyModalItem.name} conectado.`,
      });
      setKeyModalItem(null);
      setApiKeyInput('');
      await loadStatuses();
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSelectAccount = async (accountId: string) => {
    if (!accountModalProvider) return;
    setBusyProvider(accountModalProvider);
    try {
      const res = await resultsIntegrationService.selectAccount(
        activeBrand.id,
        accountModalProvider,
        accountId,
      );
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível selecionar a conta.',
          description: res.message,
        });
        return;
      }
      pushToast({
        tone: 'success',
        title: 'Conta conectada.',
        description: res.data?.account.name,
      });
      setAccountModalProvider(null);
      await loadStatuses();
    } finally {
      setBusyProvider(null);
    }
  };

  const handleConfirmDisconnect = async () => {
    if (!confirmDisconnect) return;
    const target = confirmDisconnect;
    setBusyProvider(target.id);
    try {
      const res = await resultsIntegrationService.disconnect(activeBrand.id, target.id);
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível desconectar.',
          description: res.message,
        });
        return;
      }
      pushToast({
        tone: 'success',
        title: `${target.name} desconectado.`,
      });
      setConfirmDisconnect(null);
      await loadStatuses();
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSyncNow = async (providerId: IntegrationProviderId) => {
    setSyncingProvider(providerId);
    try {
      const res = await resultsIntegrationService.syncBrand(activeBrand.id, providerId);
      if (!res.ok) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível sincronizar.',
          description: res.message,
        });
        return;
      }
      const skippedItem = res.data?.skipped.find((s) => s.provider === providerId);
      if (skippedItem) {
        pushToast({
          tone: 'info',
          title: 'Sincronização pendente.',
          description: skippedItem.reason,
        });
      } else {
        pushToast({
          tone: 'success',
          title: `${PROVIDER_NAME_MAP[providerId]} atualizado.`,
        });
      }
      await loadStatuses();
    } finally {
      setSyncingProvider(null);
    }
  };

  return (
    <>
      {showSummary && (
        <IntegrationMetricsSummary
          metrics={metricsRows}
          dailyRows={dailyRows}
          mediaItems={mediaRows}
        />
      )}

      <Modal
        open={connectionsModalOpen}
        onClose={() => onCloseConnectionsModal?.()}
        title="Contas e integrações"
        subtitle="Conecte suas contas de mídia e analytics para alimentar os infográficos e relatórios em tempo real."
        size="xl"
      >
        <IntegrationsStatusGrid
          embedded
          providers={items}
          busyProvider={busyProvider}
          syncingProvider={syncingProvider}
          onConnect={handleConnect}
          onRequestDisconnect={(item) => setConfirmDisconnect(item)}
          onOpenAccountPicker={(item) => void openAccountSelectionFlow(item.id, false)}
          onSyncNow={(providerId) => void handleSyncNow(providerId)}
        />
      </Modal>

      <Modal
        open={Boolean(accountModalProvider)}
        onClose={() => setAccountModalProvider(null)}
        title={`Selecionar conta — ${accountModalProvider ? PROVIDER_NAME_MAP[accountModalProvider] : ''}`}
        subtitle="Escolha qual conta deseja vincular a esta marca."
        size="sm"
      >
        {loadingAccounts ? (
          <p className="text-[13px] text-ink-secondary py-4 text-center">
            Carregando contas disponíveis...
          </p>
        ) : (
          <div className="space-y-2">
            {accountChoices.map((acc) => (
              <button
                key={acc.id}
                type="button"
                disabled={busyProvider === accountModalProvider}
                onClick={() => void handleSelectAccount(acc.id)}
                className="w-full text-left px-4 py-3 rounded-xl bg-elevated hover:bg-elevated/80 border border-white/[0.08] transition-colors cursor-pointer"
              >
                <p className="text-[14px] font-medium text-ink-strong">{acc.name}</p>
              </button>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(keyModalItem)}
        onClose={() => setKeyModalItem(null)}
        title={`Conectar ${keyModalItem?.name ?? ''}`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setKeyModalItem(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={Boolean(keyModalItem && busyProvider === keyModalItem.id)}
              disabled={!apiKeyInput.trim()}
              onClick={() => void handleConnectKeySubmit()}
            >
              Conectar
            </Button>
          </>
        }
      >
        <TextInput
          label="Chave de acesso"
          value={apiKeyInput}
          onChange={(e) => setApiKeyInput(e.target.value)}
          placeholder="Cole sua chave aqui"
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDisconnect)}
        onClose={() => setConfirmDisconnect(null)}
        onConfirm={() => void handleConfirmDisconnect()}
        tone="danger"
        loading={Boolean(confirmDisconnect && busyProvider === confirmDisconnect.id)}
        title={`Desconectar ${confirmDisconnect?.name ?? 'conta'}?`}
        description="A atualização automática dos indicadores será interrompida até que você conecte a conta novamente."
        confirmLabel="Desconectar"
        cancelLabel="Cancelar"
      />
    </>
  );
}

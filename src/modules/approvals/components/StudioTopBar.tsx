import { ArrowLeft, CheckCircle2, MessageSquare } from 'lucide-react';
import type { Deliverable } from '../../../shared/types/domain';
import { Button, StatusIndicator } from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../status';

export interface StudioTopBarProps {
  deliverable: Deliverable;
  selectedVersion: number;
  onSelectVersion: (versionNumber: number) => void;
  onBack: () => void;
  canApprove: boolean;
  canEvaluateCurrentVersion: boolean;
  currentUserApproved?: boolean;
  onOpenApproveModal: () => void;
  onOpenConversation?: () => void;
  linkedConversationCount?: number;
}

export function StudioTopBar({
  deliverable,
  selectedVersion,
  onSelectVersion,
  onBack,
  canApprove,
  canEvaluateCurrentVersion,
  currentUserApproved = false,
  onOpenApproveModal,
  onOpenConversation,
  linkedConversationCount = 0,
}: StudioTopBarProps) {
  const isViewingLatest = selectedVersion === deliverable.currentVersion;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar para lista de entregas"
          className="w-10 h-10 rounded-full bg-surface border border-white/[0.08] hover:border-white/[0.16] inline-flex items-center justify-center text-ink-primary transition-colors shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <h1 className="text-[20px] sm:text-[24px] font-light text-ink-strong tracking-tight truncate">
            {deliverable.title}
          </h1>
          <StatusIndicator descriptor={getDeliverableStatusDescriptor(deliverable.status)} />
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div
          role="tablist"
          aria-label="Versões do material"
          className="inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-white/[0.06]"
        >
          {deliverable.versions.map((ver) => {
            const active = ver.versionNumber === selectedVersion;
            return (
              <button
                key={ver.versionNumber}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectVersion(ver.versionNumber)}
                className={`h-7 px-3 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-contrast text-ink-on-accent font-semibold'
                    : 'text-ink-secondary hover:text-ink-strong'
                }`}
              >
                v{ver.versionNumber}
                {ver.versionNumber === deliverable.currentVersion ? ' · atual' : ''}
              </button>
            );
          })}
        </div>

        {onOpenConversation && (
          <button
            type="button"
            onClick={onOpenConversation}
            className="h-9 px-3.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] text-ink-primary inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-accent" />
            <span>Conversa</span>
            {linkedConversationCount > 0 && (
              <span className="h-4 min-w-[16px] px-1 rounded-full bg-accent/15 text-accent text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                {linkedConversationCount}
              </span>
            )}
          </button>
        )}

        {canApprove && deliverable.status !== 'published' && (
          <Button
            size="sm"
            onClick={onOpenApproveModal}
            disabled={!canEvaluateCurrentVersion || !isViewingLatest || currentUserApproved}
            title={
              currentUserApproved
                ? `Você já aprovou a versão v${deliverable.currentVersion}`
                : !isViewingLatest
                  ? `Selecione a versão vigente (v${deliverable.currentVersion}) para aprovar`
                  : deliverable.status === 'adjustment_requested'
                    ? 'Aguarde o envio da nova versão pela agência'
                    : undefined
            }
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            {currentUserApproved
              ? `Aprovado por você · v${deliverable.currentVersion}`
              : `Aprovar v${deliverable.currentVersion}`}
          </Button>
        )}
      </div>
    </div>
  );
}

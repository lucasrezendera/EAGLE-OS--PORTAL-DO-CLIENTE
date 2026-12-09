import { Clock, MapPin } from 'lucide-react';
import type {
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
} from '../../../shared/types/domain';
import { formatDateFull, formatDateTime, formatDurationSeconds } from '../../../shared/formatters';
import { Avatar, StatusIndicator, Surface } from '../../../shared/ui';
import { getApproverDecisionDescriptor } from '../status';
import type { StudioInspectorTab } from './StudioToolRail';

export interface ContextInspectorProps {
  activeTab: StudioInspectorTab;
  onChangeTab: (tab: StudioInspectorTab) => void;
  deliverable: Deliverable;
  version: DeliverableVersion;
  annotationsForVersion: DeliverableAnnotation[];
  onSelectVersion: (versionNumber: number) => void;
  onSelectSlide: (slideIndex: number) => void;
  onSeekVideo: (seconds: number) => void;
}

export function ContextInspector({
  activeTab,
  onChangeTab,
  deliverable,
  version,
  annotationsForVersion,
  onSelectVersion,
  onSelectSlide,
  onSeekVideo,
}: ContextInspectorProps) {
  const previousDecisions = (deliverable.decisionHistory ?? []).filter(
    (item) => item.versionNumber !== deliverable.currentVersion,
  );

  return (
    <Surface padding="md" className="space-y-4">
      <div className="flex items-center gap-1 p-1 rounded-full bg-elevated overflow-x-auto">
        {(
          [
            ['copy', 'Texto'],
            ['approvers', 'Aprovadores'],
            ['comments', `Notas (${annotationsForVersion.length})`],
            ['history', 'Versões'],
          ] as [StudioInspectorTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangeTab(id)}
            className={`flex-1 h-8 px-2.5 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-colors ${
              activeTab === id
                ? 'bg-contrast text-ink-on-accent font-semibold'
                : 'text-ink-secondary hover:text-ink-strong'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'copy' && (
        <div className="space-y-4 text-[13px]">
          <div>
            <p className="text-[12px] text-ink-secondary">Objetivo da peça</p>
            <p className="text-ink-primary mt-1 leading-relaxed">{deliverable.objective}</p>
          </div>
          {version.copyText && (
            <div className="p-3.5 rounded-2xl bg-elevated/70">
              <p className="text-[12px] text-ink-secondary mb-1.5">Legenda · v{version.versionNumber}</p>
              <p className="text-ink-strong whitespace-pre-line leading-relaxed">{version.copyText}</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
            <div>
              <p className="text-[11px] text-ink-secondary">Prazo de revisão</p>
              <p className="text-[13px] font-medium text-ink-strong mt-0.5">
                {formatDateFull(deliverable.reviewDeadline)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-secondary">Janela prevista</p>
              <p className="text-[13px] font-medium text-ink-strong mt-0.5">
                {deliverable.scheduledDate
                  ? `${formatDateFull(deliverable.scheduledDate)} · ${deliverable.scheduledTime ?? ''}`
                  : 'A definir'}
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'approvers' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <p className="text-[12px] text-ink-secondary">
              Aprovadores da versão vigente (v{deliverable.currentVersion})
            </p>
            {deliverable.approvers.map((ap) => (
              <div key={ap.userId} className="p-3 rounded-2xl bg-elevated/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={ap.userName} tone="client" size="xs" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-strong truncate">
                        {ap.userName}
                      </p>
                      <p className="text-[11px] text-ink-secondary truncate">{ap.roleLabel}</p>
                    </div>
                  </div>
                  <StatusIndicator descriptor={getApproverDecisionDescriptor(ap.status)} />
                </div>
                {ap.note && <p className="text-[12px] text-ink-primary pl-8">{ap.note}</p>}
                {ap.decidedAt && (
                  <p className="text-[11px] text-ink-secondary pl-8">
                    v{ap.versionNumber ?? deliverable.currentVersion} · {formatDateTime(ap.decidedAt)}
                  </p>
                )}
              </div>
            ))}
          </div>

          {previousDecisions.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2">
              <p className="text-[12px] text-ink-secondary">Decisões preservadas de versões anteriores</p>
              {previousDecisions.map((entry, idx) => (
                <div
                  key={`${entry.userId}-${entry.versionNumber}-${idx}`}
                  className="p-3 rounded-2xl bg-canvas border border-white/[0.06] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-ink-strong">
                      {entry.userName} · v{entry.versionNumber}
                    </span>
                    <StatusIndicator descriptor={getApproverDecisionDescriptor(entry.status)} />
                  </div>
                  {entry.note && <p className="text-[12px] text-ink-secondary">{entry.note}</p>}
                  {entry.decidedAt && (
                    <p className="text-[11px] text-ink-secondary/80">
                      {formatDateTime(entry.decidedAt)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'comments' && (
        <div className="space-y-2.5">
          {annotationsForVersion.length === 0 ? (
            <p className="text-[13px] text-ink-secondary py-4 text-center">
              Nenhuma marcação registrada na versão v{version.versionNumber}.
            </p>
          ) : (
            annotationsForVersion.map((ann) => (
              <div key={ann.id} className="p-3.5 rounded-2xl bg-elevated/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-ink-strong">{ann.authorName}</span>
                  <span className="text-[11px] text-ink-secondary">
                    {formatDateTime(ann.createdAt)}
                  </span>
                </div>
                <p className="text-[13px] text-ink-primary leading-relaxed">{ann.text}</p>
                <div className="flex items-center gap-2 pt-0.5">
                  {ann.slideIndex !== undefined && (
                    <button
                      type="button"
                      onClick={() => onSelectSlide(ann.slideIndex!)}
                      className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>Ir para Lâmina {ann.slideIndex + 1}</span>
                    </button>
                  )}
                  {ann.videoSeconds !== undefined && (
                    <button
                      type="button"
                      onClick={() => onSeekVideo(ann.videoSeconds!)}
                      className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                    >
                      <Clock className="w-3 h-3" />
                      <span>Ir para {formatDurationSeconds(ann.videoSeconds)}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-2.5">
          {[...deliverable.versions].reverse().map((ver) => {
            const active = ver.versionNumber === version.versionNumber;
            return (
              <button
                key={ver.versionNumber}
                type="button"
                onClick={() => onSelectVersion(ver.versionNumber)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-colors ${
                  active
                    ? 'bg-elevated border-accent/45'
                    : 'bg-elevated/40 border-white/[0.06] hover:border-white/[0.14]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-ink-strong">
                    Versão v{ver.versionNumber}
                    {ver.versionNumber === deliverable.currentVersion ? ' (vigente)' : ''}
                  </span>
                  <span className="text-[11px] text-ink-secondary">
                    {formatDateTime(ver.createdAt)}
                  </span>
                </div>
                <p className="text-[12px] text-ink-secondary mt-1">{ver.createdBy}</p>
                <p className="text-[13px] text-ink-primary mt-1.5 leading-relaxed">
                  {ver.changeSummary}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </Surface>
  );
}

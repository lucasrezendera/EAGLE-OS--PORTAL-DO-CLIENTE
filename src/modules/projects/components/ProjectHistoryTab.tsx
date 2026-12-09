import { useState } from 'react';
import {
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  History,
  Plus,
} from 'lucide-react';
import type { Project, ProjectUpdateLog } from '../../../shared/types/domain';
import { formatDateCompact, formatDateTime } from '../../../shared/formatters';
import { Button, Surface } from '../../../shared/ui';

export interface ProjectHistoryTabProps {
  project: Project;
  onAddDecision?: (summary: string) => void;
}

function getLogIcon(type: ProjectUpdateLog['type']) {
  switch (type) {
    case 'delivery':
      return <FileCheck2 className="w-3.5 h-3.5 text-accent" />;
    case 'deadline':
      return <CalendarClock className="w-3.5 h-3.5 text-status-warning" />;
    case 'decision':
      return <BookmarkCheck className="w-3.5 h-3.5 text-status-success" />;
    default:
      return <CheckCircle2 className="w-3.5 h-3.5 text-ink-secondary" />;
  }
}

export function ProjectHistoryTab({ project, onAddDecision }: ProjectHistoryTabProps) {
  const [expandedDecisionId, setExpandedDecisionId] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [addingDecision, setAddingDecision] = useState(false);
  const [decisionText, setDecisionText] = useState('');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      {/* Expandable Decisions */}
      <Surface padding="md" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-medium text-ink-strong inline-flex items-center gap-2">
            <BookmarkCheck className="w-4 h-4 text-accent" />
            <span>Decisões</span>
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-ink-secondary tabular-nums">
              {project.decisions.length}
            </span>
            {onAddDecision && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setAddingDecision((v) => !v)}
                leftIcon={<Plus className="w-3.5 h-3.5" />}
              >
                Registrar
              </Button>
            )}
          </div>
        </div>

        {addingDecision && onAddDecision && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!decisionText.trim()) return;
              onAddDecision(decisionText);
              setDecisionText('');
              setAddingDecision(false);
            }}
            className="flex gap-2 p-2.5 rounded-2xl bg-canvas border border-white/[0.08]"
          >
            <input
              type="text"
              placeholder="Resumo da decisão acordada..."
              value={decisionText}
              onChange={(e) => setDecisionText(e.target.value)}
              className="flex-1 h-9 px-3 rounded-xl bg-surface border border-white/[0.08] text-[13px] text-ink-strong focus:outline-none focus:border-accent"
              required
            />
            <Button size="sm" type="submit">
              Salvar
            </Button>
          </form>
        )}

        {project.decisions.length === 0 ? (
          <p className="text-[13px] text-ink-secondary px-1 py-3">
            Nenhuma decisão registrada.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {project.decisions.map((decision) => {
              const isOpen = expandedDecisionId === decision.id;
              return (
                <div key={decision.id} className="py-1 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setExpandedDecisionId(isOpen ? null : decision.id)}
                    aria-expanded={isOpen}
                    className="w-full px-2 py-2.5 rounded-xl hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <span className="text-[13.5px] text-ink-strong truncate">
                      {decision.summary}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[12px] text-ink-secondary tabular-nums">
                        {formatDateCompact(decision.date)}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-ink-secondary/70 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-2 pb-2.5 pt-1 space-y-1 text-[12.5px]">
                      <p className="text-ink-primary leading-relaxed">{decision.summary}</p>
                      <p className="text-[11.5px] text-ink-secondary">
                        {decision.decidedBy} · {formatDateCompact(decision.date)}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      {/* Expandable Activity History */}
      <Surface padding="md" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-medium text-ink-strong inline-flex items-center gap-2">
            <History className="w-4 h-4 text-accent" />
            <span>Atualizações</span>
          </h2>
          <span className="text-[12px] text-ink-secondary tabular-nums">
            {project.history.length}
          </span>
        </div>

        {project.history.length === 0 ? (
          <p className="text-[13px] text-ink-secondary px-1 py-3">
            Nenhuma atualização ainda.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {project.history.map((log) => {
              const isOpen = expandedLogId === log.id;
              return (
                <div key={log.id} className="py-1 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setExpandedLogId(isOpen ? null : log.id)}
                    aria-expanded={isOpen}
                    className="w-full px-2 py-2.5 rounded-xl hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0">{getLogIcon(log.type)}</span>
                      <span className="text-[13.5px] text-ink-primary truncate">
                        {log.summary}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[12px] text-ink-secondary tabular-nums">
                        {formatDateCompact(log.date)}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-ink-secondary/70 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-8 pb-2.5 pt-1 space-y-1 text-[12.5px]">
                      <p className="text-ink-primary leading-relaxed">{log.summary}</p>
                      <p className="text-[11.5px] text-ink-secondary">
                        {log.author} · {formatDateTime(log.date)}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Surface>
    </div>
  );
}

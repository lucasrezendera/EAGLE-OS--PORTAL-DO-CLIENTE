import {
  ArrowUpRight,
  CalendarDays,
  Download,
  FileText,
  FolderOpen,
} from 'lucide-react';
import type { AssetFile, CalendarPublication } from '../../../shared/types/domain';
import { formatDateCompact, formatFileSize } from '../../../shared/formatters';
import { StatusIndicator, Surface } from '../../../shared/ui';
import { getDeliverableStatusDescriptor } from '../../approvals/status';

export interface ProjectScheduleFilesTabProps {
  publications: CalendarPublication[];
  files: AssetFile[];
  onOpenCalendar: () => void;
  onOpenFiles: () => void;
  onDownloadFile: (file: AssetFile) => void;
}

export function ProjectScheduleFilesTab({
  publications,
  files,
  onOpenCalendar,
  onOpenFiles,
  onDownloadFile,
}: ProjectScheduleFilesTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      {/* Linked Calendar Schedule */}
      <Surface padding="md" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-[15px] font-medium text-ink-strong inline-flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-accent" />
            <span>Publicações</span>
          </h2>
          <button
            type="button"
            onClick={onOpenCalendar}
            className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline cursor-pointer"
          >
            <span>Calendário</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {publications.length === 0 ? (
          <p className="text-[13px] text-ink-secondary px-1 py-3">
            Nenhuma publicação programada.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {publications.map((pub) => {
              const baseStatus = getDeliverableStatusDescriptor(pub.status);
              const shortLabel =
                pub.status === 'waiting_approval'
                  ? 'Aprovar'
                  : pub.status === 'adjustment_requested'
                    ? 'Em ajuste'
                    : baseStatus.label;

              return (
                <button
                  key={pub.id}
                  type="button"
                  onClick={onOpenCalendar}
                  className="w-full text-left py-2.5 px-2 first:pt-1 last:pb-1 rounded-xl hover:bg-white/[0.03] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {pub.previewImageUrl ? (
                      <img
                        src={pub.previewImageUrl}
                        alt={pub.title}
                        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/[0.08]"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-xl bg-canvas border border-white/[0.08] flex items-center justify-center text-accent shrink-0">
                        <CalendarDays className="w-4 h-4" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-ink-strong truncate">
                        {pub.title}
                      </p>
                      <p className="text-[12px] text-ink-secondary tabular-nums">
                        {pub.channel} · {formatDateCompact(pub.date)} · {pub.time}
                      </p>
                    </div>
                  </div>
                  <StatusIndicator descriptor={{ ...baseStatus, label: shortLabel }} />
                </button>
              );
            })}
          </div>
        )}
      </Surface>

      {/* Linked Files */}
      <Surface padding="md" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-[15px] font-medium text-ink-strong inline-flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-accent" />
            <span>Arquivos</span>
          </h2>
          <button
            type="button"
            onClick={onOpenFiles}
            className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline cursor-pointer"
          >
            <span>Acervo</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {files.length === 0 ? (
          <p className="text-[13.5px] text-ink-secondary py-4">
            Nenhum arquivo final arquivado para este projeto até o momento.
          </p>
        ) : (
          <div className="space-y-2.5">
            {files.map((file) => (
              <div
                key={file.id}
                className="p-3.5 rounded-2xl bg-elevated/55 border border-white/[0.05] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {file.previewUrl ? (
                    <img
                      src={file.previewUrl}
                      alt={file.name}
                      className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/[0.08]"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded-xl bg-canvas border border-white/[0.08] flex items-center justify-center text-accent shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-ink-strong truncate">{file.name}</p>
                    <p className="text-[12px] text-ink-secondary mt-0.5">
                      {file.fileType} · {file.version} · {formatFileSize(file.sizeBytes)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDownloadFile(file)}
                  aria-label={`Baixar ${file.name}`}
                  className="h-9 px-3.5 rounded-full bg-canvas hover:bg-accent hover:text-ink-on-accent border border-white/[0.08] text-[12px] text-ink-primary inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </Surface>
    </div>
  );
}

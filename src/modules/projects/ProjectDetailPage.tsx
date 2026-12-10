import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Clock,
  Compass,
  Flag,
  History,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { AssetFile, Project } from '../../shared/types/domain';
import { formatDateCompact, formatDateFull } from '../../shared/formatters';
import { Avatar, SegmentedControl, StatusIndicator, Surface } from '../../shared/ui';
import { downloadAssetFromUrl } from '../../app/supabase/mediaUtils';
import {
  useApprovalsModule,
  useCalendarModule,
  useConversationsModule,
  useFilesModule,
  useNavigation,
  usePortalServices,
  useProjectsModule,
} from '../../app/providers';
import { computeProjectSummary } from './rules';
import { getProjectStatusDescriptor } from './status';
import { ProjectOverviewTab } from './components/ProjectOverviewTab';
import { ProjectDeliverablesTab } from './components/ProjectDeliverablesTab';
import { ProjectScheduleFilesTab } from './components/ProjectScheduleFilesTab';
import { ProjectHistoryTab } from './components/ProjectHistoryTab';
import { ProjectFormModal } from './components/ProjectFormModal';

type ProjectDetailTab = 'overview' | 'deliverables' | 'schedule_files' | 'history';

export interface ProjectDetailPageProps {
  project: Project;
  onBack: () => void;
  onMarkRequirementSent: (projectId: string, requirementId: string) => void;
}

export function ProjectDetailPage({
  project,
  onBack,
  onMarkRequirementSent,
}: ProjectDetailPageProps) {
  const { updateProject, toggleProjectStage, addRequirement, addDecision, deleteProject } =
    useProjectsModule();
  const { deliverables } = useApprovalsModule();
  const { publications } = useCalendarModule();
  const { files } = useFilesModule();
  const { conversations } = useConversationsModule();
  const { navigateTo, openNewConversationWithContext } = useNavigation();
  const { exportDocument } = usePortalServices();

  const [activeTab, setActiveTab] = useState<ProjectDetailTab>('overview');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const relatedDeliverables = useMemo(
    () => deliverables.filter((d) => d.projectId === project.id),
    [deliverables, project.id],
  );

  const relatedPublications = useMemo(
    () => publications.filter((p) => p.projectId === project.id),
    [publications, project.id],
  );

  const relatedFiles = useMemo(
    () => files.filter((f) => f.projectId === project.id),
    [files, project.id],
  );

  const relatedConversations = useMemo(
    () =>
      conversations.filter(
        (c) =>
          !c.archived &&
          (c.relatedProjectId === project.id ||
            c.relatedId === project.id ||
            c.relatedLabel === project.name),
      ),
    [conversations, project.id, project.name],
  );

  const summary = useMemo(
    () => computeProjectSummary(project, relatedDeliverables),
    [project, relatedDeliverables],
  );

  const handleDownloadFile = (file: AssetFile) => {
    const fileUrl = file.downloadUrl ?? file.previewUrl;
    if (fileUrl) {
      void downloadAssetFromUrl(fileUrl, file.name);
      return;
    }
    exportDocument(
      `${file.name.replace(/\W+/g, '_')}.txt`,
      [
        `Arquivo: ${file.name}`,
        `Projeto: ${file.projectName}`,
        `Categoria: ${file.category}`,
        `Versão: ${file.version}`,
        `Atualizado em: ${formatDateFull(file.updatedAt)}`,
      ].join('\n'),
      'Arquivo do projeto',
    );
  };

  const handleOpenProjectConversation = () => {
    if (relatedConversations[0]) {
      navigateTo('conversations', relatedConversations[0].id);
      return;
    }
    openNewConversationWithContext({
      category: 'project',
      relatedProjectId: project.id,
      suggestedTitle: `Alinhamento — ${project.name}`,
    });
  };

  const handleRequestForProject = () => {
    openNewConversationWithContext({
      category: 'project',
      relatedProjectId: project.id,
    });
  };

  const handleDelete = async () => {
    const res = await deleteProject(project.id);
    if (res.ok) onBack();
  };

  return (
    <div className="space-y-5">
      {/* Minimal Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-3.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] text-ink-strong inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-ink-secondary" />
          <span>Projetos</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="h-9 px-3.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-ink-secondary" />
            <span>Editar</span>
          </button>
          <button
            type="button"
            onClick={() => void updateProject(project.id, { archived: !project.archived })}
            className="h-9 px-3.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5 text-ink-secondary" />
            <span>{project.archived ? 'Reabrir' : 'Encerrar'}</span>
          </button>
          {confirmDelete ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="h-9 px-3.5 rounded-full bg-status-danger text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Confirmar exclusão</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Excluir projeto"
              className="h-9 w-9 rounded-full bg-surface hover:bg-status-danger/15 border border-white/[0.08] text-ink-secondary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenProjectConversation}
            className="h-9 px-3.5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] text-ink-primary inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-accent" />
            <span>Conversa</span>
            {relatedConversations.length > 0 && (
              <span className="h-4 min-w-[16px] px-1 rounded-full bg-accent/15 text-accent text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                {relatedConversations.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleRequestForProject}
            className="h-9 px-4 rounded-full bg-accent hover:bg-accent-hover text-ink-on-accent text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova demanda</span>
          </button>
        </div>
      </div>

      {/* Unified Compact Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <Surface padding="lg" className="lg:col-span-8 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            {/* Compact Meta Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 flex-wrap">
                <StatusIndicator descriptor={getProjectStatusDescriptor(project.status)} />
                <span className="text-[12px] text-ink-secondary tabular-nums inline-flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-ink-secondary/70" />
                  <span>
                    {formatDateCompact(project.startDate)} – {formatDateCompact(project.dueDate)}
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setDetailsOpen((prev) => !prev)}
                aria-expanded={detailsOpen}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-elevated/70 hover:bg-elevated text-[12px] text-ink-secondary hover:text-ink-strong transition-colors cursor-pointer"
              >
                <span className="flex items-center -space-x-1.5">
                  <Avatar name={project.agencyOwner.name} tone="agency" size="xs" />
                  <Avatar name={project.clientOwner.name} tone="client" size="xs" />
                </span>
                <span>Detalhes</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    detailsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            <h1 className="text-[26px] sm:text-[32px] font-light text-ink-strong tracking-tight leading-tight">
              {project.name}
            </h1>

            {/* Expandable Objective + Team Details */}
            {detailsOpen && (
              <div className="pt-2 space-y-3 border-t border-white/[0.06]">
                <p className="text-[13.5px] text-ink-secondary leading-relaxed">
                  {project.objective}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    { label: 'EAGLE', person: project.agencyOwner, tone: 'agency' as const },
                    { label: 'Cliente', person: project.clientOwner, tone: 'client' as const },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-elevated/60"
                    >
                      <Avatar name={item.person.name} tone={item.tone} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-medium text-ink-strong truncate">
                          {item.person.name}
                        </p>
                        <p className="text-[11px] text-ink-secondary truncate">
                          {item.label} · {item.person.roleTitle}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Segmented Visual Stage Stepper */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-ink-secondary truncate">
                {summary.completedStages}/{summary.totalStages} etapas
                {summary.currentStage ? ` · ${summary.currentStage.title}` : ''}
              </span>
              <span className="font-medium text-ink-strong tabular-nums shrink-0 ml-2">
                {project.progress}%
              </span>
            </div>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(project.stages.length, 1)}, minmax(0, 1fr))` }}>
              {project.stages.map((stage) => {
                const barClass =
                  stage.status === 'done'
                    ? 'bg-status-success'
                    : stage.status === 'waiting_client' || stage.status === 'active'
                      ? 'bg-accent'
                      : 'bg-white/[0.08]';
                return (
                  <div
                    key={stage.id}
                    title={`${stage.title} (${formatDateCompact(stage.dueDate)})`}
                    className={`h-1.5 rounded-full transition-colors ${barClass}`}
                  />
                );
              })}
            </div>
          </div>
        </Surface>

        {/* Single Compact Next Milestone Highlight */}
        <Surface variant="accent" padding="lg" className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-on-accent/70">
              <Flag className="w-3.5 h-3.5" />
              <span>Próximo marco</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-ink-on-accent/12 text-[12px] font-medium text-ink-on-accent tabular-nums">
              {formatDateCompact(project.nextMilestone.date)}
            </span>
          </div>

          <p className="text-[16px] font-medium text-ink-on-accent leading-snug">
            {project.nextMilestone.title}
          </p>

          <div className="flex items-center justify-between pt-3 border-t border-ink-on-accent/15 text-[12px] text-ink-on-accent/75">
            <span className="truncate">
              {project.agencyOwner.name.split(' ')[0]} · {project.clientOwner.name.split(' ')[0]}
            </span>
            {summary.totalClientPendingCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-ink-on-accent tabular-nums shrink-0">
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {summary.totalClientPendingCount}{' '}
                  {summary.totalClientPendingCount === 1 ? 'pendência' : 'pendências'}
                </span>
              </span>
            ) : (
              <span className="font-medium text-ink-on-accent shrink-0">Em dia</span>
            )}
          </div>
        </Surface>
      </div>

      {/* Clean Tab Navigation (Single Source of Counts) */}
      <div className="flex items-center justify-between gap-4 overflow-x-auto pb-0.5">
        <SegmentedControl
          ariaLabel="Seções do projeto"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: 'overview',
              label: 'Etapas',
              count: summary.pendingRequirementsCount > 0 ? summary.pendingRequirementsCount : undefined,
              icon: <Compass className="w-3.5 h-3.5" />,
            },
            {
              value: 'deliverables',
              label: 'Entregas',
              count: relatedDeliverables.length,
              icon: <CheckSquare className="w-3.5 h-3.5" />,
            },
            {
              value: 'schedule_files',
              label: 'Agenda e arquivos',
              count: relatedPublications.length + relatedFiles.length,
              icon: <CalendarDays className="w-3.5 h-3.5" />,
            },
            {
              value: 'history',
              label: 'Histórico',
              count: project.decisions.length + project.history.length,
              icon: <History className="w-3.5 h-3.5" />,
            },
          ]}
        />
      </div>

      {/* Active Tab */}
      {activeTab === 'overview' && (
        <ProjectOverviewTab
          project={project}
          relatedConversations={relatedConversations}
          onMarkRequirementSent={onMarkRequirementSent}
          onToggleStage={(stageId) => void toggleProjectStage(project.id, stageId)}
          onAddRequirement={(title, description, dueDate) =>
            void addRequirement(project.id, title, description, dueDate)
          }
          onOpenConversation={(threadId) => navigateTo('conversations', threadId)}
        />
      )}

      {activeTab === 'deliverables' && (
        <ProjectDeliverablesTab
          deliverables={relatedDeliverables}
          onOpenDeliverable={(deliverableId) => navigateTo('approvals', deliverableId)}
        />
      )}

      {activeTab === 'schedule_files' && (
        <ProjectScheduleFilesTab
          publications={relatedPublications}
          files={relatedFiles}
          onOpenCalendar={() => navigateTo('calendar')}
          onOpenFiles={() => navigateTo('files')}
          onDownloadFile={handleDownloadFile}
        />
      )}

      {activeTab === 'history' && (
        <ProjectHistoryTab
          project={project}
          onAddDecision={(summary) => void addDecision(project.id, summary)}
        />
      )}

      <ProjectFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingProject={project}
      />
    </div>
  );
}

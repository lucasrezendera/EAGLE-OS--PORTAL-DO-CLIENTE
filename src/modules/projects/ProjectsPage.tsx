import { useEffect, useMemo, useState } from 'react';
import { Archive, Briefcase, Plus } from 'lucide-react';
import { searchItems } from '../../shared/utils/collections';
import { EmptyState, SearchInput, SegmentedControl } from '../../shared/ui';
import { useApprovalsModule, useNavigation, useProjectsModule } from '../../app/providers';
import { ProjectCard } from './components/ProjectCard';
import { ProjectFormModal } from './components/ProjectFormModal';
import { ProjectDetailPage } from './ProjectDetailPage';

type ProjectFilter = 'active' | 'archived';

export function ProjectsPage() {
  const { projects, markRequirementSent, hasMore, loadingMore, loadMore } = useProjectsModule();
  const { deliverables } = useApprovalsModule();
  const { focusedItemId, clearFocusedItem } = useNavigation();

  const [filter, setFilter] = useState<ProjectFilter>('active');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (focusedItemId && projects.some((p) => p.id === focusedItemId)) {
      setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, projects, clearFocusedItem]);

  const filtered = useMemo(() => {
    const byTab = projects.filter((p) => (filter === 'active' ? !p.archived : p.archived));
    return searchItems(byTab, query, (p) => [p.name, p.objective, p.agencyOwner.name]);
  }, [projects, filter, query]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) ?? null,
    [projects, selectedId],
  );

  if (activeProject) {
    return (
      <ProjectDetailPage
        project={activeProject}
        onBack={() => setSelectedId(null)}
        onMarkRequirementSent={(pid, rid) => void markRequirementSent(pid, rid)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Projetos
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Filtrar projetos"
            value={filter}
            onChange={setFilter}
            options={[
              {
                value: 'active',
                label: 'Ativos',
                count: projects.filter((p) => !p.archived).length,
                icon: <Briefcase className="w-3.5 h-3.5" />,
              },
              {
                value: 'archived',
                label: 'Encerrados',
                count: projects.filter((p) => p.archived).length,
                icon: <Archive className="w-3.5 h-3.5" />,
              },
            ]}
          />
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Buscar projeto..."
            ariaLabel="Buscar projetos"
            className="w-full sm:w-52"
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-10 px-5 rounded-full bg-accent hover:bg-accent-hover text-ink-on-accent text-[13.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo projeto</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-5 h-5" />}
          title={
            projects.length === 0
              ? 'Nenhum projeto criado ainda'
              : 'Nenhum projeto encontrado'
          }
          description={
            projects.length === 0
              ? 'Crie o primeiro projeto da sua marca para organizar etapas, entregas, arquivos e aprovações.'
              : 'Ajuste os filtros ou a busca para visualizar projetos ativos ou encerrados.'
          }
          actionLabel={filter === 'active' ? 'Criar primeiro projeto' : undefined}
          onAction={filter === 'active' ? () => setCreateOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((project) => {
            const projectDeliverables = deliverables.filter((d) => d.projectId === project.id);
            const waitingClientCount = projectDeliverables.filter(
              (d) => d.status === 'waiting_approval',
            ).length;

            return (
              <ProjectCard
                key={project.id}
                project={project}
                deliverablesCount={projectDeliverables.length}
                waitingClientCount={waitingClientCount}
                onSelect={() => setSelectedId(project.id)}
              />
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={loadMore}
            className="h-9 px-5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] font-medium text-ink-secondary hover:text-ink-strong transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? 'Carregando...' : 'Carregar mais projetos'}
          </button>
        </div>
      )}

      <ProjectFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

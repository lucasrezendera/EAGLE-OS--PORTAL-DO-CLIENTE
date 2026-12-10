import { useCallback } from 'react';
import type { Project, ProjectStage } from '../../../shared/types/domain';
import {
  createNotificationRecord,
  createProjectRecord,
  deleteProjectRecord,
  generateSafeId,
  updateProjectRecord,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore } from './PortalStoreContext';

export function useProjectsModule() {
  const {
    projects,
    currentUser,
    activeBrand,
    services,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
  } = useInternalStore();
  const { pushToast } = useToast();

  const createProject = useCallback(
    async (input: {
      name: string;
      objective: string;
      scope: string[];
      startDate: string;
      dueDate: string;
      agencyOwnerName: string;
      clientOwnerName: string;
      stages?: ProjectStage[];
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      if (!input.name.trim()) return { ok: false, error: 'Informe o nome do projeto.' };

      const nowIso = services.clock.now().toISOString();
      const initials = (name: string) =>
        name
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? '')
          .join('') || 'EG';

      const ownerAgencyName = input.agencyOwnerName.trim() || activeBrand.accountLead.name;
      const defaultStages: ProjectStage[] =
        input.stages && input.stages.length > 0
          ? input.stages
          : [
              {
                id: generateSafeId('stg'),
                title: 'Briefing & Descoberta',
                status: 'active',
                dueDate: input.startDate,
                ownerName: ownerAgencyName,
              },
              {
                id: generateSafeId('stg'),
                title: 'Produção Criativa',
                status: 'upcoming',
                dueDate: input.dueDate,
                ownerName: ownerAgencyName,
              },
              {
                id: generateSafeId('stg'),
                title: 'Aprovação & Entrega',
                status: 'upcoming',
                dueDate: input.dueDate,
                ownerName: input.clientOwnerName.trim() || currentUser.name,
              },
            ];

      try {
        const created = await createProjectRecord(activeBrand.id, currentUser.id, {
          name: input.name.trim(),
          objective: input.objective.trim() || 'Escopo operacional em andamento.',
          scope: input.scope.length > 0 ? input.scope : ['Planejamento estratégico'],
          status: 'in_production',
          progress: 10,
          startDate: input.startDate,
          dueDate: input.dueDate,
          agencyOwner: {
            id: activeBrand.accountLead.id || currentUser.id,
            name: ownerAgencyName,
            roleTitle: 'Direção de Conta',
            organization: 'agency',
            email: activeBrand.accountLead.email || currentUser.email,
            initials: initials(ownerAgencyName),
          },
          clientOwner: {
            id: currentUser.id,
            name: input.clientOwnerName.trim() || currentUser.name,
            roleTitle: currentUser.roleLabel || 'Responsável',
            organization: 'client',
            email: currentUser.email,
            initials: initials(input.clientOwnerName || currentUser.name),
          },
          stages: defaultStages,
          nextMilestone: {
            title: defaultStages[0].title,
            date: defaultStages[0].dueDate,
          },
          deadlineChanges: [],
          clientRequirements: [],
          decisions: [],
          history: [
            {
              id: generateSafeId('evt'),
              date: nowIso,
              author: currentUser.name,
              summary: `Projeto criado por ${currentUser.name}.`,
              type: 'status',
            },
          ],
          archived: false,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'project_status',
          title: `Novo projeto: ${created.name}`,
          description: `Criado por ${currentUser.name} com entrega prevista para ${created.dueDate}.`,
          read: false,
          requiresAction: false,
          groupKey: `proj-${created.id}`,
          targetSection: 'projects',
          targetItemId: created.id,
        }).catch(() => {});

        pushToast({ tone: 'success', title: `Projeto "${created.name}" criado` });
        return { ok: true, project: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar projeto.';
        pushToast({ tone: 'error', title: 'Erro ao criar projeto', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand, currentUser, services.clock, pushToast],
  );

  const updateProject = useCallback(
    async (
      projectId: string,
      patch: Partial<
        Pick<
          Project,
          | 'name'
          | 'objective'
          | 'scope'
          | 'status'
          | 'progress'
          | 'startDate'
          | 'dueDate'
          | 'stages'
          | 'nextMilestone'
          | 'archived'
        >
      >,
    ) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await updateProjectRecord(activeBrand.id, projectId, patch);
        pushToast({ tone: 'success', title: 'Projeto atualizado' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao atualizar projeto',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  const toggleProjectStage = useCallback(
    async (projectId: string, stageId: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id) return;
      const nextStatusMap: Record<ProjectStage['status'], ProjectStage['status']> = {
        upcoming: 'active',
        active: 'done',
        waiting_client: 'done',
        done: 'upcoming',
      };
      const updatedStages = project.stages.map((s) =>
        s.id === stageId ? { ...s, status: nextStatusMap[s.status] } : s,
      );
      const doneCount = updatedStages.filter((s) => s.status === 'done').length;
      const progress =
        updatedStages.length > 0 ? Math.round((doneCount / updatedStages.length) * 100) : project.progress;
      const nextActive = updatedStages.find((s) => s.status !== 'done') ?? updatedStages[updatedStages.length - 1];
      const status: Project['status'] =
        doneCount === updatedStages.length && updatedStages.length > 0
          ? 'completed'
          : project.status === 'completed'
            ? 'in_production'
            : project.status;

      await updateProjectRecord(activeBrand.id, projectId, {
        stages: updatedStages,
        progress,
        status,
        nextMilestone: nextActive
          ? { title: nextActive.title, date: nextActive.dueDate }
          : project.nextMilestone,
      });
    },
    [projects, activeBrand.id],
  );

  const addRequirement = useCallback(
    async (projectId: string, title: string, description: string, dueDate: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id || !title.trim()) return { ok: false };
      const req = {
        id: generateSafeId('req'),
        title: title.trim(),
        description: description.trim() || 'Insumo solicitado para avanço do projeto.',
        dueDate: dueDate || project.dueDate,
        status: 'pending' as const,
      };
      await updateProjectRecord(activeBrand.id, projectId, {
        clientRequirements: [...project.clientRequirements, req],
      });
      pushToast({ tone: 'success', title: 'Pendência adicionada ao projeto' });
      return { ok: true };
    },
    [projects, activeBrand.id, pushToast],
  );

  const markRequirementSent = useCallback(
    async (projectId: string, requirementId: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id) return false;
      const req = project.clientRequirements.find((r) => r.id === requirementId);
      if (!req) return false;

      const isAlreadyReceived = req.status === 'received';
      const updatedReqs = project.clientRequirements.map((r) =>
        r.id === requirementId
          ? { ...r, status: (isAlreadyReceived ? 'pending' : 'received') as 'pending' | 'received' }
          : r,
      );
      const nextHistory = [
        {
          id: generateSafeId('evt'),
          date: services.clock.now().toISOString(),
          author: currentUser.name,
          summary: isAlreadyReceived
            ? `Pendência reaberta: ${req.title}`
            : `Material enviado: ${req.title}`,
          type: 'delivery' as const,
        },
        ...project.history,
      ];

      await updateProjectRecord(activeBrand.id, projectId, {
        clientRequirements: updatedReqs,
        history: nextHistory,
      });
      pushToast({
        tone: 'success',
        title: isAlreadyReceived ? 'Pendência reaberta' : 'Pendência marcada como enviada',
      });
      return true;
    },
    [projects, activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const addDecision = useCallback(
    async (projectId: string, summary: string) => {
      const project = projects.find((p) => p.id === projectId);
      if (!project || !activeBrand.id || !summary.trim()) return { ok: false };
      const decision = {
        id: generateSafeId('dec'),
        date: services.clock.now().toISOString(),
        summary: summary.trim(),
        decidedBy: currentUser.name,
      };
      await updateProjectRecord(activeBrand.id, projectId, {
        decisions: [decision, ...project.decisions],
      });
      pushToast({ tone: 'success', title: 'Decisão registrada no histórico' });
      return { ok: true };
    },
    [projects, activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteProjectRecord(activeBrand.id, projectId);
        pushToast({ tone: 'info', title: 'Projeto excluído permanentemente' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Não foi possível excluir o projeto',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return {
    projects,
    hasMore: hasMoreCollection('projects'),
    loadingMore: loadingMoreCollection('projects'),
    loadMore: () => loadMoreCollection('projects'),
    createProject,
    updateProject,
    toggleProjectStage,
    addRequirement,
    markRequirementSent,
    addDecision,
    deleteProject,
  };
}

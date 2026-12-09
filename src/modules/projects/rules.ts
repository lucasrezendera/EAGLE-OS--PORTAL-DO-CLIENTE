import type { ClientUser, Deliverable, Project, ProjectStage } from '../../shared/types/domain';
import { assertRecordAccess } from '../clients/permissions';

export interface ProjectSummaryMetrics {
  completedStages: number;
  totalStages: number;
  pendingRequirementsCount: number;
  waitingApprovalCount: number;
  totalClientPendingCount: number;
  currentStage: ProjectStage | null;
}

export function computeProjectSummary(
  project: Project,
  relatedDeliverables: Deliverable[],
): ProjectSummaryMetrics {
  const completedStages = project.stages.filter((s) => s.status === 'done').length;
  const totalStages = project.stages.length;
  const pendingRequirementsCount = project.clientRequirements.filter(
    (r) => r.status === 'pending',
  ).length;
  const waitingApprovalCount = relatedDeliverables.filter(
    (d) => d.status === 'waiting_approval',
  ).length;
  const currentStage =
    project.stages.find((s) => s.status === 'waiting_client' || s.status === 'active') ??
    project.stages.find((s) => s.status === 'upcoming') ??
    project.stages[project.stages.length - 1] ??
    null;

  return {
    completedStages,
    totalStages,
    pendingRequirementsCount,
    waitingApprovalCount,
    totalClientPendingCount: pendingRequirementsCount + waitingApprovalCount,
    currentStage,
  };
}

export function markRequirementSentRule({
  project,
  requirementId,
  actor,
  activeBrandId,
  timestamp,
}: {
  project: Project;
  requirementId: string;
  actor: ClientUser;
  activeBrandId: string;
  timestamp: string;
}): { ok: boolean; error?: string; updated?: Project; requirementTitle?: string } {
  const access = assertRecordAccess(actor, activeBrandId, project.brandId);
  if (!access.allowed) return { ok: false, error: access.reason };

  const target = project.clientRequirements.find((r) => r.id === requirementId);
  if (!target) {
    return { ok: false, error: 'Pendência solicitada não encontrada neste projeto.' };
  }

  return {
    ok: true,
    requirementTitle: target.title,
    updated: {
      ...project,
      clientRequirements: project.clientRequirements.map((req) =>
        req.id === requirementId ? { ...req, status: 'received' } : req,
      ),
      history: [
        {
          id: `h-${Date.now()}`,
          date: timestamp,
          author: actor.name,
          summary: `Marcou pendência "${target.title}" como enviada.`,
          type: 'status',
        },
        ...project.history,
      ],
    },
  };
}

import { useCallback, useMemo } from 'react';
import type {
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
  MediaSlide,
} from '../../../shared/types/domain';
import {
  approveDeliverableRule,
  countDeliverablesByActionState,
  requestAdjustmentRule,
} from '../../../modules/approvals/rules';
import { getRoleDisplayName } from '../../../modules/clients/permissions';
import {
  createDeliverableRecord,
  createFileRecord,
  createNotificationRecord,
  decideDeliverableRecord,
  deleteDeliverableRecord,
  generateSafeId,
  updateDeliverableRecord,
  updatePublicationRecord,
} from '../../supabase/portalRepository';
import { useToast } from '../ToastProvider';
import { useInternalStore, validateDeliverableAction } from './PortalStoreContext';

export function useApprovalsModule() {
  const {
    deliverables,
    projects,
    calendar,
    currentUser,
    activeBrand,
    services,
    setActiveDeliverableId,
    hasMoreCollection,
    loadingMoreCollection,
    loadMoreCollection,
  } = useInternalStore();
  const { pushToast } = useToast();

  const counts = useMemo(() => countDeliverablesByActionState(deliverables), [deliverables]);

  const createDeliverable = useCallback(
    async (input: {
      projectId: string;
      title: string;
      objective: string;
      format: Deliverable['format'];
      channel: Deliverable['channel'];
      campaign: string;
      reviewDeadline: string;
      caption?: string;
      previewImageUrl?: string;
      mimeType?: string;
      storagePath?: string;
      thumbnailStoragePath?: string;
      videoDurationSec?: number;
      documentContent?: string;
      scheduledDate?: string;
      scheduledTime?: string;
    }) => {
      if (!activeBrand.id) return { ok: false, error: 'Marca não selecionada.' };
      const project = projects.find((p) => p.id === input.projectId);
      if (!project) return { ok: false, error: 'Selecione um projeto válido.' };
      if (!input.title.trim()) return { ok: false, error: 'Informe o título da entrega.' };

      const nowIso = services.clock.now().toISOString();
      const aspect: MediaSlide['aspect'] =
        input.format === 'video' ? '16:9' : input.format === 'carousel' ? '3:4' : '4:3';
      const slides: MediaSlide[] = input.previewImageUrl
        ? [
            {
              id: generateSafeId('sld'),
              label: 'Peça principal',
              imageUrl: input.previewImageUrl,
              ...(input.mimeType ? { mimeType: input.mimeType } : {}),
              ...(input.storagePath ? { storagePath: input.storagePath } : {}),
              ...(input.thumbnailStoragePath ? { thumbnailStoragePath: input.thumbnailStoragePath } : {}),
              aspect,
            },
          ]
        : [
            {
              id: generateSafeId('sld'),
              label: 'Capa',
              captionOverlay: input.title.trim(),
              aspect,
            },
          ];

      const firstVersion: DeliverableVersion = {
        versionNumber: 1,
        createdAt: nowIso,
        createdBy: currentUser.name,
        changeSummary: 'Versão inicial enviada para aprovação.',
        slides,
        videoDurationSec: input.videoDurationSec,
        copyText: input.caption?.trim() || undefined,
        documentOutline: input.documentContent?.trim()
          ? [{ section: 'Conteúdo', content: input.documentContent.trim() }]
          : undefined,
      };

      try {
        const created = await createDeliverableRecord(activeBrand.id, currentUser.id, {
          projectId: project.id,
          projectName: project.name,
          title: input.title.trim(),
          objective: input.objective.trim() || project.objective,
          format: input.format,
          channel: input.channel,
          campaign: input.campaign.trim() || project.name,
          status: 'waiting_approval',
          reviewDeadline: input.reviewDeadline || services.clock.todayIso(),
          currentVersion: 1,
          versions: [firstVersion],
          annotations: [],
          approvers: [
            {
              userId: currentUser.id,
              userName: currentUser.name,
              roleLabel: currentUser.roleLabel || getRoleDisplayName(currentUser.role),
              status: 'pending',
            },
          ],
          decisionHistory: [],
          scheduledDate: input.scheduledDate || undefined,
          scheduledTime: input.scheduledTime || undefined,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'approval',
          title: `Nova entrega para aprovar: ${created.title}`,
          description: `${project.name} · v1 aguardando revisão.`,
          read: false,
          requiresAction: true,
          groupKey: `del-${created.id}`,
          targetSection: 'approvals',
          targetItemId: created.id,
        });

        pushToast({ tone: 'success', title: `Entrega "${created.title}" criada` });
        return { ok: true, deliverable: created };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao criar entrega.';
        pushToast({ tone: 'error', title: 'Erro ao criar entrega', description: error });
        return { ok: false, error };
      }
    },
    [activeBrand.id, projects, currentUser, services.clock, pushToast],
  );

  const publishNewVersion = useCallback(
    async (
      deliverableId: string,
      input: {
        summary: string;
        previewImageUrl?: string;
        mimeType?: string;
        storagePath?: string;
        thumbnailStoragePath?: string;
        videoDurationSec?: number;
        caption?: string;
        documentContent?: string;
      },
    ) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      if (target.status === 'published') {
        return { ok: false, error: 'Entregas já publicadas não aceitam novas versões.' };
      }

      const nowIso = services.clock.now().toISOString();
      const nextVersionNum = target.currentVersion + 1;
      const prevVersion = target.versions[target.versions.length - 1];
      const nextSlides: MediaSlide[] = input.previewImageUrl
        ? [
            {
              id: generateSafeId('sld'),
              label: `Versão v${nextVersionNum}`,
              imageUrl: input.previewImageUrl,
              ...(input.mimeType ? { mimeType: input.mimeType } : {}),
              ...(input.storagePath ? { storagePath: input.storagePath } : {}),
              ...(input.thumbnailStoragePath ? { thumbnailStoragePath: input.thumbnailStoragePath } : {}),
              aspect: prevVersion?.slides[0]?.aspect ?? '4:3',
            },
          ]
        : prevVersion?.slides ?? [];

      const newVersion: DeliverableVersion = {
        versionNumber: nextVersionNum,
        createdAt: nowIso,
        createdBy: currentUser.name,
        changeSummary: input.summary.trim() || `Revisão v${nextVersionNum} enviada.`,
        slides: nextSlides,
        videoDurationSec: input.videoDurationSec ?? prevVersion?.videoDurationSec,
        copyText: input.caption !== undefined ? input.caption : prevVersion?.copyText,
        documentOutline:
          input.documentContent !== undefined && input.documentContent.trim()
            ? [{ section: `Revisão v${nextVersionNum}`, content: input.documentContent.trim() }]
            : prevVersion?.documentOutline,
      };

      const resetApprovers = target.approvers.map((a) => ({
        ...a,
        status: 'pending' as const,
        decidedAt: undefined,
        note: undefined,
      }));

      try {
        await updateDeliverableRecord(activeBrand.id, deliverableId, {
          status: 'waiting_approval',
          currentVersion: nextVersionNum,
          versions: [...target.versions, newVersion],
          approvers: resetApprovers,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'new_version',
          title: `Nova versão v${nextVersionNum}: ${target.title}`,
          description: newVersion.changeSummary,
          read: false,
          requiresAction: true,
          groupKey: `del-ver-${target.id}`,
          targetSection: 'approvals',
          targetItemId: target.id,
        });

        pushToast({ tone: 'success', title: `Versão v${nextVersionNum} publicada para aprovação` });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao enviar nova versão.';
        pushToast({ tone: 'error', title: 'Erro ao publicar versão', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, activeBrand.id, currentUser, services.clock, pushToast],
  );

  const approveDeliverable = useCallback(
    async (deliverableId: string, expectedVersion: number, note?: string) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      const check = validateDeliverableAction(target, expectedVersion, 'approve');
      if (!check.allowed) {
        pushToast({ tone: 'warning', title: 'Ação bloqueada', description: check.reason });
        return { ok: false, error: check.reason };
      }

      const nowIso = services.clock.now().toISOString();
      const ruleCheck = approveDeliverableRule({
        deliverable: target,
        actor: currentUser,
        activeBrandId: activeBrand.id,
        expectedVersion,
        note,
        timestamp: nowIso,
      });
      if (!ruleCheck.ok) {
        pushToast({ tone: 'warning', title: 'Ação bloqueada', description: ruleCheck.error });
        return { ok: false, error: ruleCheck.error };
      }

      try {
        const result = await decideDeliverableRecord(activeBrand.id, deliverableId, {
          decision: 'approved',
          expectedVersion,
          note: note?.trim() || undefined,
        });

        if (result.fullyApproved) {
          const linkedPub = calendar.find((c) => c.deliverableId === deliverableId);
          if (linkedPub && linkedPub.status === 'waiting_approval') {
            await updatePublicationRecord(activeBrand.id, linkedPub.id, { status: 'scheduled' });
          }

          const latestVer = target.versions[target.versions.length - 1];
          const previewImg = latestVer?.slides[0]?.imageUrl;
          await createFileRecord(activeBrand.id, currentUser.id, {
            projectId: target.projectId,
            projectName: target.projectName,
            name: `${target.title} (v${target.currentVersion})`,
            category: 'Entregas finais',
            fileType: previewImg ? 'JPG' : 'PDF',
            sizeBytes: previewImg ? previewImg.length : 12000,
            version: `v${target.currentVersion}`,
            isCurrentValid: true,
            approvedBy: currentUser.name,
            period: nowIso.slice(0, 7),
            previewUrl: previewImg,
          });

          await createNotificationRecord(activeBrand.id, currentUser.id, {
            category: 'approval',
            title: `Aprovado: ${target.title}`,
            description: `${currentUser.name} aprovou a v${target.currentVersion}.`,
            read: false,
            requiresAction: false,
            groupKey: `del-app-${target.id}`,
            targetSection: 'approvals',
            targetItemId: target.id,
          });

          pushToast({
            tone: 'success',
            title: `"${target.title}" aprovada`,
            description: 'Versão registrada no histórico e arquivada em Arquivos.',
          });
        } else {
          const approvedCount = result.deliverable.approvers.filter(
            (a) => a.status === 'approved',
          ).length;
          const totalApprovers = result.deliverable.approvers.length;

          await createNotificationRecord(activeBrand.id, currentUser.id, {
            category: 'approval',
            title: `Aprovação parcial: ${target.title}`,
            description: `${currentUser.name} aprovou a v${target.currentVersion} (${approvedCount}/${totalApprovers}).`,
            read: false,
            requiresAction: true,
            groupKey: `del-app-${target.id}`,
            targetSection: 'approvals',
            targetItemId: target.id,
          });

          pushToast({
            tone: 'info',
            title: `Aprovação registrada (${approvedCount}/${totalApprovers})`,
            description: 'Aguardando os demais aprovadores para liberar o material.',
          });
        }

        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao aprovar entrega.';
        pushToast({ tone: 'error', title: 'Erro ao aprovar', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, calendar, activeBrand.id, currentUser, services.clock, pushToast],
  );

  const requestAdjustment = useCallback(
    async (
      deliverableId: string,
      expectedVersion: number,
      feedback: string,
      opts?: { slideIndex?: number; videoSeconds?: number },
    ) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      const check = validateDeliverableAction(target, expectedVersion, 'request_adjustment');
      if (!check.allowed) {
        pushToast({ tone: 'warning', title: 'Ação bloqueada', description: check.reason });
        return { ok: false, error: check.reason };
      }

      const nowIso = services.clock.now().toISOString();
      const ruleCheck = requestAdjustmentRule({
        deliverable: target,
        actor: currentUser,
        activeBrandId: activeBrand.id,
        expectedVersion,
        feedbackText: feedback,
        timestamp: nowIso,
        slideIndex: opts?.slideIndex,
        videoSeconds: opts?.videoSeconds,
      });
      if (!ruleCheck.ok) {
        pushToast({ tone: 'warning', title: 'Ação bloqueada', description: ruleCheck.error });
        return { ok: false, error: ruleCheck.error };
      }

      try {
        await decideDeliverableRecord(activeBrand.id, deliverableId, {
          decision: 'adjustment_requested',
          expectedVersion,
          note: feedback.trim(),
          slideIndex: opts?.slideIndex,
          videoSeconds: opts?.videoSeconds,
        });

        await createNotificationRecord(activeBrand.id, currentUser.id, {
          category: 'comment',
          title: `Ajustes solicitados: ${target.title}`,
          description: feedback.trim().slice(0, 140),
          read: false,
          requiresAction: true,
          groupKey: `del-adj-${target.id}`,
          targetSection: 'approvals',
          targetItemId: target.id,
        });

        pushToast({
          tone: 'info',
          title: 'Solicitação de ajuste registrada',
          description: `Feedback anexado à v${target.currentVersion}.`,
        });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao solicitar ajuste.';
        pushToast({ tone: 'error', title: 'Erro ao salvar ajuste', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, activeBrand.id, currentUser, services.clock, pushToast],
  );

  const addAnnotation = useCallback(
    async (
      deliverableId: string,
      annotation: Omit<DeliverableAnnotation, 'id' | 'authorName' | 'authorOrg' | 'createdAt'>,
    ) => {
      const target = deliverables.find((d) => d.id === deliverableId);
      if (!target || !activeBrand.id) return { ok: false, error: 'Entrega não encontrada.' };
      if (!annotation.text.trim()) return { ok: false, error: 'Informe o comentário.' };

      const created: DeliverableAnnotation = {
        ...annotation,
        id: generateSafeId('ann'),
        authorName: currentUser.name,
        authorOrg: 'client',
        createdAt: services.clock.now().toISOString(),
        text: annotation.text.trim(),
      };

      try {
        await updateDeliverableRecord(activeBrand.id, deliverableId, {
          annotations: [...target.annotations, created],
        });
        pushToast({ tone: 'success', title: 'Marcação salva na peça' });
        return { ok: true };
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Erro ao salvar marcação.';
        pushToast({ tone: 'error', title: 'Erro ao salvar marcação', description: error });
        return { ok: false, error };
      }
    },
    [deliverables, activeBrand.id, currentUser.name, services.clock, pushToast],
  );

  const deleteDeliverable = useCallback(
    async (deliverableId: string) => {
      if (!activeBrand.id) return { ok: false };
      try {
        await deleteDeliverableRecord(activeBrand.id, deliverableId);
        pushToast({ tone: 'info', title: 'Entrega removida' });
        return { ok: true };
      } catch (err) {
        pushToast({
          tone: 'error',
          title: 'Erro ao excluir entrega',
          description: err instanceof Error ? err.message : undefined,
        });
        return { ok: false };
      }
    },
    [activeBrand.id, pushToast],
  );

  return {
    deliverables,
    counts,
    setActiveDeliverableId,
    hasMore: hasMoreCollection('deliverables'),
    loadingMore: loadingMoreCollection('deliverables'),
    loadMore: () => loadMoreCollection('deliverables'),
    createDeliverable,
    publishNewVersion,
    approveDeliverable,
    requestAdjustment,
    addAnnotation,
    deleteDeliverable,
  };
}

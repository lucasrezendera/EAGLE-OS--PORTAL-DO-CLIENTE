import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ClientUser, ConversationThread } from '../../shared/types/domain';
import {
  addThreadParticipantRule,
  createRequestThreadRule,
  deleteMessageRule,
  deleteThreadRule,
  editMessageRule,
  extractMentions,
  filterAndSortThreads,
  groupMessagesByDay,
  linkThreadEntitiesRule,
  removeThreadParticipantRule,
  sendMessageRule,
  toggleArchiveThreadRule,
  toggleMessageReactionRule,
  togglePinMessageRule,
  togglePinThreadRule,
  updateThreadDetailsRule,
  updateThreadStatusRule,
} from './rules';

const ACTOR: ClientUser = {
  id: 'user-helena',
  name: 'Helena Vasconcelos',
  email: 'helena@verticearq.com.br',
  phone: '(11) 99999-0000',
  role: 'admin',
  roleLabel: 'Diretora de Marketing',
  brandIds: ['brand-vertice'],
  twoFactorEnabled: true,
  status: 'active',
};

const VIEWER: ClientUser = {
  ...ACTOR,
  id: 'user-viewer',
  name: 'Thiago Ribeiro',
  role: 'viewer',
};

const BASE_THREAD: ConversationThread = {
  id: 'conv-test-1',
  brandId: 'brand-vertice',
  category: 'deliverable',
  relatedId: 'del-1',
  relatedDeliverableId: 'del-1',
  relatedProjectId: 'proj-1',
  relatedLabel: 'Carrossel Casa Brisa',
  title: 'Ajuste de lâmina 2',
  ownerName: 'Camila Salles',
  participantIds: ['ag-2', 'user-helena'],
  status: 'in_progress',
  unreadCount: 2,
  updatedAt: '2026-12-06T08:50:00',
  messages: [
    {
      id: 'm-1',
      authorName: 'Helena Vasconcelos',
      authorOrg: 'client',
      createdAt: '2026-12-05T11:00:00',
      text: 'Oi @Camila Salles, podemos revisar o texto?',
    },
    {
      id: 'm-2',
      authorName: 'Camila Salles (EAGLE)',
      authorOrg: 'agency',
      createdAt: '2026-12-06T08:50:00',
      text: 'Claro! Subindo v2 hoje.',
    },
  ],
};

describe('conversations rules (full CRUD)', () => {
  it('extracts unique @mentions cleanly', () => {
    const mentions = extractMentions(
      'Oi @Camila Salles e @Rafael Mendonça, confirmando com @Camila Salles hoje.',
    );
    assert.deepEqual(mentions, ['Camila Salles', 'Rafael Mendonça']);
  });

  it('creates thread with linked project, deliverable, participants, and rejects cross-brand links', () => {
    const crossBrand = createRequestThreadRule({
      brandId: 'brand-vertice',
      accountLeadName: 'Marina Duarte',
      title: 'Demanda inválida',
      category: 'project',
      description: 'Tentando vincular um projeto de outra marca.',
      outOfScope: false,
      relatedProjectId: 'proj-kora',
      validProjectIds: ['proj-1'],
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T10:00:00',
    });
    assert.equal(crossBrand.ok, false);

    const created = createRequestThreadRule({
      brandId: 'brand-vertice',
      accountLeadName: 'Marina Duarte',
      ownerName: 'Camila Salles',
      title: 'Campanha Casa Brisa Q1',
      category: 'deliverable',
      description: 'Alinhando novas peças para o lançamento com @Camila Salles.',
      outOfScope: false,
      relatedProjectId: 'proj-1',
      relatedDeliverableId: 'del-1',
      relatedLabel: 'Carrossel Casa Brisa',
      participantIds: ['ag-2', 'user-rafael'],
      validProjectIds: ['proj-1'],
      validDeliverableIds: ['del-1'],
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T10:00:00',
    });
    assert.equal(created.ok, true);
    assert.equal(created.thread?.relatedProjectId, 'proj-1');
    assert.equal(created.thread?.relatedDeliverableId, 'del-1');
    assert.deepEqual(created.thread?.participantIds, ['ag-2', 'user-rafael', 'user-helena']);
  });

  it('sends message with quoted reply, attachment metadata, and clears unreadCount', () => {
    const res = sendMessageRule({
      thread: BASE_THREAD,
      text: 'Perfeito @Camila Salles, segue o briefing atualizado.',
      attachment: { name: 'Briefing_v3.pdf', type: 'pdf', size: '1,2 MB' },
      replyTo: { id: 'm-2', authorName: 'Camila Salles (EAGLE)', excerpt: 'Claro! Subindo v2 hoje.' },
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T10:15:00',
    });

    assert.equal(res.ok, true);
    assert.equal(res.updated?.unreadCount, 0);
    assert.equal(res.updated?.messages.length, 3);
    const created = res.updated?.messages[2];
    assert.equal(created?.attachmentName, 'Briefing_v3.pdf');
    assert.equal(created?.replyTo?.id, 'm-2');
    assert.deepEqual(created?.mentions, ['Camila Salles']);
  });

  it('toggles emoji reactions, edits/deletes only own messages', () => {
    const reacted = toggleMessageReactionRule({
      thread: BASE_THREAD,
      messageId: 'm-2',
      emoji: '🔥',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(reacted.ok, true);
    assert.equal(reacted.updated?.messages[1].reactions?.[0].users.length, 1);

    const blockedEdit = editMessageRule({
      thread: BASE_THREAD,
      messageId: 'm-2',
      newText: 'Tentativa',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(blockedEdit.ok, false);

    const edited = editMessageRule({
      thread: BASE_THREAD,
      messageId: 'm-1',
      newText: 'Oi @Camila Salles, texto revisado!',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(edited.ok, true);
    assert.equal(edited.updated?.messages[0].edited, true);

    const blockedDel = deleteMessageRule({
      thread: BASE_THREAD,
      messageId: 'm-2',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(blockedDel.ok, false);

    const deleted = deleteMessageRule({
      thread: BASE_THREAD,
      messageId: 'm-1',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(deleted.ok, true);
    assert.equal(deleted.updated?.messages.length, 1);
  });

  it('updates thread details, links/unlinks project & deliverable, and manages participants', () => {
    const edited = updateThreadDetailsRule({
      thread: BASE_THREAD,
      patch: { title: 'Novo assunto consolidado', outOfScope: true },
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T11:00:00',
    });
    assert.equal(edited.ok, true);
    assert.equal(edited.updated?.title, 'Novo assunto consolidado');
    assert.equal(edited.updated?.outOfScope, true);

    const unlinked = linkThreadEntitiesRule({
      thread: edited.updated!,
      relatedProjectId: 'proj-2',
      relatedDeliverableId: null,
      relatedLabel: 'Projeto 2',
      validProjectIds: ['proj-1', 'proj-2'],
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T11:05:00',
    });
    assert.equal(unlinked.ok, true);
    assert.equal(unlinked.updated?.relatedProjectId, 'proj-2');
    assert.equal(unlinked.updated?.relatedDeliverableId, undefined);

    const added = addThreadParticipantRule({
      thread: unlinked.updated!,
      participantId: 'user-rafael',
      validParticipantIds: ['ag-2', 'user-helena', 'user-rafael'],
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(added.ok, true);
    assert.equal(added.updated?.participantIds?.includes('user-rafael'), true);

    const removed = removeThreadParticipantRule({
      thread: added.updated!,
      participantId: 'user-rafael',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(removed.ok, true);
    assert.equal(removed.updated?.participantIds?.includes('user-rafael'), false);

    // Guard: cannot remove last remaining participant
    const oneLeft = removeThreadParticipantRule({
      thread: removed.updated!,
      participantId: 'ag-2',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    const blockedLast = removeThreadParticipantRule({
      thread: oneLeft.updated!,
      participantId: 'user-helena',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(blockedLast.ok, false);
  });

  it('archives/restores threads, enforces RBAC on delete, and filters/groups cleanly', () => {
    const pinnedMsg = togglePinMessageRule({
      thread: BASE_THREAD,
      messageId: 'm-2',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(pinnedMsg.pinned, true);

    const pinnedThread = togglePinThreadRule({
      thread: BASE_THREAD,
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(pinnedThread.pinned, true);

    const archived = toggleArchiveThreadRule({
      thread: pinnedThread.updated!,
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T12:00:00',
    });
    assert.equal(archived.archived, true);
    assert.equal(archived.updated?.pinned, false);

    const viewerDelete = deleteThreadRule({
      thread: BASE_THREAD,
      actor: VIEWER,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(viewerDelete.ok, false);

    const adminDelete = deleteThreadRule({
      thread: BASE_THREAD,
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
    });
    assert.equal(adminDelete.ok, true);

    const resolved = updateThreadStatusRule({
      thread: BASE_THREAD,
      status: 'resolved',
      actor: ACTOR,
      activeBrandId: 'brand-vertice',
      timestamp: '2026-12-06T12:10:00',
    });
    assert.equal(resolved.updated?.status, 'resolved');

    const activeList = filterAndSortThreads([archived.updated!, BASE_THREAD], 'all', '');
    assert.equal(activeList.length, 1);
    assert.equal(activeList[0].id, BASE_THREAD.id);

    const archivedList = filterAndSortThreads([archived.updated!, BASE_THREAD], 'archived', '');
    assert.equal(archivedList.length, 1);
    assert.equal(archivedList[0].archived, true);

    const groups = groupMessagesByDay(BASE_THREAD.messages);
    assert.equal(groups.length, 2);
  });
});

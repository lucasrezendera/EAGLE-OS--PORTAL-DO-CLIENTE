import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ClientUser, PortalNotification } from '../../shared/types/domain';
import {
  computeNotificationCounts,
  filterNotificationsByTab,
  filterNotificationsForUser,
  groupNotificationsByRecency,
} from './rules';

const ADMIN_USER: ClientUser = {
  id: 'u-admin',
  name: 'Helena',
  email: 'helena@verticearq.com.br',
  phone: '(11) 99999-0000',
  role: 'admin',
  roleLabel: 'Diretora',
  brandIds: ['brand-vertice'],
  twoFactorEnabled: false,
  status: 'active',
};

const APPROVER_USER: ClientUser = {
  ...ADMIN_USER,
  id: 'u-approver',
  role: 'approver',
};

const SAMPLE_NOTIFICATIONS: PortalNotification[] = [
  {
    id: 'n1',
    brandId: 'brand-vertice',
    category: 'new_version',
    title: 'Nova versão v2',
    description: 'Carrossel atualizado',
    createdAt: '2026-12-06T09:00:00',
    read: false,
    requiresAction: true,
    groupKey: 'approvals',
    targetSection: 'approvals',
    targetItemId: 'del-1',
  },
  {
    id: 'n2',
    brandId: 'brand-vertice',
    category: 'financial',
    title: 'Fatura disponível',
    description: 'NFS-e emitida',
    createdAt: '2026-12-05T10:00:00',
    read: false,
    requiresAction: true,
    groupKey: 'financial',
    targetSection: 'financial',
  },
  {
    id: 'n3',
    brandId: 'brand-vertice',
    category: 'report',
    title: 'Relatório fechado',
    description: 'Novembro publicado',
    createdAt: '2026-12-03T16:00:00',
    read: true,
    requiresAction: false,
    groupKey: 'reports',
    targetSection: 'results',
  },
  {
    id: 'n4',
    brandId: 'brand-kora',
    category: 'deadline',
    title: 'Outra marca',
    description: 'Deve ficar isolada',
    createdAt: '2026-12-06T08:00:00',
    read: false,
    requiresAction: true,
    groupKey: 'deadlines',
    targetSection: 'calendar',
  },
];

describe('notifications rules', () => {
  it('filters by active brand and hides financial alerts from users without permission', () => {
    const adminVisible = filterNotificationsForUser(
      SAMPLE_NOTIFICATIONS,
      ADMIN_USER,
      'brand-vertice',
    );
    assert.deepEqual(
      adminVisible.map((n) => n.id),
      ['n1', 'n2', 'n3'],
    );

    const approverVisible = filterNotificationsForUser(
      SAMPLE_NOTIFICATIONS,
      APPROVER_USER,
      'brand-vertice',
    );
    assert.deepEqual(
      approverVisible.map((n) => n.id),
      ['n1', 'n3'],
    );
  });

  it('computes all, unread, and action counts accurately', () => {
    const visible = filterNotificationsForUser(
      SAMPLE_NOTIFICATIONS,
      ADMIN_USER,
      'brand-vertice',
    );
    assert.deepEqual(computeNotificationCounts(visible), {
      all: 3,
      unread: 2,
      action: 2,
    });
  });

  it('filters by tab (all, action, unread)', () => {
    const visible = filterNotificationsForUser(
      SAMPLE_NOTIFICATIONS,
      ADMIN_USER,
      'brand-vertice',
    );
    assert.deepEqual(
      filterNotificationsByTab(visible, 'action').map((n) => n.id),
      ['n1', 'n2'],
    );
    assert.deepEqual(
      filterNotificationsByTab(visible, 'unread').map((n) => n.id),
      ['n1', 'n2'],
    );
    assert.deepEqual(
      filterNotificationsByTab(visible, 'all').map((n) => n.id),
      ['n1', 'n2', 'n3'],
    );
  });

  it('groups notifications into today and earlier sorted newest-first', () => {
    const visible = filterNotificationsForUser(
      SAMPLE_NOTIFICATIONS,
      ADMIN_USER,
      'brand-vertice',
    );
    const groups = groupNotificationsByRecency(visible, '2026-12-06T12:00:00');
    assert.deepEqual(
      groups.today.map((n) => n.id),
      ['n1'],
    );
    assert.deepEqual(
      groups.earlier.map((n) => n.id),
      ['n2', 'n3'],
    );
  });
});

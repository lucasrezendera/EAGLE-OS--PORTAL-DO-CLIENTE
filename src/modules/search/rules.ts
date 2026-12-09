import type {
  ClientUser,
  NavSection,
  PortalState,
} from '../../shared/types/domain';
import { hasPermission } from '../clients/permissions';

export interface GlobalSearchResult {
  id: string;
  section: NavSection;
  itemId?: string;
  typeLabel: string;
  title: string;
  meta: string;
}

/**
 * Brand-scoped and permission-aware global search.
 * Strictly omits invoices and financial contracts for roles lacking `view_financial`.
 */
export function searchPortalRecords(
  state: PortalState,
  actor: ClientUser,
  activeBrandId: string,
  query: string,
  limit = 10,
): GlobalSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q || !actor.brandIds.includes(activeBrandId)) return [];

  const matches: GlobalSearchResult[] = [];
  const canViewFinancial = hasPermission(actor.role, 'view_financial');

  for (const project of state.projects) {
    if (project.brandId !== activeBrandId) continue;
    if (
      project.name.toLowerCase().includes(q) ||
      project.objective.toLowerCase().includes(q)
    ) {
      matches.push({
        id: `p-${project.id}`,
        section: 'projects',
        itemId: project.id,
        typeLabel: 'Projeto',
        title: project.name,
        meta: project.agencyOwner.name,
      });
    }
  }

  for (const deliverable of state.deliverables) {
    if (deliverable.brandId !== activeBrandId) continue;
    if (
      deliverable.title.toLowerCase().includes(q) ||
      deliverable.campaign.toLowerCase().includes(q) ||
      deliverable.channel.toLowerCase().includes(q)
    ) {
      matches.push({
        id: `d-${deliverable.id}`,
        section: 'approvals',
        itemId: deliverable.id,
        typeLabel: 'Entrega',
        title: deliverable.title,
        meta: `${deliverable.channel} · v${deliverable.currentVersion}`,
      });
    }
  }

  for (const file of state.files) {
    if (file.brandId !== activeBrandId) continue;
    if (file.category === 'Contratos' && !canViewFinancial) continue;
    if (
      file.name.toLowerCase().includes(q) ||
      file.category.toLowerCase().includes(q) ||
      file.projectName.toLowerCase().includes(q)
    ) {
      matches.push({
        id: `f-${file.id}`,
        section: 'files',
        itemId: file.id,
        typeLabel: 'Arquivo',
        title: file.name,
        meta: `${file.category} · ${file.version}`,
      });
    }
  }

  if (canViewFinancial) {
    for (const invoice of state.invoices) {
      if (invoice.brandId !== activeBrandId) continue;
      if (
        invoice.number.toLowerCase().includes(q) ||
        invoice.projectName.toLowerCase().includes(q) ||
        invoice.periodLabel.toLowerCase().includes(q) ||
        invoice.fiscalNote?.number.toLowerCase().includes(q)
      ) {
        matches.push({
          id: `i-${invoice.id}`,
          section: 'financial',
          itemId: invoice.id,
          typeLabel: 'Fatura',
          title: `${invoice.number} — ${invoice.periodLabel}`,
          meta: invoice.projectName,
        });
      }
    }

    for (const contract of state.contracts) {
      if (contract.brandId !== activeBrandId) continue;
      if (contract.title.toLowerCase().includes(q) || contract.type.toLowerCase().includes(q)) {
        matches.push({
          id: `c-${contract.id}`,
          section: 'financial',
          itemId: contract.id,
          typeLabel: 'Contrato',
          title: contract.title,
          meta: contract.type,
        });
      }
    }
  }

  for (const thread of state.conversations) {
    if (thread.brandId !== activeBrandId) continue;
    if (
      thread.title.toLowerCase().includes(q) ||
      thread.relatedLabel?.toLowerCase().includes(q)
    ) {
      matches.push({
        id: `t-${thread.id}`,
        section: 'conversations',
        itemId: thread.id,
        typeLabel: 'Conversa',
        title: thread.title,
        meta: thread.ownerName,
      });
    }
  }

  return matches.slice(0, limit);
}

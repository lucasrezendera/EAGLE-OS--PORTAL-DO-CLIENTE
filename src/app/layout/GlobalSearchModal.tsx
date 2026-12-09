import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Modal, SearchInput } from '../../shared/ui';
import { hasPermission } from '../../modules/clients/permissions';
import { useNavigation, usePortalSearch, useSession } from '../providers';

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const { activeBrand, currentUser } = useSession();
  const { navigateTo } = useNavigation();
  const { search } = usePortalSearch();

  const canViewFinancial = hasPermission(currentUser.role, 'view_financial');

  const results = useMemo(() => search(query), [search, query]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Busca rápida"
      subtitle={`Pesquise dentro de ${activeBrand.name}`}
      size="md"
    >
      <div className="space-y-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={
            canViewFinancial
              ? 'Ex.: Casa Brisa, FAT-2026, Manual, LinkedIn...'
              : 'Ex.: Casa Brisa, Manual, LinkedIn...'
          }
          ariaLabel="Buscar em todo o portal"
        />

        {!query.trim() ? (
          <p className="text-[13px] text-ink-secondary py-4 text-center">
            {canViewFinancial
              ? 'Digite para localizar projetos, entregas, arquivos, conversas ou faturas.'
              : 'Digite para localizar projetos, entregas, arquivos ou conversas (dados financeiros ocultos para seu perfil).'}
          </p>
        ) : results.length === 0 ? (
          <p className="text-[13px] text-ink-secondary py-6 text-center">
            Nenhum resultado encontrado para &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] rounded-2xl bg-elevated overflow-hidden">
            {results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  navigateTo(hit.section, hit.itemId);
                  handleClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.04] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-medium text-ink-strong truncate">{hit.title}</div>
                  <div className="text-[12px] text-ink-secondary truncate">
                    {hit.typeLabel} · {hit.meta}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-ink-secondary shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

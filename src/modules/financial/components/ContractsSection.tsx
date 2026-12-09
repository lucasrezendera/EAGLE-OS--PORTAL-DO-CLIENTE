import { Download, FileText } from 'lucide-react';
import type { ContractDocument } from '../../../shared/types/domain';
import { formatCurrencyBRL, formatDateFull, formatFileSize } from '../../../shared/formatters';
import { Button, Surface } from '../../../shared/ui';

export interface ContractsSectionProps {
  contracts: ContractDocument[];
  onDownloadContract: (contract: ContractDocument) => void;
}

export function ContractsSection({ contracts, onDownloadContract }: ContractsSectionProps) {
  if (contracts.length === 0) return null;

  return (
    <Surface padding="lg" className="space-y-4">
      <div>
        <h2 className="text-[17px] font-semibold text-ink-strong">
          Contratos e aditivos vigentes
        </h2>
        <p className="text-[13px] text-ink-secondary mt-0.5">
          Documentos comerciais vinculados à conta ativa.
        </p>
      </div>

      <div className="divide-y divide-white/[0.06]">
        {contracts.map((contract) => (
          <div
            key={contract.id}
            className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-elevated flex items-center justify-center text-accent shrink-0 mt-0.5">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink-strong truncate">
                  {contract.title}
                </p>
                <p className="text-[12px] text-ink-secondary mt-0.5">
                  {contract.type} · Assinado em {formatDateFull(contract.signedAt)} · Vigência até{' '}
                  {formatDateFull(contract.validUntil)} · {formatCurrencyBRL(contract.monthlyValue)} ·{' '}
                  {formatFileSize(contract.fileSizeBytes)}
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onDownloadContract(contract)}
              leftIcon={<Download className="w-3.5 h-3.5" />}
            >
              Baixar resumo
            </Button>
          </div>
        ))}
      </div>
    </Surface>
  );
}

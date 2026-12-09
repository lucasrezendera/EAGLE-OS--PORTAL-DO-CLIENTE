import { ArrowRight } from 'lucide-react';
import { Avatar, Button, Modal } from '../../shared/ui';
import { useNavigation, useSession } from '../providers';

export interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  const { activeBrand } = useSession();
  const { navigateTo } = useNavigation();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ajuda e atendimento EAGLE"
      subtitle="Fale diretamente com a liderança da sua conta"
      size="md"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-elevated">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={activeBrand.accountLead.name} tone="agency" size="md" />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-ink-strong truncate">
                {activeBrand.accountLead.name}
              </p>
              <p className="text-[12px] text-ink-secondary truncate">
                {activeBrand.accountLead.roleTitle} · {activeBrand.accountLead.email}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => {
              onClose();
              navigateTo('conversations');
            }}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            Conversar
          </Button>
        </div>

        <div className="space-y-2.5 text-[13px]">
          <div className="p-3.5 rounded-2xl bg-elevated/60">
            <p className="font-semibold text-ink-strong">Como aprovar ou pedir ajustes?</p>
            <p className="text-ink-secondary mt-1">
              Abra uma entrega no Estúdio de Aprovação, clique na imagem para marcar pontos ou use a barra inferior para registrar ajustes na versão vigente.
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-elevated/60">
            <p className="font-semibold text-ink-strong">Onde ficam as notas fiscais e comprovantes?</p>
            <p className="text-ink-secondary mt-1">
              Na área Financeiro (disponível para perfis Administrador e Gestor Financeiro), clique em qualquer fatura para copiar Pix/Boleto, anexar comprovante ou baixar a NFS-e.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

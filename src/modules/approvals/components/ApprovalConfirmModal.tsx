import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { Deliverable } from '../../../shared/types/domain';
import { Button, Modal, Textarea } from '../../../shared/ui';

export interface ApprovalConfirmModalProps {
  open: boolean;
  onClose: () => void;
  deliverable: Deliverable;
  onConfirm: (note?: string) => void;
}

export function ApprovalConfirmModal({
  open,
  onClose,
  deliverable,
  onConfirm,
}: ApprovalConfirmModalProps) {
  const [note, setNote] = useState('');

  const handleConfirm = () => {
    onConfirm(note.trim() || undefined);
    setNote('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Confirmar aprovação · v${deliverable.currentVersion}`}
      subtitle={deliverable.title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            Confirmar aprovação
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-[14px] text-ink-primary leading-relaxed">
          Sua aprovação será registrada na versão vigente <strong>v{deliverable.currentVersion}</strong>.
          Quando todos os aprovadores concluírem, o material será liberado no calendário e salvo em Arquivos.
        </p>
        <Textarea
          label="Observação opcional"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex.: Aprovado para publicação conforme cronograma."
          rows={3}
        />
      </div>
    </Modal>
  );
}

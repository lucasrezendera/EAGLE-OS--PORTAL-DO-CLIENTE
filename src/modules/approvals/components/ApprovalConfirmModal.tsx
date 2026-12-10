import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { Deliverable } from '../../../shared/types/domain';
import { Button, Modal, Textarea } from '../../../shared/ui';

export interface ApprovalConfirmModalProps {
  open: boolean;
  onClose: () => void;
  deliverable: Deliverable;
  onConfirm: (note?: string) => Promise<{ ok: boolean } | void> | void;
}

export function ApprovalConfirmModal({
  open,
  onClose,
  deliverable,
  onConfirm,
}: ApprovalConfirmModalProps) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await onConfirm(note.trim() || undefined);
      if (!res || res.ok) {
        setNote('');
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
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
          <Button variant="ghost" size="sm" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            size="sm"
            onClick={handleConfirm}
            disabled={submitting}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
          >
            {submitting ? 'Registrando...' : 'Confirmar aprovação'}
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

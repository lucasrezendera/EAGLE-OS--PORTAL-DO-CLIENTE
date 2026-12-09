import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import type { AssetFile, Project } from '../../../shared/types/domain';
import { formatFileSize } from '../../../shared/formatters';
import { Button, Modal, Select, TextInput } from '../../../shared/ui';
import { compressImageToDataUrl } from '../../../app/firebase/mediaUtils';

export interface UploadFileModalProps {
  open: boolean;
  brandName: string;
  projects: Project[];
  onClose: () => void;
  onSubmit: (input: {
    name: string;
    category: AssetFile['category'];
    projectId?: string;
    sizeBytes: number;
    version?: string;
    previewUrl?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function UploadFileModal({
  open,
  brandName,
  projects,
  onClose,
  onSubmit,
}: UploadFileModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetFile['category']>('Marca');
  const [projectId, setProjectId] = useState('');
  const [version, setVersion] = useState('v1');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setCategory('Marca');
    setProjectId(projects[0]?.id ?? '');
    setVersion('v1');
    setSizeBytes(0);
    setPreviewUrl(undefined);
    setError(undefined);
  }, [open, projects]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setName(file.name);
    setSizeBytes(file.size);
    setError(undefined);
    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageToDataUrl(file);
        setPreviewUrl(compressed);
      } catch {
        setPreviewUrl(undefined);
      }
    } else {
      setPreviewUrl(undefined);
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim()) {
      setError('Selecione um arquivo ou informe o nome do documento.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onSubmit({
        name: name.trim(),
        category,
        projectId: projectId || undefined,
        sizeBytes: sizeBytes || 128_000,
        version: version.trim() || 'v1',
        previewUrl,
      });
      if (!res.ok) {
        setError(res.error ?? 'Erro ao salvar arquivo.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Enviar arquivo ao acervo"
      subtitle={`Repositório oficial de ${brandName}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          ref={inputRef}
          type="file"
          onChange={(e) => void handleFilePick(e)}
          className="hidden"
          aria-hidden="true"
        />

        {previewUrl ? (
          <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-canvas">
            <img src={previewUrl} alt={name} className="w-full h-44 object-cover" />
            <button
              type="button"
              onClick={() => setPreviewUrl(undefined)}
              aria-label="Remover prévia"
              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/70 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full py-7 px-4 rounded-2xl border border-dashed border-white/[0.14] hover:border-accent/55 bg-canvas/60 hover:bg-canvas transition-colors flex flex-col items-center gap-2 text-center cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-accent/14 text-accent inline-flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </span>
            <span className="text-[13.5px] font-medium text-ink-strong">
              {name ? `${name} (${formatFileSize(sizeBytes)})` : 'Selecionar arquivo do computador'}
            </span>
            <span className="text-[12px] text-ink-secondary">
              Imagens (PNG, JPG, WebP) recebem prévia visual; PDFs e docs ficam indexados no acervo.
            </span>
          </button>
        )}

        <TextInput
          label="Nome do arquivo"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Manual_de_Marca_2026.pdf"
          error={error}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <Select
            label="Categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value as AssetFile['category'])}
            options={[
              { value: 'Marca', label: 'Marca' },
              { value: 'Entregas finais', label: 'Entregas finais' },
              { value: 'Relatórios', label: 'Relatórios' },
              { value: 'Documentos', label: 'Documentos' },
              { value: 'Contratos', label: 'Contratos' },
            ]}
          />
          <Select
            label="Projeto"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[
              { value: '', label: 'Acervo Geral' },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <TextInput
            label="Versão"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="v1"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            Salvar arquivo
          </Button>
        </div>
      </form>
    </Modal>
  );
}

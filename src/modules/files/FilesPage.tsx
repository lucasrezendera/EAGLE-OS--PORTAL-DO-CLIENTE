import React, { useState, useMemo } from 'react';
import {
  Download,
  FolderArchive,
  History,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Film,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { AssetFile } from '../../types/portal';
import { EmptyState, MediaFrame, Surface } from '../../components/ui/DataDisplay';
import { Button } from '../../components/ui/Button';
import { SearchInput, SegmentedControl, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Overlay';
import { formatDateFull, formatFileSize } from '../../utils/formatters';
import { downloadTextArtifact, searchItems } from '../../utils/collections';

export function FilesPage() {
  const { files, projects, pushToast } = usePortal();
  const [category, setCategory] = useState<'all' | AssetFile['category']>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [historyFile, setHistoryFile] = useState<AssetFile | null>(null);

  const filtered = useMemo(() => {
    const byFilters = files.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (projectFilter !== 'all' && f.projectId !== projectFilter) return false;
      return true;
    });
    return searchItems(byFilters, query, (f) => [f.name, f.projectName, f.category, f.fileType]);
  }, [files, category, projectFilter, query]);

  const handleDownload = (file: AssetFile) => {
    downloadTextArtifact(
      file.name,
      `ACERVO OFICIAL EAGLE OS — ARQUIVO APROVADO\nArquivo: ${file.name}\nVersão válida: ${file.version}\nProjeto: ${file.projectName}\nAprovado por: ${file.approvedBy ?? 'EAGLE'}`,
    );
    pushToast({
      tone: 'success',
      title: 'Download iniciado',
      description: `${file.name} (${file.version})`,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold text-[#F2F4F7]">Arquivos e acervo</h1>
        <p className="text-[14px] text-[#A3AEBA] mt-1">
          Apenas materiais aprovados, contratos, relatórios fechados e ativos oficiais da marca.
          Rascunhos internos da agência permanecem fora deste acervo.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Filtrar acervo por categoria"
          value={category}
          onChange={setCategory}
          options={[
            { value: 'all', label: 'Todos', count: files.length },
            { value: 'Marca', label: 'Marca' },
            { value: 'Entregas finais', label: 'Entregas finais' },
            { value: 'Relatórios', label: 'Relatórios' },
            { value: 'Contratos', label: 'Contratos' },
          ]}
        />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <Select
            aria-label="Filtrar por projeto"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Todos os projetos' },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Buscar arquivo..."
            className="sm:w-64"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderArchive className="w-5 h-5" />}
          title="Nenhum arquivo encontrado"
          description="Ajuste os filtros ou aprove entregas pendentes para que elas entrem automaticamente no acervo final."
          actionLabel="Limpar filtros"
          onAction={() => {
            setCategory('all');
            setProjectFilter('all');
            setQuery('');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((file) => (
            <Surface
              key={file.id}
              className="p-5 flex flex-col justify-between gap-4 hover:border-white/[0.14] transition-colors"
            >
              <div className="space-y-3">
                {file.previewUrl ? (
                  <div className="aspect-[16/9] rounded-[14px] overflow-hidden border border-white/[0.06]">
                    <MediaFrame
                      src={file.previewUrl}
                      alt={file.name}
                      fallbackTitle={file.name}
                      className="w-full h-full"
                    />
                  </div>
                ) : (
                  <div className="h-12 w-12 rounded-[14px] bg-[#1C2129] border border-white/[0.07] flex items-center justify-center text-[#9FDCE6]">
                    {file.fileType === 'MP4' ? (
                      <Film className="w-5 h-5" />
                    ) : file.fileType === 'JPG' || file.fileType === 'PNG' ? (
                      <ImageIcon className="w-5 h-5" />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-2 text-[12px] text-[#A3AEBA]">
                    <span>{file.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{file.fileType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatFileSize(file.sizeBytes)}</span>
                  </div>
                  <p className="text-[15px] font-semibold text-[#F2F4F7] mt-1 break-all">
                    {file.name}
                  </p>
                  <p className="text-[12px] text-[#A3AEBA] mt-1">{file.projectName}</p>
                </div>

                <div className="flex items-center justify-between text-[12px] pt-1">
                  <span className="text-emerald-300 inline-flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Versão válida ({file.version})</span>
                  </span>
                  <span className="text-[#A3AEBA] tabular-nums">
                    {formatDateFull(file.updatedAt)}
                  </span>
                </div>
              </div>

              <div className="pt-3.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                {file.previousVersions && file.previousVersions.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setHistoryFile(file)}
                    className="text-[12px] text-[#A3AEBA] hover:text-[#F2F4F7] inline-flex items-center gap-1"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Versões anteriores ({file.previousVersions.length})</span>
                  </button>
                ) : (
                  <span className="text-[12px] text-[#A3AEBA] truncate">
                    {file.approvedBy ? `Aprovado por ${file.approvedBy}` : 'Arquivo oficial'}
                  </span>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  onClick={() => handleDownload(file)}
                >
                  Baixar
                </Button>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Version History Modal */}
      <Modal
        open={Boolean(historyFile)}
        onClose={() => setHistoryFile(null)}
        title={`Histórico de versões · ${historyFile?.name ?? ''}`}
        subtitle="A versão vigente permanece destacada no acervo para evitar uso de materiais desatualizados."
      >
        {historyFile && (
          <div className="space-y-3">
            <div className="p-4 rounded-[14px] bg-[#9FDCE6]/10 border border-[#9FDCE6]/30 flex items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold text-[#F2F4F7]">
                  {historyFile.version} · Versão válida atual
                </p>
                <p className="text-[12px] text-[#A3AEBA] tabular-nums">
                  Atualizado em {formatDateFull(historyFile.updatedAt)}
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={() => handleDownload(historyFile)}>
                Baixar atual
              </Button>
            </div>
            {historyFile.previousVersions?.map((prev) => (
              <div
                key={prev.version}
                className="p-4 rounded-[14px] bg-[#1C2129] border border-white/[0.06] flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[14px] font-medium text-[#E6E9ED]">{prev.version} · Arquivada</p>
                  <p className="text-[12px] text-[#A3AEBA]">{prev.note}</p>
                  <p className="text-[11px] text-[#A3AEBA]/75 mt-0.5 tabular-nums">
                    {formatDateFull(prev.updatedAt)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    handleDownload({ ...historyFile, version: prev.version })
                  }
                >
                  Consultar
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

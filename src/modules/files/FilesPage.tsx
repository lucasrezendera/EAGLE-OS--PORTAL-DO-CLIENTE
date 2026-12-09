import { useMemo, useState } from 'react';
import { Download, FileText, FolderOpen, History, Plus, Trash2 } from 'lucide-react';
import type { AssetFile } from '../../shared/types/domain';
import { formatDateFull, formatFileSize } from '../../shared/formatters';
import { searchItems } from '../../shared/utils/collections';
import {
  Button,
  EmptyState,
  SearchInput,
  SegmentedControl,
  Select,
  Surface,
} from '../../shared/ui';
import {
  useFilesModule,
  usePortalServices,
  useProjectsModule,
  useSession,
} from '../../app/providers';
import { UploadFileModal } from './components/UploadFileModal';

type CategoryFilter = 'all' | AssetFile['category'];

export function FilesPage() {
  const { activeBrand } = useSession();
  const { files, uploadFile, deleteFile } = useFilesModule();
  const { projects } = useProjectsModule();
  const { exportDocument } = usePortalServices();

  const [category, setCategory] = useState<CategoryFilter>('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  const projectNames = useMemo(
    () => Array.from(new Set(files.map((f) => f.projectName))),
    [files],
  );

  const filtered = useMemo(() => {
    const byCat = category === 'all' ? files : files.filter((f) => f.category === category);
    const byProj =
      projectFilter === 'all' ? byCat : byCat.filter((f) => f.projectName === projectFilter);
    return searchItems(byProj, query, (f) => [f.name, f.projectName, f.category, f.version]);
  }, [files, category, projectFilter, query]);

  const handleDownload = (file: AssetFile) => {
    if (file.previewUrl && file.previewUrl.startsWith('data:image/')) {
      const a = document.createElement('a');
      a.href = file.previewUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    exportDocument(
      `${file.name}.txt`,
      [
        `Arquivo: ${file.name}`,
        `Categoria: ${file.category}`,
        `Projeto: ${file.projectName}`,
        `Versão vigente: ${file.version}`,
        `Atualizado em: ${formatDateFull(file.updatedAt)}`,
        `Aprovado por: ${file.approvedBy ?? 'Equipe EAGLE'}`,
      ].join('\n'),
      'Arquivo do acervo',
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] sm:text-[38px] font-light text-ink-strong tracking-tight leading-none">
          Arquivos
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Filtrar arquivos por categoria"
            value={category}
            onChange={setCategory}
            options={[
              { value: 'all', label: 'Todos', count: files.length },
              { value: 'Marca', label: 'Marca' },
              { value: 'Entregas finais', label: 'Aprovados' },
              { value: 'Relatórios', label: 'Relatórios' },
              { value: 'Contratos', label: 'Contratos' },
            ]}
          />
          <Select
            aria-label="Filtrar por projeto"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Projetos' },
              ...projectNames.map((p) => ({ value: p, label: p })),
            ]}
            className="w-44"
          />
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Buscar..."
            ariaLabel="Buscar arquivos"
            className="w-full sm:w-44"
          />
          <Button
            size="sm"
            onClick={() => setUploadOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Enviar arquivo
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="w-5 h-5" />}
          title="Nenhum arquivo encontrado"
          description={
            files.length === 0
              ? `Envie manuais de marca, referências ou entregas finais para o acervo de ${activeBrand.name}.`
              : 'Altere o filtro acima ou envie um novo arquivo.'
          }
          actionLabel="Enviar arquivo"
          onAction={() => setUploadOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((file) => {
            if (file.previewUrl) {
              return (
                <div
                  key={file.id}
                  className="media-dark-surface group relative min-h-[260px] rounded-[26px] overflow-hidden bg-surface border border-white/[0.08] flex flex-col justify-between p-5"
                >
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-b from-canvas/45 via-canvas/10 to-canvas/90"
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full bg-canvas/75 backdrop-blur-md border border-white/[0.1] text-[11.5px] font-medium text-ink-strong">
                      {file.version} · {file.name.split('.').pop()?.toUpperCase() ?? 'IMG'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Remover ${file.name}`}
                        onClick={() => void deleteFile(file.id)}
                        className="w-9 h-9 rounded-full bg-canvas/75 backdrop-blur-md text-ink-primary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Baixar ${file.name}`}
                        onClick={() => handleDownload(file)}
                        className="w-10 h-10 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 inline-flex items-center justify-center transition-opacity cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="relative z-10">
                    <p className="text-[15px] font-medium text-ink-strong truncate">{file.name}</p>
                    <p className="text-[12px] text-ink-primary/80 mt-0.5">
                      {file.category} · {formatFileSize(file.sizeBytes)}
                    </p>
                  </div>
                </div>
              );
            }

            return (
              <Surface
                key={file.id}
                padding="lg"
                className="min-h-[260px] flex flex-col justify-between gap-6"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-10 h-10 rounded-full bg-elevated inline-flex items-center justify-center text-accent">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-elevated text-[11.5px] text-ink-primary">
                      {file.version}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover ${file.name}`}
                      onClick={() => void deleteFile(file.id)}
                      className="w-8 h-8 rounded-full hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-[15px] font-medium text-ink-strong truncate">{file.name}</p>
                  <p className="text-[12.5px] text-ink-secondary mt-1">
                    {file.category} · {formatFileSize(file.sizeBytes)}
                  </p>
                </div>

                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <span className="text-[12px] text-ink-secondary inline-flex items-center gap-1.5">
                    {file.previousVersions && file.previousVersions.length > 0 ? (
                      <>
                        <History className="w-3.5 h-3.5" />
                        <span>Histórico ({file.previousVersions.length})</span>
                      </>
                    ) : (
                      <span>{formatDateFull(file.updatedAt)}</span>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDownload(file)}
                    className="h-9 px-4 rounded-full border border-white/[0.1] hover:border-accent/45 bg-elevated/60 hover:bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      <UploadFileModal
        open={uploadOpen}
        brandName={activeBrand.name}
        projects={projects}
        onClose={() => setUploadOpen(false)}
        onSubmit={uploadFile}
      />
    </div>
  );
}

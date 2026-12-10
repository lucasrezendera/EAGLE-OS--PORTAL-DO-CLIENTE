import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  FolderOpen,
  History,
  Maximize2,
  Play,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AssetFile } from '../../shared/types/domain';
import { formatDateFull, formatFileSize } from '../../shared/formatters';
import { searchItems } from '../../shared/utils/collections';
import {
  Button,
  EmptyState,
  Modal,
  SearchInput,
  SegmentedControl,
  Select,
  Surface,
} from '../../shared/ui';
import {
  downloadAssetFromUrl,
  isImageUrl,
  isPdfUrl,
  isVideoUrl,
} from '../../app/supabase/mediaUtils';
import {
  getDownloadStorageUrl,
  getSignedStorageUrl,
  useSignedStorageUrl,
} from '../../app/supabase/storageService';
import {
  useFilesModule,
  usePortalServices,
  useProjectsModule,
  useSession,
} from '../../app/providers';
import { UploadFileModal } from './components/UploadFileModal';

type CategoryFilter = 'all' | AssetFile['category'];

interface PreviewState {
  kind: 'pdf' | 'image' | 'video';
  file: AssetFile;
  url: string;
  posterUrl?: string;
}

interface FileCardProps {
  file: AssetFile;
  canDelete: boolean;
  onDelete: (fileId: string) => void;
  onDownload: (file: AssetFile) => void;
  onPreview: (kind: PreviewState['kind'], file: AssetFile, resolvedUrl: string, posterUrl?: string) => void;
}

function FileCard({ file, canDelete, onDelete, onDownload, onPreview }: FileCardProps) {
  const thumbUrl = useSignedStorageUrl(file.thumbnailStoragePath, file.previewUrl);
  const mediaUrl = useSignedStorageUrl(
    file.storagePath,
    file.downloadUrl ?? file.previewUrl,
  );

  const isImg = Boolean(
    (mediaUrl || thumbUrl) &&
      isImageUrl(mediaUrl ?? thumbUrl, file.mimeType, file.fileType),
  );
  const isVid = Boolean(
    (mediaUrl || file.storagePath) &&
      isVideoUrl(mediaUrl ?? file.name, file.mimeType, file.fileType),
  );
  const isPdf = Boolean(
    (mediaUrl || file.storagePath) &&
      isPdfUrl(mediaUrl ?? file.name, file.mimeType, file.fileType),
  );

  if (isImg || isVid) {
    const cardImage = thumbUrl ?? (isImg ? mediaUrl : undefined);
    return (
      <div className="media-dark-surface group relative min-h-[260px] rounded-[26px] overflow-hidden bg-surface border border-white/[0.08] flex flex-col justify-between p-5">
        {cardImage ? (
          <img
            src={cardImage}
            alt={file.name}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : isVid && mediaUrl ? (
          <video
            src={mediaUrl}
            muted
            playsInline
            preload="metadata"
            className="absolute inset-0 w-full h-full object-cover bg-black"
          />
        ) : (
          <div className="absolute inset-0 bg-canvas flex items-center justify-center text-ink-secondary">
            <Film className="w-10 h-10 opacity-40" />
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-canvas/55 via-canvas/15 to-canvas/90"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-full bg-canvas/75 backdrop-blur-md border border-white/[0.1] text-[11.5px] font-medium text-ink-strong inline-flex items-center gap-1.5">
            {isVid && <Film className="w-3 h-3 text-accent" />}
            {file.version} · {file.name.split('.').pop()?.toUpperCase() ?? (isVid ? 'MP4' : 'IMG')}
          </span>
          <div className="flex items-center gap-1.5">
            {canDelete && (
              <button
                type="button"
                aria-label={`Remover ${file.name}`}
                onClick={() => onDelete(file.id)}
                className="w-9 h-9 rounded-full bg-canvas/75 backdrop-blur-md text-ink-primary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              aria-label={`Visualizar ${file.name}`}
              onClick={() => {
                const targetUrl = mediaUrl ?? cardImage;
                if (targetUrl) {
                  onPreview(isVid ? 'video' : 'image', file, targetUrl, thumbUrl);
                }
              }}
              className="w-9 h-9 rounded-full bg-canvas/75 backdrop-blur-md text-ink-strong hover:text-accent inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {isVid ? <Play className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              aria-label={`Baixar ${file.name}`}
              onClick={() => onDownload(file)}
              className="w-10 h-10 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 inline-flex items-center justify-center transition-opacity cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isVid && (
          <button
            type="button"
            aria-label={`Reproduzir ${file.name}`}
            onClick={() => {
              const targetUrl = mediaUrl ?? cardImage;
              if (targetUrl) {
                onPreview('video', file, targetUrl, thumbUrl);
              }
            }}
            className="relative z-10 self-center w-12 h-12 rounded-full bg-canvas/80 backdrop-blur-md border border-white/[0.18] text-ink-strong hover:text-accent hover:scale-105 inline-flex items-center justify-center transition-all cursor-pointer"
          >
            <Play className="w-5 h-5 ml-0.5" />
          </button>
        )}

        <div className="pointer-events-none relative z-10">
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
          {canDelete && (
            <button
              type="button"
              aria-label={`Remover ${file.name}`}
              onClick={() => onDelete(file.id)}
              className="w-8 h-8 rounded-full hover:bg-status-danger/10 text-ink-secondary hover:text-status-danger inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div>
        <p className="text-[15px] font-medium text-ink-strong truncate">{file.name}</p>
        <p className="text-[12.5px] text-ink-secondary mt-1">
          {file.category} · {formatFileSize(file.sizeBytes)}
        </p>
      </div>

      <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-2">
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

        <div className="flex items-center gap-1.5">
          {isPdf && mediaUrl && (
            <button
              type="button"
              onClick={() => onPreview('pdf', file, mediaUrl)}
              className="h-9 px-3.5 rounded-full border border-white/[0.1] hover:border-accent/45 bg-elevated/60 hover:bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Visualizar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDownload(file)}
            className="h-9 px-4 rounded-full border border-white/[0.1] hover:border-accent/45 bg-elevated/60 hover:bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar</span>
          </button>
        </div>
      </div>
    </Surface>
  );
}

export function FilesPage() {
  const { activeBrand } = useSession();
  const { files, hasMore, loadingMore, loadMore, canUpload, canDelete, uploadFile, deleteFile } =
    useFilesModule();
  const { projects } = useProjectsModule();
  const { exportDocument } = usePortalServices();

  const [category, setCategory] = useState<CategoryFilter>('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [imageZoom, setImageZoom] = useState<'fit' | number>('fit');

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

  const handleDownload = async (file: AssetFile) => {
    const signed = file.storagePath
      ? await getDownloadStorageUrl(file.storagePath, file.name)
      : undefined;
    const fileUrl = signed ?? file.downloadUrl ?? file.previewUrl;
    if (fileUrl) {
      void downloadAssetFromUrl(fileUrl, file.name);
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

  const handleOpenPreview = async (
    kind: PreviewState['kind'],
    file: AssetFile,
    fallbackUrl: string,
    posterUrl?: string,
  ) => {
    const signed = file.storagePath ? await getSignedStorageUrl(file.storagePath) : undefined;
    setImageZoom('fit');
    setPreview({
      kind,
      file,
      url: signed ?? fallbackUrl,
      posterUrl,
    });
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
          {canUpload && (
            <Button
              size="sm"
              onClick={() => setUploadOpen(true)}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Enviar arquivo
            </Button>
          )}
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
          actionLabel={canUpload ? 'Enviar arquivo' : undefined}
          onAction={canUpload ? () => setUploadOpen(true) : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              canDelete={canDelete}
              onDelete={(id) => void deleteFile(id)}
              onDownload={(f) => void handleDownload(f)}
              onPreview={(kind, f, url, poster) => void handleOpenPreview(kind, f, url, poster)}
            />
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={loadMore}
            className="h-9 px-5 rounded-full bg-surface hover:bg-elevated border border-white/[0.08] text-[13px] font-medium text-ink-secondary hover:text-ink-strong transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? 'Carregando...' : 'Carregar mais arquivos'}
          </button>
        </div>
      )}

      <UploadFileModal
        open={uploadOpen}
        brandName={activeBrand.name}
        projects={projects}
        onClose={() => setUploadOpen(false)}
        onSubmit={uploadFile}
      />

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.file.name ?? 'Visualizar arquivo'}
        size="lg"
      >
        {preview?.kind === 'pdf' && (
          <div className="space-y-3">
            <iframe
              src={preview.url}
              title={preview.file.name}
              className="w-full h-[65vh] rounded-2xl bg-white border border-white/[0.1]"
            />
            <div className="flex items-center justify-end gap-2">
              <a
                href={preview.url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-4 rounded-full border border-white/[0.1] bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 hover:border-accent/45 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir em nova aba</span>
              </a>
              <Button
                size="sm"
                onClick={() => void handleDownload(preview.file)}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Baixar PDF
              </Button>
            </div>
          </div>
        )}

        {preview?.kind === 'video' && (
          <div className="space-y-3">
            <video
              src={preview.url}
              poster={preview.posterUrl}
              controls
              autoPlay
              playsInline
              className="w-full max-h-[68vh] rounded-2xl bg-black border border-white/[0.1]"
            />
            <div className="flex items-center justify-end gap-2">
              <Button
                size="sm"
                onClick={() => void handleDownload(preview.file)}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Baixar vídeo original
              </Button>
            </div>
          </div>
        )}

        {preview?.kind === 'image' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={imageZoom === 'fit' ? 'primary' : 'ghost'}
                  onClick={() => setImageZoom('fit')}
                >
                  Ajustar
                </Button>
                <Button
                  size="sm"
                  variant={imageZoom === 1 ? 'primary' : 'ghost'}
                  onClick={() => setImageZoom(1)}
                >
                  100% (Original)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setImageZoom((prev) =>
                      prev === 'fit' ? 1.5 : Math.min(3, Number((prev + 0.5).toFixed(1))),
                    )
                  }
                  leftIcon={<ZoomIn className="w-3.5 h-3.5" />}
                >
                  +
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setImageZoom((prev) =>
                      prev === 'fit' || prev <= 1
                        ? 'fit'
                        : Math.max(1, Number((prev - 0.5).toFixed(1))),
                    )
                  }
                  leftIcon={<ZoomOut className="w-3.5 h-3.5" />}
                >
                  -
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-full border border-white/[0.1] bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 hover:border-accent/45 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir em nova aba</span>
                </a>
                <Button
                  size="sm"
                  onClick={() => void handleDownload(preview.file)}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                >
                  Baixar original
                </Button>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-2xl bg-canvas border border-white/[0.08] flex items-center justify-center p-2">
              <img
                src={preview.url}
                alt={preview.file.name}
                style={
                  imageZoom === 'fit'
                    ? undefined
                    : { width: `${imageZoom * 100}%`, maxWidth: 'none' }
                }
                className={
                  imageZoom === 'fit'
                    ? 'max-h-[66vh] w-auto object-contain select-none'
                    : 'h-auto select-none'
                }
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

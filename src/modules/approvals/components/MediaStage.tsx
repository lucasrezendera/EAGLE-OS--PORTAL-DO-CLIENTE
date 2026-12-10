import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
} from '../../../shared/types/domain';
import { formatDurationSeconds } from '../../../shared/formatters';
import { Button, Modal, TextInput } from '../../../shared/ui';
import {
  downloadAssetFromUrl,
  isImageUrl,
  isPdfUrl,
  isVideoUrl,
  resolveDownloadFileName,
} from '../../../app/supabase/mediaUtils';
import {
  getDownloadStorageUrl,
  useSignedStorageUrl,
} from '../../../app/supabase/storageService';

export interface MediaStageProps {
  deliverable: Deliverable;
  version: DeliverableVersion;
  slideIndex: number;
  onChangeSlide: (index: number) => void;
  annotationsForVersion: DeliverableAnnotation[];
  canComment: boolean;
  pinMode: boolean;
  onPinModeChange: (active: boolean) => void;
  onAddPinAnnotation: (pin: { x: number; y: number; text: string }) => void;
  videoTime: number;
  onVideoTimeChange: (seconds: number) => void;
}

export function MediaStage({
  deliverable,
  version,
  slideIndex,
  onChangeSlide,
  annotationsForVersion,
  canComment,
  pinMode,
  onPinModeChange,
  onAddPinAnnotation,
  videoTime,
  onVideoTimeChange,
}: MediaStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [pendingPin, setPendingPin] = useState<{ x: number; y: number } | null>(null);
  const [pinText, setPinText] = useState('');
  const [actualDuration, setActualDuration] = useState<number>(version.videoDurationSec ?? 45);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState<'fit' | number>('fit');

  useEffect(() => {
    setActualDuration(version.videoDurationSec ?? 45);
  }, [version.versionNumber, version.videoDurationSec]);

  const activeSlide = version.slides[slideIndex];
  const slideUrl = useSignedStorageUrl(activeSlide?.storagePath, activeSlide?.imageUrl);
  const thumbUrl = useSignedStorageUrl(activeSlide?.thumbnailStoragePath);
  const hasRealVideo = Boolean(slideUrl && isVideoUrl(slideUrl, activeSlide?.mimeType));
  const hasPdf = Boolean(slideUrl && isPdfUrl(slideUrl, activeSlide?.mimeType));
  const hasImage = Boolean(
    slideUrl && !hasRealVideo && !hasPdf && isImageUrl(slideUrl, activeSlide?.mimeType),
  );
  const hasOtherDocument = Boolean(slideUrl && !hasRealVideo && !hasPdf && !hasImage);
  const downloadFileName = resolveDownloadFileName(
    activeSlide?.label && activeSlide.label !== 'Peça principal' && !activeSlide.label.startsWith('Versão v')
      ? activeSlide.label
      : deliverable.title,
    activeSlide?.mimeType,
    slideUrl,
  );

  const handleDownloadSlide = async () => {
    if (!slideUrl) return;
    const dlUrl = activeSlide?.storagePath
      ? await getDownloadStorageUrl(activeSlide.storagePath, downloadFileName)
      : undefined;
    void downloadAssetFromUrl(dlUrl ?? slideUrl, downloadFileName);
  };

  // Sync external timestamp jumps (e.g. clicking an annotation) to the real <video> element
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !hasRealVideo) return;
    if (Math.abs(el.currentTime - videoTime) >= 1.5) {
      el.currentTime = videoTime;
    }
  }, [videoTime, hasRealVideo]);

  const slidePins = annotationsForVersion.filter(
    (ann) =>
      ann.targetType === 'image_pin' &&
      (ann.slideIndex ?? 0) === slideIndex &&
      ann.pinX !== undefined &&
      ann.pinY !== undefined,
  );

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode || !canComment || hasRealVideo || hasPdf) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setPendingPin({ x, y });
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPin || !pinText.trim()) return;
    onAddPinAnnotation({ x: pendingPin.x, y: pendingPin.y, text: pinText.trim() });
    setPendingPin(null);
    setPinText('');
    onPinModeChange(false);
  };

  if (deliverable.format === 'document' && !hasPdf && !hasOtherDocument && version.documentOutline) {
    return (
      <div className="rounded-[28px] bg-surface border border-white/[0.07] p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-ink-strong">
            <FileText className="w-5 h-5 text-accent" />
            <span className="text-[15px] font-medium">
              Estrutura editorial · v{version.versionNumber}
            </span>
          </div>
          <span className="text-[12px] text-ink-secondary">{deliverable.channel}</span>
        </div>

        <div className="space-y-4">
          {version.documentOutline.map((sec) => (
            <div key={sec.section} className="p-4 rounded-2xl bg-elevated/70">
              <p className="text-[14px] font-medium text-ink-strong">{sec.section}</p>
              <p className="text-[14px] text-ink-primary mt-1.5 leading-relaxed">{sec.content}</p>
            </div>
          ))}
        </div>

        {version.copyText && (
          <div className="p-4 rounded-2xl bg-canvas border border-white/[0.06]">
            <p className="text-[12px] text-ink-secondary mb-1.5">Abertura / Chamada</p>
            <p className="text-[14px] text-ink-primary leading-relaxed whitespace-pre-line">
              {version.copyText}
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative rounded-[28px] bg-surface border border-white/[0.07] overflow-hidden">
        {/* Full-bleed Studio Artwork Stage */}
        <div
          onClick={handleStageClick}
          className={`media-dark-surface relative bg-canvas flex items-center justify-center min-h-[380px] sm:min-h-[540px] ${
            pinMode && !hasRealVideo && !hasPdf ? 'cursor-crosshair' : ''
          }`}
        >
          {hasRealVideo && slideUrl ? (
            <video
              ref={videoRef}
              src={slideUrl}
              poster={thumbUrl}
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => {
                const dur = Math.floor(e.currentTarget.duration);
                if (Number.isFinite(dur) && dur > 0) {
                  setActualDuration(dur);
                }
              }}
              onTimeUpdate={(e) => {
                const t = Math.floor(e.currentTarget.currentTime);
                if (t !== videoTime) {
                  onVideoTimeChange(t);
                }
              }}
              className="w-full h-[380px] sm:h-[540px] object-contain bg-black"
            />
          ) : hasPdf && slideUrl ? (
            <div className="w-full flex flex-col">
              <div className="px-4 py-2.5 bg-surface border-b border-white/[0.08] flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-ink-strong inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-accent" />
                  <span>{activeSlide?.label || deliverable.title}</span>
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={slideUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-full border border-white/[0.1] bg-elevated text-[12px] text-ink-primary inline-flex items-center gap-1.5 hover:border-accent/45 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir em nova aba</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDownloadSlide()}
                    className="h-8 px-3 rounded-full bg-contrast text-ink-on-accent text-[12px] inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar PDF</span>
                  </button>
                </div>
              </div>
              <iframe
                src={slideUrl}
                title={activeSlide?.label || deliverable.title}
                className="w-full h-[460px] sm:h-[560px] bg-white"
              />
            </div>
          ) : hasOtherDocument && slideUrl ? (
            <div className="p-10 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-accent/14 text-accent inline-flex items-center justify-center">
                <FileText className="w-7 h-7" />
              </div>
              <div>
                <p className="text-[15px] font-medium text-ink-strong">
                  {activeSlide?.label || deliverable.title}
                </p>
                <p className="text-[12.5px] text-ink-secondary mt-1">
                  Documento anexado a esta versão. Baixe o arquivo original para visualizar.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => void handleDownloadSlide()}
                leftIcon={<Download className="w-4 h-4" />}
              >
                Baixar arquivo original
              </Button>
            </div>
          ) : slideUrl ? (
            <>
              <img
                src={slideUrl}
                alt={activeSlide?.label ?? deliverable.title}
                className="w-full h-[380px] sm:h-[540px] object-contain select-none"
              />
              {!pinMode && (
                <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomScale('fit');
                      setImageZoomOpen(true);
                    }}
                    title="Ampliar / Tamanho original"
                    className="h-8 px-3 rounded-full bg-canvas/80 backdrop-blur-md border border-white/[0.12] text-[12px] text-ink-strong hover:border-accent/45 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Ampliar</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDownloadSlide();
                    }}
                    title="Baixar arquivo original"
                    aria-label="Baixar arquivo original"
                    className="w-8 h-8 rounded-full bg-canvas/80 backdrop-blur-md border border-white/[0.12] text-ink-strong hover:border-accent/45 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="p-10 text-center text-[14px] text-ink-secondary">
              Prévia visual não anexada nesta versão.
            </div>
          )}

          {/* Subtle bottom gradient for editorial caption legibility on images */}
          {!hasRealVideo && !hasPdf && !hasOtherDocument && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-canvas/85 via-canvas/25 to-transparent"
            />
          )}

          {/* Video storyboard timecode pill (top-left) when viewing static poster */}
          {deliverable.format === 'video' && !hasRealVideo && (
            <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-canvas/80 backdrop-blur-md border border-white/[0.1] text-accent text-[11.5px]">
              <Clock className="w-3 h-3" />
              <span>Prévia estática · marcação por tempo</span>
            </div>
          )}

          {pinMode && !hasRealVideo && !hasPdf && (
            <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-ink-on-accent text-[12px] font-medium shadow-lg">
              <MapPin className="w-3.5 h-3.5" />
              <span>Clique na imagem para marcar ponto</span>
            </div>
          )}

          {activeSlide?.captionOverlay && !hasRealVideo && !hasPdf && (
            <div className="pointer-events-none absolute bottom-5 left-6 right-6">
              <p className="text-[17px] sm:text-[20px] font-light text-ink-strong drop-shadow-sm max-w-2xl">
                {activeSlide.captionOverlay}
              </p>
            </div>
          )}

          {/* Saved pins */}
          {!hasRealVideo &&
            !hasPdf &&
            slidePins.map((pin, idx) => (
              <div
                key={pin.id}
                style={{ left: `${pin.pinX}%`, top: `${pin.pinY}%` }}
                title={`${pin.authorName}: ${pin.text}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-accent text-ink-on-accent text-[11px] font-bold flex items-center justify-center shadow-lg ring-2 ring-canvas"
              >
                {idx + 1}
              </div>
            ))}

          {/* Pending pin */}
          {pendingPin && (
            <div
              style={{ left: `${pendingPin.x}%`, top: `${pendingPin.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-contrast text-ink-on-accent flex items-center justify-center shadow-lg ring-4 ring-accent/50"
            >
              <MapPin className="w-3.5 h-3.5" />
            </div>
          )}

          {/* Carousel arrows */}
          {version.slides.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Lâmina anterior"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeSlide((slideIndex - 1 + version.slides.length) % version.slides.length);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-canvas/75 backdrop-blur-md border border-white/[0.12] text-ink-strong hover:bg-surface inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Próxima lâmina"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeSlide((slideIndex + 1) % version.slides.length);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-canvas/75 backdrop-blur-md border border-white/[0.12] text-ink-strong hover:bg-surface inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {/* Video Timecode Status Bar (synced with real <video> controls, no fake scrubber) */}
        {deliverable.format === 'video' && hasRealVideo && (
          <div className="px-5 py-3 bg-surface border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12px] text-ink-secondary inline-flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-accent" />
              <span>
                Tempo atual:{' '}
                <strong className="text-ink-strong tabular-nums">
                  {formatDurationSeconds(videoTime)}
                </strong>{' '}
                / {formatDurationSeconds(actualDuration)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void handleDownloadSlide()}
              className="h-8 px-3 rounded-full border border-white/[0.1] bg-elevated text-[12px] text-ink-primary inline-flex items-center gap-1.5 hover:border-accent/45 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar vídeo original</span>
            </button>
          </div>
        )}
      </div>

      {/* Image Original Size / Zoom Lightbox */}
      <Modal
        open={imageZoomOpen && Boolean(hasImage && slideUrl)}
        onClose={() => setImageZoomOpen(false)}
        title={activeSlide?.label || deliverable.title}
        size="lg"
      >
        {slideUrl && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={zoomScale === 'fit' ? 'primary' : 'ghost'}
                  onClick={() => setZoomScale('fit')}
                >
                  Ajustar
                </Button>
                <Button
                  size="sm"
                  variant={zoomScale === 1 ? 'primary' : 'ghost'}
                  onClick={() => setZoomScale(1)}
                >
                  100% (Original)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setZoomScale((prev) =>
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
                    setZoomScale((prev) =>
                      prev === 'fit' || prev <= 1 ? 'fit' : Math.max(1, Number((prev - 0.5).toFixed(1))),
                    )
                  }
                  leftIcon={<ZoomOut className="w-3.5 h-3.5" />}
                >
                  -
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={slideUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-full border border-white/[0.1] bg-elevated text-[12.5px] text-ink-primary inline-flex items-center gap-1.5 hover:border-accent/45 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir em nova aba</span>
                </a>
                <Button
                  size="sm"
                  onClick={() => void handleDownloadSlide()}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                >
                  Baixar original
                </Button>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-2xl bg-canvas border border-white/[0.08] flex items-center justify-center p-2">
              <img
                src={slideUrl}
                alt={activeSlide?.label ?? deliverable.title}
                style={
                  zoomScale === 'fit'
                    ? undefined
                    : { width: `${zoomScale * 100}%`, maxWidth: 'none' }
                }
                className={
                  zoomScale === 'fit'
                    ? 'max-h-[66vh] w-auto object-contain select-none'
                    : 'h-auto select-none'
                }
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Inline Pin Comment Form */}
      {pendingPin && (
        <form
          onSubmit={handleSavePin}
          className="p-4 rounded-2xl bg-surface border border-accent/35 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
        >
          <TextInput
            label={`Comentário no ponto (${pendingPin.x}%, ${pendingPin.y}%)`}
            value={pinText}
            onChange={(e) => setPinText(e.target.value)}
            placeholder="Descreva o ajuste ou observação neste ponto..."
            className="flex-1"
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPendingPin(null);
                setPinText('');
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm">
              Salvar marcação
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

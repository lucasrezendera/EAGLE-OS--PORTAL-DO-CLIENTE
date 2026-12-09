import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  MapPin,
  Pause,
  Play,
} from 'lucide-react';
import type {
  Deliverable,
  DeliverableAnnotation,
  DeliverableVersion,
} from '../../../shared/types/domain';
import { formatDurationSeconds } from '../../../shared/formatters';
import { Button, TextInput } from '../../../shared/ui';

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
  const [pendingPin, setPendingPin] = useState<{ x: number; y: number } | null>(null);
  const [pinText, setPinText] = useState('');
  const [simPlaying, setSimPlaying] = useState(false);

  const duration = version.videoDurationSec ?? 45;

  // Storyboard timecode scrubber for timestamped video annotations
  useEffect(() => {
    if (!simPlaying || deliverable.format !== 'video') return;
    const id = window.setInterval(() => {
      onVideoTimeChange(videoTime + 1 >= duration ? 0 : videoTime + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [simPlaying, deliverable.format, videoTime, duration, onVideoTimeChange]);

  const activeSlide = version.slides[slideIndex];
  const slidePins = annotationsForVersion.filter(
    (ann) =>
      ann.targetType === 'image_pin' &&
      (ann.slideIndex ?? 0) === slideIndex &&
      ann.pinX !== undefined &&
      ann.pinY !== undefined,
  );

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode || !canComment) return;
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

  if (deliverable.format === 'document' && version.documentOutline) {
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
            pinMode ? 'cursor-crosshair' : ''
          }`}
        >
          {activeSlide?.imageUrl ? (
            <img
              src={activeSlide.imageUrl}
              alt={activeSlide.label}
              className="w-full h-[380px] sm:h-[540px] object-cover select-none"
            />
          ) : (
            <div className="p-10 text-center text-[14px] text-ink-secondary">
              Prévia visual não anexada nesta versão.
            </div>
          )}

          {/* Subtle bottom gradient for editorial caption legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-canvas/85 via-canvas/25 to-transparent"
          />

          {/* Video storyboard timecode pill (top-left) */}
          {deliverable.format === 'video' && (
            <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-canvas/80 backdrop-blur-md border border-white/[0.1] text-accent text-[11.5px]">
              <Clock className="w-3 h-3" />
              <span>Marcação por tempo (storyboard)</span>
            </div>
          )}

          {pinMode && (
            <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent text-ink-on-accent text-[12px] font-medium shadow-lg">
              <MapPin className="w-3.5 h-3.5" />
              <span>Clique na imagem para marcar ponto</span>
            </div>
          )}

          {activeSlide?.captionOverlay && (
            <div className="pointer-events-none absolute bottom-5 left-6 right-6">
              <p className="text-[17px] sm:text-[20px] font-light text-ink-strong drop-shadow-sm max-w-2xl">
                {activeSlide.captionOverlay}
              </p>
            </div>
          )}

          {/* Saved pins */}
          {slidePins.map((pin, idx) => (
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

        {/* Video Timecode Bar */}
        {deliverable.format === 'video' && (
          <div className="px-5 py-3.5 bg-surface border-t border-white/[0.06] flex items-center gap-3">
            <button
              type="button"
              aria-label={simPlaying ? 'Pausar cronômetro' : 'Avançar cronômetro de marcação'}
              onClick={() => setSimPlaying((p) => !p)}
              className="w-8 h-8 rounded-full bg-contrast text-ink-on-accent inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              {simPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={duration}
              value={videoTime}
              onChange={(e) => onVideoTimeChange(Number(e.target.value))}
              aria-label="Linha do tempo para marcação de segundo"
              className="flex-1 accent-[var(--accent-primary)]"
            />
            <span className="text-[12px] text-ink-secondary tabular-nums shrink-0">
              {formatDurationSeconds(videoTime)} / {formatDurationSeconds(duration)}
            </span>
          </div>
        )}
      </div>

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

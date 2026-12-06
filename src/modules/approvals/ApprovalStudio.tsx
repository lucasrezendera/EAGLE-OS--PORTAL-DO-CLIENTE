import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Play,
  Pause,
  MessageSquarePlus,
  Clock,
  FileText,
  ExternalLink,
  History,
  Lock,
  Sparkles,
} from 'lucide-react';
import { Deliverable } from '../../types/portal';
import { usePortal } from '../../context/PortalContext';
import { Button, IconButton } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Input';
import { Avatar, MediaFrame, StatusLabel, Surface } from '../../components/ui/DataDisplay';
import { Modal } from '../../components/ui/Overlay';
import {
  formatDateShort,
  formatDateTime,
  formatDurationSeconds,
  getInitials,
} from '../../utils/formatters';
import { hasPermission } from '../../utils/permissions';
import { clearDraft, loadDraft, saveDraft } from '../../utils/collections';

interface ApprovalStudioProps {
  deliverable: Deliverable;
  onBack: () => void;
}

export function ApprovalStudio({ deliverable, onBack }: ApprovalStudioProps) {
  const {
    currentUser,
    approveDeliverable,
    requestDeliverableAdjustment,
    simulateAgencyNewVersion,
    addDeliverableAnnotation,
    navigateTo,
  } = usePortal();

  const [selectedVersionNum, setSelectedVersionNum] = useState<number>(deliverable.currentVersion);
  const [slideIdx, setSlideIdx] = useState(0);
  const [pinMode, setPinMode] = useState(false);
  const [draftPin, setDraftPin] = useState<{ x: number; y: number } | null>(null);
  const [commentText, setCommentText] = useState('');
  const [selectedExcerpt, setSelectedExcerpt] = useState('');

  // Simulated video player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);

  // Adjustment & Approval modals
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustReason, setAdjustReason] = useState(() => loadDraft(`adj_${deliverable.id}`));
  const [adjustError, setAdjustError] = useState<string | undefined>();
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveNote, setApproveNote] = useState('');

  useEffect(() => {
    setSelectedVersionNum(deliverable.currentVersion);
    setSlideIdx(0);
    setDraftPin(null);
    setVideoTime(0);
    setIsPlaying(false);
  }, [deliverable.id, deliverable.currentVersion]);

  const activeVersion =
    deliverable.versions.find((v) => v.versionNumber === selectedVersionNum) ??
    deliverable.versions[deliverable.versions.length - 1];

  const isLatestVersion = selectedVersionNum === deliverable.currentVersion;
  const videoDuration = activeVersion?.videoDurationSec ?? 45;

  useEffect(() => {
    if (!isPlaying || deliverable.format !== 'video') return;
    const timer = window.setInterval(() => {
      setVideoTime((t) => {
        if (t >= videoDuration) {
          setIsPlaying(false);
          return 0;
        }
        return t + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, deliverable.format, videoDuration]);

  const versionAnnotations = deliverable.annotations.filter(
    (a) => a.versionNumber === selectedVersionNum,
  );
  const slidePins = versionAnnotations.filter(
    (a) => a.targetType === 'image_pin' && (a.slideIndex ?? 0) === slideIdx,
  );

  const canApprove = hasPermission(currentUser.role, 'approve_deliverable');
  const canRequestAdjustment = hasPermission(currentUser.role, 'request_adjustment');
  const canComment = hasPermission(currentUser.role, 'comment_deliverable');

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode || !canComment || deliverable.format === 'video') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setDraftPin({ x, y });
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    const targetType =
      draftPin
        ? 'image_pin'
        : deliverable.format === 'video'
          ? 'video_timestamp'
          : selectedExcerpt
            ? 'copy_excerpt'
            : deliverable.format === 'carousel'
              ? 'carousel_slide'
              : 'general';

    const res = addDeliverableAnnotation(deliverable.id, {
      versionNumber: selectedVersionNum,
      text: commentText.trim(),
      targetType,
      slideIndex: deliverable.format === 'carousel' || draftPin ? slideIdx : undefined,
      pinX: draftPin?.x,
      pinY: draftPin?.y,
      videoSeconds: deliverable.format === 'video' ? videoTime : undefined,
      excerpt: selectedExcerpt || undefined,
    });

    if (res.ok) {
      setCommentText('');
      setDraftPin(null);
      setPinMode(false);
      setSelectedExcerpt('');
    }
  };

  const handleSubmitAdjustment = () => {
    const res = requestDeliverableAdjustment(deliverable.id, adjustReason);
    if (!res.ok) {
      setAdjustError(res.error);
      return;
    }
    setAdjustError(undefined);
    clearDraft(`adj_${deliverable.id}`);
    setAdjustReason('');
    setAdjustModalOpen(false);
  };

  const handleConfirmApproval = () => {
    const res = approveDeliverable(deliverable.id, approveNote);
    if (res.ok) {
      setApproveNote('');
      setApproveModalOpen(false);
    }
  };

  const slides = activeVersion?.slides ?? [];
  const currentSlide = slides[slideIdx];

  return (
    <div className="space-y-6">
      {/* Studio Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
        <div className="flex items-start gap-3 min-w-0">
          <IconButton label="Voltar para lista de entregas" onClick={onBack}>
            <ArrowLeft className="w-4 h-4" />
          </IconButton>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#A3AEBA]">
              <button
                type="button"
                onClick={() => navigateTo('projects', deliverable.projectId)}
                className="hover:text-[#9FDCE6] transition-colors"
              >
                {deliverable.projectName}
              </button>
              <span aria-hidden="true">·</span>
              <span>{deliverable.channel}</span>
              <span aria-hidden="true">·</span>
              <span>{deliverable.campaign}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Avaliação até {formatDateShort(deliverable.reviewDeadline)}
              </span>
            </div>
            <h1 className="text-[22px] sm:text-[26px] font-semibold text-[#F2F4F7] mt-1 leading-snug">
              {deliverable.title}
            </h1>
          </div>
        </div>

        {/* Version Switcher & Primary Decisions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[#151922] border border-white/[0.07]">
            {deliverable.versions.map((ver) => (
              <button
                key={ver.versionNumber}
                type="button"
                onClick={() => setSelectedVersionNum(ver.versionNumber)}
                className={`px-3 h-8 rounded-[9px] text-[13px] font-medium tabular-nums transition-colors ${
                  selectedVersionNum === ver.versionNumber
                    ? 'bg-[#F2F4F7] text-[#0F1115]'
                    : 'text-[#A3AEBA] hover:text-[#F2F4F7]'
                }`}
              >
                v{ver.versionNumber}
                {ver.versionNumber === deliverable.currentVersion ? ' (atual)' : ''}
              </button>
            ))}
          </div>

          {isLatestVersion && deliverable.status !== 'published' && deliverable.status !== 'approved' && deliverable.status !== 'scheduled' && (
            <>
              <Button
                variant="secondary"
                disabled={!canRequestAdjustment}
                onClick={() => setAdjustModalOpen(true)}
              >
                Solicitar ajustes
              </Button>
              <Button
                variant="primary"
                disabled={!canApprove}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
                onClick={() => setApproveModalOpen(true)}
              >
                Aprovar v{deliverable.currentVersion}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Permission Hint if Restricted */}
      {!canApprove && (
        <div className="px-4 py-3 rounded-[14px] bg-[#151922] border border-white/[0.08] flex items-center gap-2.5 text-[13px] text-[#A3AEBA]">
          <Lock className="w-4 h-4 text-[#9FDCE6] shrink-0" aria-hidden="true" />
          <span>
            Modo de consulta: seu perfil atual não possui permissão de aprovação ou solicitação de
            ajustes. Você pode revisar o material e conferir o histórico de versões.
          </span>
        </div>
      )}

      {/* Demo helper when adjustment requested -> simulate agency uploading next version */}
      {deliverable.status === 'adjustment_requested' && (
        <div className="p-4 rounded-[18px] bg-amber-500/8 border border-amber-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-[13px] text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Ajuste solicitado em andamento na EAGLE</p>
              <p className="text-amber-200/80 mt-0.5">
                Assim que a criação finalizar, a versão v{deliverable.currentVersion + 1} aparecerá
                vinculada a esta entrega preservando todo o histórico.
              </p>
            </div>
          </div>
          <Button
            variant="ice"
            size="sm"
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            onClick={() =>
              simulateAgencyNewVersion(
                deliverable.id,
                'Ajustes solicitados aplicados pela direção de arte e redação da EAGLE.',
              )
            }
          >
            Simular envio da v{deliverable.currentVersion + 1}
          </Button>
        </div>
      )}

      {/* Studio Main Grid: Creative Canvas + Filmstrip + Context & Comments (Ref 1 & 2 Inspired) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left/Center 8 Cols: Media Stage + Copy/Document */}
        <div className="xl:col-span-8 space-y-5">
          {/* Status & Version Diff Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[16px] bg-[#151922] border border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-3">
              <StatusLabel status={deliverable.status} />
              <span className="text-[12px] text-[#A3AEBA]">
                {deliverable.status === 'approved'
                  ? 'Peça aprovada · Aguardando agendamento no calendário'
                  : deliverable.status === 'scheduled' && deliverable.scheduledDate
                    ? `Agendada para ${formatDateShort(deliverable.scheduledDate)} às ${deliverable.scheduledTime}`
                    : deliverable.status === 'published'
                      ? 'Publicada no canal de destino'
                      : `Enviada por ${activeVersion.createdBy}`}
              </span>
            </div>
            {deliverable.publishedUrl && (
              <a
                href={deliverable.publishedUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[12px] font-medium text-[#9FDCE6] hover:text-[#C9EEF5] inline-flex items-center gap-1"
              >
                <span>Ver link publicado</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {/* Media Canvas + Filmstrip Layout (Ref 1) */}
          {slides.length > 0 ? (
            <div className="flex flex-col md:flex-row gap-4">
              {/* Primary Rounded Media Stage */}
              <div className="flex-1 min-w-0 space-y-3">
                <div
                  onClick={handleStageClick}
                  className={`relative rounded-[24px] overflow-hidden bg-[#151922] border border-white/[0.08] ${
                    pinMode ? 'cursor-crosshair ring-2 ring-[#9FDCE6]/60' : ''
                  }`}
                >
                  <div className="aspect-[16/10] w-full relative bg-[#0F1115]">
                    <MediaFrame
                      src={currentSlide?.imageUrl}
                      alt={currentSlide?.label ?? deliverable.title}
                      fallbackTitle={deliverable.title}
                      className="w-full h-full"
                    />

                    {/* Subtle Editorial Overlay Scrim */}
                    {currentSlide?.captionOverlay && (
                      <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none">
                        <p className="text-[15px] sm:text-[17px] font-medium text-[#F2F4F7]">
                          {currentSlide.captionOverlay}
                        </p>
                      </div>
                    )}

                    {/* Existing Coordinate Pins on Image */}
                    {slidePins.map((pin, idx) => (
                      <div
                        key={pin.id}
                        style={{ left: `${pin.pinX}%`, top: `${pin.pinY}%` }}
                        title={`${pin.authorName}: ${pin.text}`}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#9FDCE6] text-[#0F1115] text-[12px] font-bold flex items-center justify-center shadow-lg border-2 border-[#0F1115]"
                      >
                        {idx + 1}
                      </div>
                    ))}

                    {/* Draft Pin Preview */}
                    {draftPin && (
                      <div
                        style={{ left: `${draftPin.x}%`, top: `${draftPin.y}%` }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#F2F4F7] text-[#0F1115] flex items-center justify-center shadow-xl border-2 border-[#9FDCE6]"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </div>
                    )}

                    {/* Carousel Navigation Arrows */}
                    {slides.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Lâmina anterior"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlideIdx((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
                            setDraftPin(null);
                          }}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full eagle-glass border border-white/[0.15] text-[#F2F4F7] flex items-center justify-center hover:bg-black/60"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Próxima lâmina"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlideIdx((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
                            setDraftPin(null);
                          }}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full eagle-glass border border-white/[0.15] text-[#F2F4F7] flex items-center justify-center hover:bg-black/60"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* Interactive Video Scrubbing Bar */}
                  {deliverable.format === 'video' && (
                    <div className="p-4 bg-[#151922] border-t border-white/[0.06] space-y-2.5">
                      <div className="flex items-center gap-3">
                        <IconButton
                          label={isPlaying ? 'Pausar prévia do vídeo' : 'Reproduzir prévia do vídeo'}
                          variant="solid"
                          size="sm"
                          onClick={() => setIsPlaying((p) => !p)}
                        >
                          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </IconButton>

                        <div className="flex-1 flex flex-col gap-1">
                          <input
                            type="range"
                            min={0}
                            max={videoDuration}
                            value={videoTime}
                            aria-label="Linha do tempo do vídeo"
                            onChange={(e) => setVideoTime(Number(e.target.value))}
                            className="w-full accent-[#9FDCE6] cursor-pointer"
                          />
                          <div className="flex items-center justify-between text-[11px] text-[#A3AEBA] font-mono tabular-nums">
                            <span>{formatDurationSeconds(videoTime)}</span>
                            <span>{formatDurationSeconds(videoDuration)}</span>
                          </div>
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!canComment}
                          onClick={() => {
                            setIsPlaying(false);
                            setCommentText((prev) =>
                              prev || `No segundo ${formatDurationSeconds(videoTime)}: `,
                            );
                          }}
                        >
                          Comentar em {formatDurationSeconds(videoTime)}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Stage Footer Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <span className="text-[13px] text-[#A3AEBA]">
                    {currentSlide?.label}
                    {slides.length > 1 ? ` · ${slideIdx + 1} de ${slides.length}` : ''}
                  </span>
                  {deliverable.format !== 'video' && (
                    <Button
                      variant={pinMode ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={!canComment}
                      leftIcon={<MapPin className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setPinMode((p) => !p);
                        setDraftPin(null);
                      }}
                    >
                      {pinMode ? 'Clique na imagem para marcar' : 'Marcar ponto na imagem'}
                    </Button>
                  )}
                </div>
              </div>

              {/* Right Vertical Filmstrip for Carousels (Ref 1 Signature) */}
              {slides.length > 1 && (
                <div className="flex md:flex-col gap-2.5 md:w-[96px] shrink-0 overflow-x-auto md:overflow-visible pb-1">
                  {slides.map((s, idx) => {
                    const active = idx === slideIdx;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Selecionar ${s.label}`}
                        onClick={() => {
                          setSlideIdx(idx);
                          setDraftPin(null);
                        }}
                        className={`relative w-20 h-20 md:w-24 md:h-20 rounded-[14px] overflow-hidden shrink-0 border-2 transition-all ${
                          active
                            ? 'border-[#9FDCE6] opacity-100'
                            : 'border-white/[0.06] opacity-60 hover:opacity-95'
                        }`}
                      >
                        <MediaFrame
                          src={s.imageUrl}
                          alt={s.label}
                          fallbackTitle={`${idx + 1}`}
                          className="w-full h-full"
                        />
                        <span className="absolute bottom-1 right-1.5 text-[10px] font-semibold bg-black/75 text-[#F2F4F7] px-1.5 py-0.5 rounded-md tabular-nums">
                          {idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Document / Copy Preview Surface */
            <Surface className="p-6 space-y-4">
              <div className="flex items-center gap-2 text-[13px] text-[#9FDCE6]">
                <FileText className="w-4 h-4" />
                <span>Visualização de documento · v{activeVersion.versionNumber}</span>
              </div>
              {activeVersion.documentOutline?.map((sec) => (
                <div key={sec.section} className="pb-4 border-b border-white/[0.06] last:border-0 last:pb-0">
                  <h3 className="text-[15px] font-semibold text-[#F2F4F7]">{sec.section}</h3>
                  <p className="text-[14px] text-[#A3AEBA] mt-1 leading-relaxed">{sec.content}</p>
                </div>
              ))}
            </Surface>
          )}

          {/* Caption / Copy Section with Excerpt Commenting */}
          {activeVersion.copyText && (
            <Surface className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[#F2F4F7]">Legenda e texto da peça</h2>
                {canComment && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedExcerpt(activeVersion.copyText?.split('\n')[0] ?? '')
                    }
                    className="text-[12px] text-[#9FDCE6] hover:text-[#C9EEF5] font-medium"
                  >
                    Comentar trecho da legenda
                  </button>
                )}
              </div>
              <p className="text-[14px] text-[#E6E9ED]/90 whitespace-pre-line leading-relaxed">
                {activeVersion.copyText}
              </p>
            </Surface>
          )}

          {/* Version Notes & Change Comparison */}
          <Surface className="p-5 space-y-3">
            <h2 className="text-[14px] font-semibold text-[#F2F4F7] flex items-center gap-2">
              <History className="w-4 h-4 text-[#9FDCE6]" />
              <span>O que mudou na versão v{activeVersion.versionNumber}</span>
            </h2>
            <p className="text-[14px] text-[#A3AEBA] leading-relaxed">
              {activeVersion.changeSummary}
            </p>
            <p className="text-[12px] text-[#A3AEBA]/80 tabular-nums">
              Publicado por {activeVersion.createdBy} em {formatDateTime(activeVersion.createdAt)} ·
              Objetivo: {deliverable.objective}
            </p>
          </Surface>
        </div>

        {/* Right 4 Cols: Approvers Consensus + Contextual Comments */}
        <div className="xl:col-span-4 space-y-5">
          {/* Multi-Approver Panel */}
          <Surface className="p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#F2F4F7]">Aprovadores definidos</h2>
              <span className="text-[12px] text-[#A3AEBA] tabular-nums">
                {deliverable.approvers.filter((a) => a.status === 'approved').length}/
                {deliverable.approvers.length} aprovados
              </span>
            </div>

            <div className="space-y-3">
              {deliverable.approvers.map((ap) => (
                <div
                  key={ap.userId}
                  className="p-3 rounded-[14px] bg-[#1C2129] border border-white/[0.06] flex items-start justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Avatar initials={getInitials(ap.userName)} size="sm" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#F2F4F7] truncate">
                        {ap.userName}
                      </p>
                      <p className="text-[11px] text-[#A3AEBA]">{ap.roleLabel}</p>
                      {ap.decidedAt && (
                        <p className="text-[11px] text-[#A3AEBA] mt-1 tabular-nums">
                          v{ap.versionNumber} · {formatDateTime(ap.decidedAt)}
                        </p>
                      )}
                      {ap.note && (
                        <p className="text-[12px] text-[#E6E9ED]/85 mt-1">"{ap.note}"</p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-[12px] font-medium shrink-0 ${
                      ap.status === 'approved'
                        ? 'text-emerald-300'
                        : ap.status === 'adjustment_requested'
                          ? 'text-amber-300'
                          : 'text-[#A3AEBA]'
                    }`}
                  >
                    {ap.status === 'approved'
                      ? 'Aprovado'
                      : ap.status === 'adjustment_requested'
                        ? 'Ajuste'
                        : 'Pendente'}
                  </span>
                </div>
              ))}
            </div>
          </Surface>

          {/* Comments & Annotations Stream */}
          <Surface className="p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#F2F4F7]">
                Comentários da v{selectedVersionNum}
              </h2>
              <span className="text-[12px] text-[#A3AEBA] tabular-nums">
                {versionAnnotations.length}
              </span>
            </div>

            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {versionAnnotations.length === 0 ? (
                <p className="text-[13px] text-[#A3AEBA] py-4 text-center">
                  Nenhum comentário registrado nesta versão.
                </p>
              ) : (
                versionAnnotations.map((ann) => (
                  <div
                    key={ann.id}
                    className="p-3.5 rounded-[14px] bg-[#1C2129] border border-white/[0.05] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="font-semibold text-[#F2F4F7]">{ann.authorName}</span>
                      <span className="text-[#A3AEBA] tabular-nums">
                        {formatDateTime(ann.createdAt)}
                      </span>
                    </div>

                    {ann.targetType === 'image_pin' && (
                      <button
                        type="button"
                        onClick={() => setSlideIdx(ann.slideIndex ?? 0)}
                        className="text-[11px] text-[#9FDCE6] inline-flex items-center gap-1 hover:underline"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>
                          Ponto marcado na lâmina {(ann.slideIndex ?? 0) + 1}
                        </span>
                      </button>
                    )}
                    {ann.targetType === 'video_timestamp' && ann.videoSeconds !== undefined && (
                      <button
                        type="button"
                        onClick={() => setVideoTime(ann.videoSeconds!)}
                        className="text-[11px] text-[#9FDCE6] inline-flex items-center gap-1 font-mono hover:underline"
                      >
                        <Clock className="w-3 h-3" />
                        <span>Momento {formatDurationSeconds(ann.videoSeconds)}</span>
                      </button>
                    )}
                    {ann.excerpt && (
                      <p className="text-[12px] text-[#A3AEBA] italic border-l border-[#9FDCE6]/40 pl-2">
                        "{ann.excerpt}"
                      </p>
                    )}

                    <p className="text-[13px] text-[#E6E9ED] leading-relaxed">{ann.text}</p>
                  </div>
                ))
              )}
            </div>

            {/* New Contextual Comment Composer */}
            <form onSubmit={handleAddComment} className="space-y-2.5 pt-2 border-t border-white/[0.06]">
              {(draftPin || selectedExcerpt) && (
                <div className="flex items-center justify-between gap-2 text-[12px] text-[#9FDCE6] bg-[#9FDCE6]/10 px-3 py-1.5 rounded-[10px]">
                  <span className="truncate">
                    {draftPin
                      ? `Ponto marcado na lâmina ${slideIdx + 1} (${draftPin.x}%, ${draftPin.y}%)`
                      : `Trecho: "${selectedExcerpt.slice(0, 38)}..."`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftPin(null);
                      setSelectedExcerpt('');
                    }}
                    className="text-[#E6E9ED] hover:underline shrink-0"
                  >
                    Remover
                  </button>
                </div>
              )}

              <Textarea
                value={commentText}
                disabled={!canComment}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  deliverable.format === 'video'
                    ? `Escreva uma observação para o momento ${formatDurationSeconds(videoTime)}...`
                    : 'Escreva um comentário sobre esta peça ou lâmina...'
                }
                aria-label="Novo comentário na entrega"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={!canComment || !commentText.trim()}
                leftIcon={<MessageSquarePlus className="w-4 h-4" />}
                className="w-full"
              >
                Registrar comentário
              </Button>
            </form>
          </Surface>
        </div>
      </div>

      {/* Request Adjustments Modal */}
      <Modal
        open={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        title={`Solicitar ajustes · v${deliverable.currentVersion}`}
        subtitle="Descreva claramente o que precisa mudar para que a EAGLE gere uma nova versão vinculada."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdjustModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleSubmitAdjustment}>
              Enviar solicitação de ajuste
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Textarea
            label="O que precisa ser ajustado?"
            required
            value={adjustReason}
            onChange={(e) => {
              setAdjustReason(e.target.value);
              saveDraft(`adj_${deliverable.id}`, e.target.value);
              if (adjustError) setAdjustError(undefined);
            }}
            error={adjustError}
            helpText="Seu rascunho é salvo automaticamente. A nova versão preservará o histórico da v1/v2."
            placeholder="Ex.: Refinar o contraste do título na lâmina 2 e destacar o link do estudo na legenda."
          />
        </div>
      </Modal>

      {/* Confirm Approval Modal */}
      <Modal
        open={approveModalOpen}
        onClose={() => setApproveModalOpen(false)}
        title={`Confirmar aprovação · v${deliverable.currentVersion}`}
        subtitle="Seu registro incluirá nome, data, horário e número da versão aprovada."
        footer={
          <>
            <Button variant="ghost" onClick={() => setApproveModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={handleConfirmApproval}
            >
              Confirmar aprovação
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[#A3AEBA] leading-relaxed">
            Ao aprovar, esta peça sairá da sua fila de pendências (quando todos os aprovadores
            concluírem) e ficará arquivada em <strong className="text-[#F2F4F7]">Arquivos</strong>{' '}
            aguardando agendamento ou publicação.
          </p>
          <Textarea
            label="Observação opcional"
            value={approveNote}
            onChange={(e) => setApproveNote(e.target.value)}
            placeholder="Ex.: Aprovado para publicação na janela de quinta-feira."
          />
        </div>
      </Modal>
    </div>
  );
}

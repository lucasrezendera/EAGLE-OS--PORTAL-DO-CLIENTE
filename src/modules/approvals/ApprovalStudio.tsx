import { useEffect, useMemo, useState } from 'react';
import type { Deliverable } from '../../shared/types/domain';
import { hasPermission } from '../clients/permissions';
import {
  useApprovalsModule,
  useConversationsModule,
  useNavigation,
  useSession,
} from '../../app/providers';
import { StudioTopBar } from './components/StudioTopBar';
import { StudioToolRail, type StudioInspectorTab } from './components/StudioToolRail';
import { MediaStage } from './components/MediaStage';
import { FeedbackDock } from './components/FeedbackDock';
import { ContextInspector } from './components/ContextInspector';
import { ApprovalConfirmModal } from './components/ApprovalConfirmModal';
import { NewVersionModal } from './components/NewVersionModal';

export interface ApprovalStudioProps {
  deliverable: Deliverable;
  onBack: () => void;
}

export function ApprovalStudio({ deliverable, onBack }: ApprovalStudioProps) {
  const { currentUser, activeBrand } = useSession();
  const { approveDeliverable, requestAdjustment, addAnnotation, publishNewVersion } =
    useApprovalsModule();
  const { conversations } = useConversationsModule();
  const { navigateTo, openNewConversationWithContext } = useNavigation();

  const [selectedVersion, setSelectedVersion] = useState(deliverable.currentVersion);
  const [slideIndex, setSlideIndex] = useState(0);
  const [videoTime, setVideoTime] = useState(0);
  const [pinMode, setPinMode] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<StudioInspectorTab | null>(null);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [newVersionModalOpen, setNewVersionModalOpen] = useState(false);

  useEffect(() => {
    setSelectedVersion(deliverable.currentVersion);
    setSlideIndex(0);
    setVideoTime(0);
    setPinMode(false);
  }, [deliverable.id, deliverable.currentVersion]);

  const version = useMemo(
    () =>
      deliverable.versions.find((v) => v.versionNumber === selectedVersion) ??
      deliverable.versions[deliverable.versions.length - 1],
    [deliverable.versions, selectedVersion],
  );

  const annotationsForVersion = useMemo(
    () =>
      version
        ? deliverable.annotations.filter((a) => a.versionNumber === version.versionNumber)
        : [],
    [deliverable.annotations, version?.versionNumber],
  );

  const linkedConversations = useMemo(
    () =>
      conversations.filter(
        (c) =>
          !c.archived &&
          (c.relatedDeliverableId === deliverable.id || c.relatedId === deliverable.id),
      ),
    [conversations, deliverable.id],
  );

  // Guarda: as versões da entrega podem ainda não ter chegado (post recém-carregado).
  // Sem isso, `version` fica undefined e a tela quebra ao ler versionNumber.
  if (!version) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-[24px] border border-white/[0.08] bg-canvas/70">
        <span
          className="h-6 w-6 animate-spin rounded-full border-2 border-contrast border-t-transparent"
          aria-hidden="true"
        />
        <p className="text-sm text-ink-secondary">Carregando versões da entrega…</p>
      </div>
    );
  }

  const handleOpenConversation = () => {
    if (linkedConversations[0]) {
      navigateTo('conversations', linkedConversations[0].id);
      return;
    }
    openNewConversationWithContext({
      category: 'deliverable',
      relatedProjectId: deliverable.projectId,
      relatedDeliverableId: deliverable.id,
      suggestedTitle: `Alinhamento — ${deliverable.title}`,
    });
  };

  const canApprove = hasPermission(currentUser.role, 'approve_deliverable');
  const canRequestAdjustment = hasPermission(currentUser.role, 'request_adjustment');
  const canComment = hasPermission(currentUser.role, 'comment_deliverable');
  const canEvaluateCurrentVersion =
    deliverable.status === 'waiting_approval' || deliverable.status === 'approved';
  const currentUserApproved = deliverable.approvers.some(
    (ap) => ap.userId === currentUser.id && ap.status === 'approved',
  );
  const canPin =
    canComment &&
    deliverable.format !== 'video' &&
    deliverable.format !== 'document' &&
    Boolean(version.slides[slideIndex]?.imageUrl);

  const hasThumbStrip = version.slides.length > 1;
  const gridColsClass = inspectorTab
    ? 'lg:grid-cols-[44px_minmax(0,1fr)_340px]'
    : hasThumbStrip
      ? 'lg:grid-cols-[44px_minmax(0,1fr)_96px]'
      : 'lg:grid-cols-[44px_minmax(0,1fr)]';

  return (
    <div className="space-y-5">
      <StudioTopBar
        deliverable={deliverable}
        selectedVersion={version.versionNumber}
        onSelectVersion={(ver) => {
          setSelectedVersion(ver);
          setSlideIndex(0);
        }}
        onBack={onBack}
        canApprove={canApprove}
        canEvaluateCurrentVersion={canEvaluateCurrentVersion}
        currentUserApproved={currentUserApproved}
        onOpenApproveModal={() => setApproveModalOpen(true)}
        onOpenConversation={handleOpenConversation}
        linkedConversationCount={linkedConversations.length}
      />

      <div className={`grid grid-cols-1 ${gridColsClass} gap-5 items-start`}>
        <StudioToolRail
          activeTab={inspectorTab}
          onSelectTab={(tab) => {
            setInspectorTab(tab);
            if (tab !== null) setPinMode(false);
          }}
          pinMode={pinMode}
          onTogglePinMode={() => {
            setPinMode((p) => !p);
            setInspectorTab(null);
          }}
          canPin={canPin}
          commentsCount={annotationsForVersion.length}
        />

        <div className="space-y-4 min-w-0">
          <MediaStage
            deliverable={deliverable}
            version={version}
            slideIndex={slideIndex}
            onChangeSlide={setSlideIndex}
            annotationsForVersion={annotationsForVersion}
            canComment={canComment}
            pinMode={pinMode}
            onPinModeChange={setPinMode}
            videoTime={videoTime}
            onVideoTimeChange={setVideoTime}
            onAddPinAnnotation={({ x, y, text }) => {
              addAnnotation(deliverable.id, {
                versionNumber: version.versionNumber,
                text,
                targetType: 'image_pin',
                slideIndex,
                pinX: x,
                pinY: y,
              });
            }}
          />

          <FeedbackDock
            deliverable={deliverable}
            selectedVersion={version.versionNumber}
            userId={currentUser.id}
            brandId={activeBrand.id}
            slideIndex={slideIndex}
            videoTime={videoTime}
            canComment={canComment}
            canRequestAdjustment={canRequestAdjustment}
            onAddComment={(text) =>
              addAnnotation(deliverable.id, {
                versionNumber: version.versionNumber,
                text,
                targetType:
                  deliverable.format === 'video'
                    ? 'video_timestamp'
                    : deliverable.format === 'carousel'
                      ? 'carousel_slide'
                      : 'general',
                slideIndex: deliverable.format === 'carousel' ? slideIndex : undefined,
                videoSeconds: deliverable.format === 'video' ? videoTime : undefined,
              })
            }
            onRequestAdjustment={(text) =>
              requestAdjustment(deliverable.id, version.versionNumber, text, {
                slideIndex: deliverable.format === 'carousel' ? slideIndex : undefined,
                videoSeconds: deliverable.format === 'video' ? videoTime : undefined,
              })
            }
            onOpenNewVersion={() => setNewVersionModalOpen(true)}
          />
        </div>

        {/* Right Side: Either Vertical Thumbnail Strip (default cinema view) or ContextInspector */}
        {inspectorTab ? (
          <ContextInspector
            activeTab={inspectorTab}
            onChangeTab={setInspectorTab}
            deliverable={deliverable}
            version={version}
            annotationsForVersion={annotationsForVersion}
            onSelectVersion={(ver) => {
              setSelectedVersion(ver);
              setSlideIndex(0);
            }}
            onSelectSlide={setSlideIndex}
            onSeekVideo={setVideoTime}
          />
        ) : (
          hasThumbStrip && (
            <div className="flex lg:flex-col gap-3 overflow-x-auto pb-1">
              {version.slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={slide.label}
                  onClick={() => setSlideIndex(idx)}
                  className={`relative w-20 h-20 lg:w-24 lg:h-24 rounded-[20px] overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                    idx === slideIndex
                      ? 'border-contrast ring-2 ring-contrast/20'
                      : 'border-white/[0.08] opacity-75 hover:opacity-100'
                  }`}
                >
                  {slide.imageUrl && (
                    <img
                      src={slide.imageUrl}
                      alt={slide.label}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-canvas/80 text-ink-strong text-[10px] font-semibold tabular-nums inline-flex items-center justify-center">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          )
        )}
      </div>

      <ApprovalConfirmModal
        open={approveModalOpen}
        onClose={() => setApproveModalOpen(false)}
        deliverable={deliverable}
        onConfirm={(note) => approveDeliverable(deliverable.id, version.versionNumber, note)}
      />

      <NewVersionModal
        open={newVersionModalOpen}
        onClose={() => setNewVersionModalOpen(false)}
        deliverable={deliverable}
        onPublish={(input) => publishNewVersion(deliverable.id, input)}
      />
    </div>
  );
}

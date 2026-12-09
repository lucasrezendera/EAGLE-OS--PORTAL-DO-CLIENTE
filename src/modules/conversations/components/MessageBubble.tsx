import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  CornerUpLeft,
  Download,
  FileText,
  Pause,
  Pencil,
  Pin,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import type { ConversationMessage } from '../../../shared/types/domain';
import { formatDurationSeconds } from '../../../shared/formatters';
import { Avatar } from '../../../shared/ui';

const QUICK_REACTIONS = ['👍', '🔥', '✅', '👀', '🙌'];

export interface MessageBubbleProps {
  message: ConversationMessage;
  groupedWithPrev: boolean;
  currentUserName: string;
  highlightQuery?: string;
  highlighted?: boolean;
  onReply: (message: ConversationMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onTogglePin: (messageId: string) => void;
  onEditMessage: (messageId: string, newText: string) => Promise<{ ok: boolean }> | { ok: boolean };
  onDeleteMessage: (messageId: string) => Promise<{ ok: boolean }> | { ok: boolean };
  onCopyText: (text: string) => void;
  onDownloadAttachment: (message: ConversationMessage) => void;
  onJumpToMessage?: (messageId: string) => void;
}

function renderRichText(text: string, highlightQuery?: string): React.ReactNode {
  const mentionSplit = text.split(/(@[A-ZÀ-Ý][a-zà-ÿ]+(?:\s[A-ZÀ-Ý][a-zà-ÿ]+)?)/g);

  return mentionSplit.map((part, idx) => {
    if (part.startsWith('@') && part.length > 2) {
      return (
        <span
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-accent/18 text-accent font-medium"
        >
          {part}
        </span>
      );
    }

    if (highlightQuery && highlightQuery.trim().length >= 2) {
      const escaped = highlightQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const queryParts = part.split(new RegExp(`(${escaped})`, 'gi'));
      return (
        <React.Fragment key={idx}>
          {queryParts.map((qp, qIdx) =>
            qp.toLowerCase() === highlightQuery.trim().toLowerCase() ? (
              <mark
                key={qIdx}
                className="px-0.5 rounded bg-status-warning/35 text-ink-strong"
              >
                {qp}
              </mark>
            ) : (
              qp
            ),
          )}
        </React.Fragment>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function AudioAttachmentPlayer({
  durationSec,
  fileName,
  audioUrl,
}: {
  durationSec: number;
  fileName: string;
  audioUrl?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [audioEl] = useState<HTMLAudioElement | null>(() =>
    typeof Audio !== 'undefined' && audioUrl ? new Audio(audioUrl) : null,
  );

  useEffect(() => {
    if (audioEl) {
      const handleTime = () => setProgress(Math.floor(audioEl.currentTime));
      const handleEnd = () => {
        setPlaying(false);
        setProgress(0);
      };
      audioEl.addEventListener('timeupdate', handleTime);
      audioEl.addEventListener('ended', handleEnd);
      return () => {
        audioEl.pause();
        audioEl.removeEventListener('timeupdate', handleTime);
        audioEl.removeEventListener('ended', handleEnd);
      };
    }
    if (!playing) return;
    const id = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= durationSec) {
          setPlaying(false);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, durationSec, audioEl]);

  const togglePlay = () => {
    if (audioEl) {
      if (playing) {
        audioEl.pause();
        setPlaying(false);
      } else {
        void audioEl.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      }
      return;
    }
    setPlaying((p) => !p);
  };

  const bars = [35, 65, 90, 50, 80, 100, 60, 45, 85, 70, 55, 95, 40, 75, 60, 50, 80, 45];
  const ratio = durationSec > 0 ? progress / durationSec : 0;

  return (
    <div className="mt-2 flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-canvas/75 border border-white/[0.08] min-w-[230px]">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? `Pausar ${fileName}` : `Ouvir ${fileName}`}
        className="w-8 h-8 rounded-full bg-contrast text-ink-on-accent inline-flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
      >
        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>

      <div className="flex-1 flex items-center gap-[3px] h-6" aria-hidden="true">
        {bars.map((h, i) => {
          const active = i / bars.length <= ratio;
          return (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className={`w-[3px] rounded-full transition-colors ${
                active ? 'bg-accent' : 'bg-ink-secondary/35'
              }`}
            />
          );
        })}
      </div>

      <span className="text-[11px] text-ink-secondary tabular-nums shrink-0">
        {formatDurationSeconds(playing ? progress : durationSec)}
      </span>
    </div>
  );
}

export function MessageBubble({
  message,
  groupedWithPrev,
  currentUserName,
  highlightQuery,
  highlighted = false,
  onReply,
  onToggleReaction,
  onTogglePin,
  onEditMessage,
  onDeleteMessage,
  onCopyText,
  onDownloadAttachment,
  onJumpToMessage,
}: MessageBubbleProps) {
  const isClient = message.authorOrg === 'client';
  const isOwn = isClient && message.authorName === currentUserName;

  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.text);
  const [copied, setCopied] = useState(false);

  const timeStr = message.createdAt.slice(11, 16);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onEditMessage(message.id, editDraft);
    if (res.ok) setEditing(false);
  };

  const handleCopy = () => {
    onCopyText(message.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      id={`chat-msg-${message.id}`}
      className={`group relative flex items-end gap-2.5 transition-colors rounded-2xl ${
        groupedWithPrev ? 'mt-1' : 'mt-4'
      } ${isClient ? 'justify-end' : 'justify-start'} ${
        highlighted ? 'ring-2 ring-accent/55 bg-accent/[0.06] p-1.5 -mx-1.5' : ''
      }`}
    >
      {/* Agency Avatar on Left */}
      {!isClient && (
        <div className="w-8 shrink-0">
          {!groupedWithPrev ? (
            <Avatar name={message.authorName} tone="agency" size="sm" />
          ) : (
            <span className="block w-8" />
          )}
        </div>
      )}

      {/* Bubble Column */}
      <div
        className={`relative max-w-[85%] sm:max-w-[72%] lg:max-w-[66%] flex flex-col ${
          isClient ? 'items-end' : 'items-start'
        }`}
      >
        {/* Author Header (only first in group) */}
        {!groupedWithPrev && (
          <div
            className={`flex items-center gap-2 mb-1 px-1 ${
              isClient ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <span className="text-[12px] font-semibold text-ink-strong">
              {isOwn ? 'Você' : message.authorName.replace(' (EAGLE)', '')}
            </span>
            {!isClient && (
              <span className="px-1.5 py-0.5 rounded-md bg-accent/14 text-accent text-[9.5px] font-semibold uppercase tracking-wider">
                EAGLE
              </span>
            )}
            <span className="text-[11px] text-ink-secondary tabular-nums">{timeStr}</span>
            {message.pinned && (
              <span className="inline-flex items-center gap-0.5 text-[10.5px] text-accent font-medium">
                <Pin className="w-2.5 h-2.5 rotate-45" />
                <span>Fixada</span>
              </span>
            )}
          </div>
        )}

        {/* Main Message Bubble */}
        <div
          className={`relative px-4 py-3 text-[14px] leading-relaxed transition-colors ${
            isClient
              ? 'bg-accent/14 border border-accent/25 text-ink-strong rounded-[22px] rounded-tr-[6px]'
              : 'bg-surface border border-white/[0.07] text-ink-primary rounded-[22px] rounded-tl-[6px] shadow-[var(--shadow-card)]'
          }`}
        >
          {/* Floating Hover Toolbar */}
          {!editing && (
            <div
              className={`opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150 absolute -top-9 z-20 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-surface border border-white/[0.1] shadow-[var(--shadow-floating)] ${
                isClient ? 'right-0' : 'left-0'
              }`}
            >
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onToggleReaction(message.id, emoji)}
                  aria-label={`Reagir com ${emoji}`}
                  className="w-6 h-6 rounded-full hover:bg-elevated inline-flex items-center justify-center text-[13px] transition-transform hover:scale-110 cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
              <span className="w-px h-3.5 bg-white/[0.1] mx-0.5" aria-hidden="true" />
              <button
                type="button"
                onClick={() => onReply(message)}
                aria-label="Responder mensagem"
                title="Responder"
                className="w-6 h-6 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center cursor-pointer"
              >
                <CornerUpLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onTogglePin(message.id)}
                aria-label={message.pinned ? 'Desafixar mensagem' : 'Fixar mensagem'}
                title={message.pinned ? 'Desafixar' : 'Fixar decisão'}
                className={`w-6 h-6 rounded-full hover:bg-elevated inline-flex items-center justify-center cursor-pointer ${
                  message.pinned ? 'text-accent' : 'text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
              {isOwn && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditDraft(message.text);
                      setEditing(true);
                    }}
                    aria-label="Editar mensagem"
                    title="Editar"
                    className="w-6 h-6 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMessage(message.id)}
                    aria-label="Excluir mensagem"
                    title="Excluir mensagem"
                    className="w-6 h-6 rounded-full hover:bg-elevated text-ink-secondary hover:text-status-danger inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copiar texto"
                title="Copiar"
                className="w-6 h-6 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-status-success" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}

          {/* Quoted Reply Preview */}
          {message.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(message.replyTo!.id)}
              className="w-full text-left mb-2.5 px-3 py-1.5 rounded-xl bg-canvas/65 border-l-2 border-accent hover:bg-canvas/90 transition-colors cursor-pointer"
            >
              <p className="text-[11px] font-semibold text-accent truncate">
                {message.replyTo.authorName.replace(' (EAGLE)', '')}
              </p>
              <p className="text-[12px] text-ink-secondary line-clamp-1">
                {message.replyTo.excerpt}
              </p>
            </button>
          )}

          {/* Message Body OR Inline Edit Form */}
          {editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-2 min-w-[260px]">
              <textarea
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                rows={2}
                autoFocus
                className="w-full rounded-xl bg-canvas border border-accent/45 px-3 py-2 text-[13.5px] text-ink-strong focus:outline-none resize-none"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="h-7 px-2.5 rounded-full text-[11.5px] text-ink-secondary hover:text-ink-strong inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  className="h-7 px-3 rounded-full bg-contrast text-ink-on-accent text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>Salvar</span>
                </button>
              </div>
            </form>
          ) : (
            <p className="whitespace-pre-line break-words">
              {renderRichText(message.text, highlightQuery)}
            </p>
          )}

          {/* Inline Image Attachment Preview */}
          {message.attachmentPreviewUrl &&
            message.attachmentName &&
            message.attachmentType !== 'audio' && (
              <div className="mt-2.5 rounded-2xl overflow-hidden border border-white/[0.1] bg-canvas max-w-[320px]">
                <img
                  src={message.attachmentPreviewUrl}
                  alt={message.attachmentName}
                  className="w-full max-h-[220px] object-cover"
                />
                <div className="px-3 py-2 flex items-center justify-between gap-2 bg-surface/90 text-[12px]">
                  <div className="min-w-0">
                    <p className="font-medium text-ink-strong truncate">{message.attachmentName}</p>
                    {message.attachmentSize && (
                      <p className="text-[11px] text-ink-secondary">{message.attachmentSize}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDownloadAttachment(message)}
                    aria-label={`Baixar ${message.attachmentName}`}
                    className="w-8 h-8 rounded-full bg-elevated hover:bg-contrast hover:text-ink-on-accent text-ink-primary inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

          {/* Audio Voice Note Attachment */}
          {message.attachmentType === 'audio' && message.attachmentName && (
            <AudioAttachmentPlayer
              durationSec={message.audioDurationSec ?? 12}
              fileName={message.attachmentName}
              audioUrl={message.attachmentPreviewUrl}
            />
          )}

          {/* File / PDF Attachment Card */}
          {message.attachmentName &&
            !message.attachmentPreviewUrl &&
            message.attachmentType !== 'audio' && (
              <div className="mt-2.5 flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl bg-canvas/75 border border-white/[0.08] min-w-[230px]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-accent/14 text-accent inline-flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-ink-strong truncate">
                      {message.attachmentName}
                    </p>
                    <p className="text-[11px] text-ink-secondary">
                      {message.attachmentType === 'pdf' ? 'Documento PDF' : 'Arquivo anexado'}
                      {message.attachmentSize ? ` · ${message.attachmentSize}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDownloadAttachment(message)}
                  aria-label={`Baixar ${message.attachmentName}`}
                  className="w-8 h-8 rounded-full bg-elevated hover:bg-contrast hover:text-ink-on-accent text-ink-primary inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

          {/* Subtle Inline Footer (Edited / Delivery Receipt / Grouped Time) */}
          <div
            className={`mt-1.5 flex items-center gap-1.5 text-[10.5px] text-ink-secondary ${
              isClient ? 'justify-end' : 'justify-start'
            }`}
          >
            {message.edited && <span>(editada)</span>}
            {groupedWithPrev && <span className="tabular-nums">{timeStr}</span>}
            {isClient && (
              <CheckCheck
                className="w-3.5 h-3.5 text-accent"
                aria-label="Entregue e lida"
              />
            )}
          </div>
        </div>

        {/* Emoji Reactions Strip */}
        {message.reactions && message.reactions.length > 0 && (
          <div
            className={`flex flex-wrap items-center gap-1.5 mt-1.5 ${
              isClient ? 'justify-end' : 'justify-start'
            }`}
          >
            {message.reactions.map((reaction) => {
              const reactedByMe = reaction.users.includes(currentUserName);
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  title={reaction.users.join(', ')}
                  onClick={() => onToggleReaction(message.id, reaction.emoji)}
                  className={`inline-flex items-center gap-1 h-6 px-2 rounded-full text-[12px] border transition-colors cursor-pointer ${
                    reactedByMe
                      ? 'bg-accent/16 border-accent/45 text-ink-strong font-medium'
                      : 'bg-surface border-white/[0.08] text-ink-secondary hover:border-white/[0.16]'
                  }`}
                >
                  <span>{reaction.emoji}</span>
                  <span className="text-[11px] tabular-nums">{reaction.users.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

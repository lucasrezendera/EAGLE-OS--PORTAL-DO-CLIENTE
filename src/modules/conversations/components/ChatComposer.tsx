import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  CornerUpLeft,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Send,
  Smile,
  Square,
  X,
  Zap,
} from 'lucide-react';
import type { MessageReplyRef } from '../../../shared/types/domain';
import { formatDurationSeconds, formatFileSize } from '../../../shared/formatters';
import { Avatar } from '../../../shared/ui';
import {
  ALL_ALLOWED_MEDIA_ACCEPT,
  validateStorageFile,
} from '../../../app/supabase/mediaUtils';
import { uploadBrandFile } from '../../../app/supabase/storageService';
import { useSession } from '../../../app/providers';
import type { SendMessageAttachment } from '../rules';

export interface MentionCandidate {
  name: string;
  role: string;
  org: 'agency' | 'client';
}

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (payload: {
    text: string;
    attachment?: SendMessageAttachment;
    replyTo?: MessageReplyRef;
  }) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
  replyTo: MessageReplyRef | null;
  onClearReply: () => void;
  mentionCandidates: MentionCandidate[];
  placeholder?: string;
  bottomClearanceClass?: string;
}

const SLASH_TEMPLATES = [
  {
    command: '/aprovar',
    label: 'Aprovar e liberar agenda',
    text: 'Aprovado por aqui! Podem seguir com o agendamento conforme o calendário.',
  },
  {
    command: '/ajuste',
    label: 'Solicitar ajuste pontual',
    text: 'Precisamos de um ajuste pontual antes de finalizar: ',
  },
  {
    command: '/prazo',
    label: 'Confirmar prazo de entrega',
    text: 'Conseguimos confirmar a previsão atualizada de entrega para este item?',
  },
  {
    command: '/reuniao',
    label: 'Propor call rápida (15 min)',
    text: 'Vamos alinhar este ponto em uma call rápida de 15 minutos? Qual horário funciona melhor?',
  },
];

const QUICK_EMOJIS = ['👍', '👏', '🔥', '✅', '🙌', '💡', '👀', '🎯', '🚀', '✨', '📎', '📅'];

export function ChatComposer({
  value,
  onChange,
  onSend,
  replyTo,
  onClearReply,
  mentionCandidates,
  placeholder = 'Escreva uma mensagem... Use @ para mencionar ou / para modelos',
  bottomClearanceClass = '',
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const { activeBrand, currentUser } = useSession();
  const [pendingAttachment, setPendingAttachment] = useState<SendMessageAttachment | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [popover, setPopover] = useState<'none' | 'mentions' | 'templates' | 'emoji'>('none');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Auto-grow multiline textarea smoothly up to 140px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  // Voice recording timer
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Focus composer when quoting a message
  useEffect(() => {
    if (replyTo) {
      textareaRef.current?.focus();
    }
  }, [replyTo]);

  const handleTextChange = (nextVal: string) => {
    onChange(nextVal);
    if (nextVal.endsWith('@')) {
      setPopover('mentions');
    } else if (nextVal === '/' || nextVal.endsWith(' /')) {
      setPopover('templates');
    } else if (popover === 'mentions' && !nextVal.includes('@')) {
      setPopover('none');
    } else if (popover === 'templates' && !nextVal.includes('/')) {
      setPopover('none');
    }
  };

  const insertMention = (name: string) => {
    const cleanBase = value.endsWith('@') ? value.slice(0, -1) : value;
    const needsSpace = cleanBase.length > 0 && !cleanBase.endsWith(' ');
    onChange(`${cleanBase}${needsSpace ? ' ' : ''}@${name} `);
    setPopover('none');
    textareaRef.current?.focus();
  };

  const applyTemplate = (templateText: string) => {
    const cleaned = value.endsWith('/') ? value.slice(0, -1).trimEnd() : value;
    onChange(cleaned ? `${cleaned} ${templateText}` : templateText);
    setPopover('none');
    textareaRef.current?.focus();
  };

  const insertEmoji = (emoji: string) => {
    onChange(`${value}${emoji}`);
    setPopover('none');
    textareaRef.current?.focus();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validation = validateStorageFile(file);
    if (!validation.valid) {
      setAttachmentError(validation.message);
      return;
    }
    setAttachmentError(null);
    const isImage = validation.kind === 'image';
    const isPdf = validation.kind === 'pdf';
    const previewUrl = isImage ? URL.createObjectURL(file) : undefined;
    setPendingFile(file);
    setPendingAttachment({
      name: file.name,
      type: isImage ? 'image' : isPdf ? 'pdf' : 'file',
      size: formatFileSize(file.size),
      previewUrl,
    });
    textareaRef.current?.focus();
  };

  const submitCurrent = async () => {
    if (sending) return;
    if (!value.trim() && !pendingAttachment) return;
    setSending(true);
    setAttachmentError(null);
    try {
      let finalAttachment = pendingAttachment ?? undefined;
      if (pendingFile && pendingAttachment) {
        const uploaded = await uploadBrandFile({
          brandId: activeBrand.id,
          file: pendingFile,
          scope: 'attachments',
          uploadedBy: currentUser.id,
        });
        if (pendingAttachment.previewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(pendingAttachment.previewUrl);
        }
        finalAttachment = {
          ...pendingAttachment,
          previewUrl: uploaded.downloadUrl,
        };
      }
      const res = await onSend({
        text: value,
        attachment: finalAttachment,
        replyTo: replyTo ?? undefined,
      });
      if (res.ok) {
        setPendingAttachment(null);
        setPendingFile(null);
        setPopover('none');
        onClearReply();
      }
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Erro ao enviar anexo.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitCurrent();
    } else if (e.key === 'Escape') {
      setPopover('none');
    }
  };

  const startVoiceRecording = async () => {
    setMicError(null);
    setPopover('none');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Microfone indisponível neste navegador.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setRecording(true);
    } catch {
      setMicError('Permissão de microfone negada ou dispositivo não encontrado.');
    }
  };

  const cancelVoiceRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
      rec.stream.getTracks().forEach((t) => t.stop());
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setRecording(false);
    setRecordSeconds(0);
  };

  const handleFinishVoiceNote = async () => {
    const duration = Math.max(1, recordSeconds);
    const rec = mediaRecorderRef.current;
    setRecording(false);
    setRecordSeconds(0);

    let audioDataUrl: string | undefined;
    let byteSize = Math.round(duration * 14 * 1024);

    if (rec && rec.state !== 'inactive') {
      const blob = await new Promise<Blob>((resolve) => {
        rec.onstop = () => {
          rec.stream.getTracks().forEach((t) => t.stop());
          resolve(new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' }));
        };
        rec.stop();
      });
      mediaRecorderRef.current = null;
      audioChunksRef.current = [];
      byteSize = blob.size || byteSize;
      if (blob.size > 0 && blob.size <= 350_000) {
        audioDataUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () =>
            resolve(typeof reader.result === 'string' ? reader.result : undefined);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(blob);
        });
      }
    }

    setSending(true);
    try {
      await onSend({
        text: `Áudio de alinhamento (${formatDurationSeconds(duration)})`,
        attachment: {
          name: `Nota_de_voz_${duration}s.webm`,
          type: 'audio',
          size: formatFileSize(byteSize),
          previewUrl: audioDataUrl,
          audioDurationSec: duration,
        },
        replyTo: replyTo ?? undefined,
      });
      onClearReply();
    } finally {
      setSending(false);
    }
  };

  const canSend = !sending && Boolean(value.trim() || pendingAttachment);

  return (
    <div
      className={`relative z-30 border-t border-white/[0.06] bg-surface/65 backdrop-blur-xl px-4 sm:px-6 pt-3 pb-3.5 shrink-0 ${bottomClearanceClass}`}
    >
      {/* Floating Popovers: Mentions / Slash Templates / Emoji */}
      {popover !== 'none' && (
        <div className="absolute bottom-full left-4 sm:left-6 mb-2 z-40 w-[min(340px,calc(100%-32px))] rounded-[20px] bg-surface border border-white/[0.1] shadow-[var(--shadow-floating)] p-2">
          {popover === 'mentions' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between px-2.5 py-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Mencionar participante
                </span>
                <button
                  type="button"
                  onClick={() => setPopover('none')}
                  className="text-ink-secondary hover:text-ink-strong cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {mentionCandidates.map((person) => (
                <button
                  key={person.name}
                  type="button"
                  onClick={() => insertMention(person.name)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-elevated text-left transition-colors cursor-pointer"
                >
                  <Avatar name={person.name} tone={person.org} size="xs" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink-strong truncate">
                      {person.name}
                    </p>
                    <p className="text-[11px] text-ink-secondary truncate">{person.role}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {popover === 'templates' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between px-2.5 py-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Respostas rápidas
                </span>
                <button
                  type="button"
                  onClick={() => setPopover('none')}
                  className="text-ink-secondary hover:text-ink-strong cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {SLASH_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.command}
                  type="button"
                  onClick={() => applyTemplate(tpl.text)}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-elevated transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-accent font-semibold">
                      {tpl.command}
                    </span>
                    <span className="text-[12.5px] font-medium text-ink-strong">{tpl.label}</span>
                  </div>
                  <p className="text-[11.5px] text-ink-secondary truncate mt-0.5">{tpl.text}</p>
                </button>
              ))}
            </div>
          )}

          {popover === 'emoji' && (
            <div>
              <div className="flex items-center justify-between px-2 py-1 mb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Emojis rápidos
                </span>
                <button
                  type="button"
                  onClick={() => setPopover('none')}
                  className="text-ink-secondary hover:text-ink-strong cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => insertEmoji(em)}
                    className="h-9 rounded-xl hover:bg-elevated text-[18px] inline-flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quoted Reply Banner */}
      {replyTo && (
        <div className="mb-2.5 flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-canvas border-l-2 border-accent border border-white/[0.06]">
          <div className="flex items-center gap-2.5 min-w-0">
            <CornerUpLeft className="w-3.5 h-3.5 text-accent shrink-0" />
            <div className="min-w-0">
              <p className="text-[11.5px] font-semibold text-accent truncate">
                Respondendo a {replyTo.authorName.replace(' (EAGLE)', '')}
              </p>
              <p className="text-[12px] text-ink-secondary truncate">{replyTo.excerpt}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearReply}
            aria-label="Cancelar resposta"
            className="w-6 h-6 rounded-full hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Attachment Preview Chip */}
      {pendingAttachment && (
        <div className="mb-2.5 inline-flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-canvas border border-accent/35">
          {pendingAttachment.previewUrl ? (
            <img
              src={pendingAttachment.previewUrl}
              alt={pendingAttachment.name}
              className="w-9 h-9 rounded-lg object-cover shrink-0"
            />
          ) : (
            <span className="w-8 h-8 rounded-lg bg-accent/14 text-accent inline-flex items-center justify-center shrink-0">
              {pendingAttachment.type === 'image' ? (
                <ImageIcon className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </span>
          )}
          <div className="min-w-0 max-w-[220px]">
            <p className="text-[12.5px] font-medium text-ink-strong truncate">
              {pendingAttachment.name}
            </p>
            {pendingAttachment.size && (
              <p className="text-[11px] text-ink-secondary">{pendingAttachment.size}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (pendingAttachment.previewUrl?.startsWith('blob:')) {
                URL.revokeObjectURL(pendingAttachment.previewUrl);
              }
              setPendingAttachment(null);
              setPendingFile(null);
            }}
            aria-label="Remover anexo"
            className="w-6 h-6 rounded-full hover:bg-elevated inline-flex items-center justify-center text-ink-secondary hover:text-ink-strong cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Hidden Real File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ALL_ALLOWED_MEDIA_ACCEPT}
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Attachment error notice */}
      {attachmentError && (
        <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-status-danger/10 text-status-danger text-[12px]">
          <span>{attachmentError}</span>
          <button
            type="button"
            onClick={() => setAttachmentError(null)}
            aria-label="Fechar aviso"
            className="hover:opacity-75 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mic error notice */}
      {micError && (
        <div className="mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-status-danger/10 text-status-danger text-[12px]">
          <span>{micError}</span>
          <button
            type="button"
            onClick={() => setMicError(null)}
            aria-label="Fechar aviso"
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Voice Recorder Bar OR Main Composer Box */}
      {recording ? (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-[22px] bg-canvas border border-status-danger/40">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-status-danger animate-pulse shrink-0" />
            <span className="text-[13px] font-medium text-ink-strong">Gravando nota de voz</span>
            <span className="text-[12.5px] font-mono text-accent tabular-nums">
              {formatDurationSeconds(recordSeconds)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cancelVoiceRecording}
              className="h-9 px-3 rounded-full text-[12.5px] text-ink-secondary hover:text-ink-strong hover:bg-elevated transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleFinishVoiceNote()}
              className="h-9 px-4 rounded-full bg-contrast text-ink-on-accent hover:opacity-90 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-opacity cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Enviar áudio</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-[22px] bg-canvas border border-white/[0.08] focus-within:border-accent/50 transition-colors px-3.5 py-2.5 space-y-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => handleTextChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label="Responder mensagem"
            className="w-full bg-transparent text-[14px] text-ink-strong placeholder:text-ink-secondary/65 focus:outline-none resize-none leading-relaxed max-h-[140px]"
          />

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.05]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Anexar arquivo"
                title="Anexar arquivo"
                className="w-8 h-8 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setPopover((p) => (p === 'mentions' ? 'none' : 'mentions'))}
                aria-label="Mencionar pessoa"
                title="Mencionar (@)"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  popover === 'mentions'
                    ? 'bg-accent/15 text-accent'
                    : 'hover:bg-elevated text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <AtSign className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setPopover((p) => (p === 'templates' ? 'none' : 'templates'))}
                aria-label="Respostas rápidas"
                title="Respostas rápidas (/)"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  popover === 'templates'
                    ? 'bg-accent/15 text-accent'
                    : 'hover:bg-elevated text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <Zap className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setPopover((p) => (p === 'emoji' ? 'none' : 'emoji'))}
                aria-label="Inserir emoji"
                title="Emoji"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                  popover === 'emoji'
                    ? 'bg-accent/15 text-accent'
                    : 'hover:bg-elevated text-ink-secondary hover:text-ink-strong'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void startVoiceRecording()}
                aria-label="Gravar nota de voz"
                title="Nota de voz"
                className="w-8 h-8 rounded-full hover:bg-elevated text-ink-secondary hover:text-ink-strong inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline text-[11px] text-ink-secondary/75">
                Enter envia · Shift+Enter quebra linha
              </span>
              <button
                type="button"
                disabled={!canSend}
                onClick={submitCurrent}
                aria-label="Enviar mensagem"
                className={`h-9 px-4 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-all ${
                  canSend
                    ? 'bg-contrast text-ink-on-accent hover:opacity-90 cursor-pointer'
                    : 'bg-elevated text-ink-secondary/50 cursor-not-allowed'
                }`}
              >
                <span>Enviar</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import type { AssetFile } from '../../shared/types/domain';

const MAX_DATA_URL_LENGTH = 260_000;
const MAX_DIMENSION = 900;

export type MediaKind = 'image' | 'video' | 'pdf' | 'document';

export const STORAGE_MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
export const STORAGE_MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB
export const STORAGE_MAX_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB
export const THUMBNAIL_MAX_DIMENSION = 480;
export const THUMBNAIL_JPEG_QUALITY = 0.72;

export function formatMediaLimitsHint(
  allowedKinds: MediaKind[] = ['image', 'video', 'pdf', 'document'],
): string {
  const parts: string[] = [];
  if (allowedKinds.includes('image')) parts.push('Imagens (JPG, PNG, WebP, GIF, SVG) até 25 MB');
  if (allowedKinds.includes('video')) parts.push('Vídeos (MP4, MOV, WebM) até 150 MB');
  if (allowedKinds.includes('pdf') || allowedKinds.includes('document')) {
    parts.push('PDF e documentos (DOCX, XLSX, PPTX, TXT, CSV) até 25 MB');
  }
  return parts.join(' · ');
}

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

const VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

const DOCUMENT_MIME_TYPES = new Set([
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/xml',
  'text/xml',
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  xml: 'application/xml',
};

export const ALL_ALLOWED_MEDIA_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,image/svg+xml,video/mp4,video/quicktime,video/webm,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.xml';

export function inferAssetFileType(fileName: string): AssetFile['fileType'] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.png')) return 'PNG';
  if (lower.endsWith('.svg')) return 'SVG';
  if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm')) return 'MP4';
  if (
    lower.endsWith('.doc') ||
    lower.endsWith('.docx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.xlsx') ||
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.csv')
  ) {
    return 'DOCX';
  }
  return 'JPG';
}

export function resolveFileContentType(file: Pick<File, 'name' | 'type'>): string {
  const rawType = file.type.trim().toLowerCase();
  if (rawType) return rawType;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_TO_MIME[ext] ?? '';
}

export function classifyMediaKind(contentType: string, fileName = ''): MediaKind | null {
  const normalized = contentType.trim().toLowerCase();
  if (IMAGE_MIME_TYPES.has(normalized)) return 'image';
  if (VIDEO_MIME_TYPES.has(normalized)) return 'video';
  if (normalized === 'application/pdf') return 'pdf';
  if (DOCUMENT_MIME_TYPES.has(normalized)) return 'document';

  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const inferred = EXTENSION_TO_MIME[ext];
  if (inferred) {
    if (IMAGE_MIME_TYPES.has(inferred)) return 'image';
    if (VIDEO_MIME_TYPES.has(inferred)) return 'video';
    if (inferred === 'application/pdf') return 'pdf';
    if (DOCUMENT_MIME_TYPES.has(inferred)) return 'document';
  }
  return null;
}

export function validateStorageFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  allowedKinds: MediaKind[] = ['image', 'video', 'pdf', 'document'],
):
  | { valid: true; kind: MediaKind; contentType: string }
  | { valid: false; message: string } {
  if (file.size <= 0) {
    return { valid: false, message: 'O arquivo selecionado está vazio.' };
  }

  const contentType = resolveFileContentType(file);
  const kind = classifyMediaKind(contentType, file.name);

  if (!kind || !allowedKinds.includes(kind)) {
    return {
      valid: false,
      message:
        'Tipo de arquivo não permitido. Envie imagens (JPG, PNG, WebP, GIF, SVG), vídeos (MP4, MOV, WebM), PDF ou documentos (DOCX, XLSX, PPTX, TXT, CSV).',
    };
  }

  const maxBytes =
    kind === 'video'
      ? STORAGE_MAX_VIDEO_BYTES
      : kind === 'image'
        ? STORAGE_MAX_IMAGE_BYTES
        : STORAGE_MAX_DOCUMENT_BYTES;

  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      message: `O arquivo excede o limite de ${maxMb} MB para este formato.`,
    };
  }

  return { valid: true, kind, contentType };
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') && file.type !== 'image/svg+xml';
}

export function isVideoUrl(url?: string, mimeType?: string, fileType?: AssetFile['fileType']): boolean {
  if (mimeType?.toLowerCase().startsWith('video/')) return true;
  if (fileType === 'MP4') return true;
  if (!url) return false;
  if (url.startsWith('data:video/')) return true;
  const clean = url.split('?')[0].toLowerCase();
  return clean.endsWith('.mp4') || clean.endsWith('.mov') || clean.endsWith('.webm');
}

export function isPdfUrl(url?: string, mimeType?: string, fileType?: AssetFile['fileType']): boolean {
  if (mimeType?.toLowerCase() === 'application/pdf') return true;
  if (fileType === 'PDF') return true;
  if (!url) return false;
  if (url.startsWith('data:application/pdf')) return true;
  const clean = url.split('?')[0].toLowerCase();
  return clean.endsWith('.pdf');
}

export function isImageUrl(url?: string, mimeType?: string, fileType?: AssetFile['fileType']): boolean {
  if (mimeType?.toLowerCase().startsWith('image/')) return true;
  if (fileType === 'JPG' || fileType === 'PNG' || fileType === 'SVG') return true;
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  if (isVideoUrl(url, mimeType, fileType) || isPdfUrl(url, mimeType, fileType)) return false;
  const clean = url.split('?')[0].toLowerCase();
  return (
    clean.endsWith('.jpg') ||
    clean.endsWith('.jpeg') ||
    clean.endsWith('.png') ||
    clean.endsWith('.webp') ||
    clean.endsWith('.gif') ||
    clean.endsWith('.svg')
  );
}

export function isLegacyDataUrl(url?: string): boolean {
  return Boolean(url && url.trim().toLowerCase().startsWith('data:'));
}

export function computeThumbnailDimensions(
  width: number,
  height: number,
  maxDimension = THUMBNAIL_MAX_DIMENSION,
): { width: number; height: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const scale = Math.min(1, maxDimension / Math.max(safeW, safeH));
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export function buildThumbnailFileName(originalFileName: string): string {
  const base = (originalFileName.trim().split(/[/\\]/).pop() ?? 'midia')
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${(base || 'midia').slice(0, 100)}_thumb.jpg`;
}

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/xml': 'xml',
  'text/xml': 'xml',
};

export function resolveDownloadFileName(
  baseName: string,
  mimeType?: string,
  url?: string,
): string {
  const cleanName = baseName.trim() || 'arquivo';
  if (/\.[a-zA-Z0-9]{2,5}$/.test(cleanName)) {
    return cleanName;
  }
  const normalizedMime = mimeType?.trim().toLowerCase() ?? '';
  const extFromMime = MIME_TO_EXTENSION[normalizedMime];
  if (extFromMime) {
    return `${cleanName}.${extFromMime}`;
  }
  if (url && !url.startsWith('data:') && !url.startsWith('blob:')) {
    const pathPart = url.split('?')[0].split('/').pop() ?? '';
    const match = pathPart.match(/\.([a-zA-Z0-9]{2,5})$/);
    if (match?.[1]) {
      return `${cleanName}.${match[1].toLowerCase()}`;
    }
  }
  return cleanName;
}

export async function generateImageThumbnailBlob(
  file: File,
  maxDimension = THUMBNAIL_MAX_DIMENSION,
  quality = THUMBNAIL_JPEG_QUALITY,
): Promise<Blob | undefined> {
  if (!isImageFile(file) || typeof document === 'undefined') return undefined;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(undefined);
    };
    img.onload = () => {
      try {
        const { width, height } = computeThumbnailDimensions(img.width, img.height, maxDimension);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            resolve(blob ?? undefined);
          },
          'image/jpeg',
          quality,
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(undefined);
      }
    };
    img.src = objectUrl;
  });
}

export async function generateVideoThumbnailBlob(
  file: File,
  maxDimension = THUMBNAIL_MAX_DIMENSION,
  quality = THUMBNAIL_JPEG_QUALITY,
): Promise<{ blob: Blob; durationSec?: number } | undefined> {
  if (!file.type.startsWith('video/') && !isVideoUrl(file.name)) return undefined;
  if (typeof document === 'undefined') return undefined;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;

    const finish = (result?: { blob: Blob; durationSec?: number }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(undefined), 5000);

    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    video.onerror = () => finish(undefined);

    video.onloadedmetadata = () => {
      const durationSec =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.floor(video.duration)
          : undefined;
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(1, Math.max(0.1, video.duration * 0.1))
          : 0.1;

      video.onseeked = () => {
        try {
          const { width, height } = computeThumbnailDimensions(
            video.videoWidth || 640,
            video.videoHeight || 360,
            maxDimension,
          );
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(undefined);
            return;
          }
          ctx.drawImage(video, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              finish(blob ? { blob, durationSec } : undefined);
            },
            'image/jpeg',
            quality,
          );
        } catch {
          finish(undefined);
        }
      };

      try {
        video.currentTime = targetTime;
      } catch {
        finish(undefined);
      }
    };

    video.src = objectUrl;
  });
}

export async function generateMediaThumbnail(
  file: File,
  kind: MediaKind,
): Promise<{ blob: Blob; durationSec?: number } | undefined> {
  if (kind === 'image') {
    const blob = await generateImageThumbnailBlob(file);
    return blob ? { blob } : undefined;
  }
  if (kind === 'video') {
    return generateVideoThumbnailBlob(file);
  }
  return undefined;
}

/**
 * Triggers a real browser download for a data:, blob:, or https:// Storage URL.
 * Falls back to opening in a new tab if cross-origin fetch is blocked by CORS.
 */
export async function downloadAssetFromUrl(url: string, fileName: string): Promise<boolean> {
  try {
    if (url.startsWith('data:') || url.startsWith('blob:')) {
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return true;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      return true;
    } catch {
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return true;
    }
  } catch {
    return false;
  }
}

/**
 * Compresses an uploaded image file to a compact JPEG data URL.
 * Kept for demo mode and legacy compatibility.
 */
export async function compressImageToDataUrl(file: File): Promise<string | undefined> {
  if (!isImageFile(file)) return undefined;

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(undefined);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(undefined);
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > MAX_DATA_URL_LENGTH) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.48);
        }
        resolve(dataUrl.length <= MAX_DATA_URL_LENGTH ? dataUrl : undefined);
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

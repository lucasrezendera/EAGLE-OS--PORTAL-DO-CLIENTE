import { useEffect, useState } from 'react';
import { SUPABASE_CONFIG_META, supabase } from './config';
import {
  buildThumbnailFileName,
  compressImageToDataUrl,
  generateMediaThumbnail,
  validateStorageFile,
  type MediaKind,
} from './mediaUtils';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export class UploadCancelledError extends Error {
  constructor(message = 'Envio cancelado.') {
    super(message);
    this.name = 'UploadCancelledError';
  }
}

export function isUploadCancelledError(err: unknown): boolean {
  return (
    err instanceof UploadCancelledError ||
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export type StorageScope =
  | 'files'
  | 'deliverables'
  | 'attachments'
  | 'receipts'
  | 'contracts'
  | 'fiscal-notes';

export const BUCKET_BRAND_FILES = 'portal-brand-files';
export const BUCKET_DELIVERABLE_MEDIA = 'portal-deliverable-media';

export function resolveBucketForScope(scope: StorageScope): string {
  return scope === 'deliverables' ? BUCKET_DELIVERABLE_MEDIA : BUCKET_BRAND_FILES;
}

/**
 * Encodes bucket and object path into a single `storagePath` string (`bucket:path`)
 * so signed URLs can be regenerated cleanly regardless of which bucket holds the file.
 */
export function formatStoragePath(bucket: string, objectPath: string): string {
  return `${bucket}:${objectPath}`;
}

export function parseStoragePath(storagePath: string): { bucket: string; path: string } {
  const idx = storagePath.indexOf(':');
  if (idx > 0) {
    return {
      bucket: storagePath.slice(0, idx),
      path: storagePath.slice(idx + 1),
    };
  }
  return {
    bucket: BUCKET_BRAND_FILES,
    path: storagePath,
  };
}

export interface UploadedStorageFile {
  downloadUrl: string;
  storagePath?: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  durationSec?: number;
  contentType: string;
  sizeBytes: number;
  kind: MediaKind;
}

export function sanitizeStorageFileName(fileName: string): string {
  const base = fileName.trim().split(/[/\\]/).pop() ?? 'arquivo';
  const cleaned = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'arquivo').slice(0, 140);
}

function mapStorageError(err: unknown): string {
  if (isUploadCancelledError(err)) {
    return 'Envio cancelado.';
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('row-level security') || lower.includes('unauthorized') || lower.includes('403')) {
    return 'Sem permissão para enviar arquivos nesta marca. Verifique se seu e-mail está confirmado e se seu perfil permite envios.';
  }
  if (lower.includes('bucket not found')) {
    return 'Bucket de armazenamento não encontrado no Supabase Storage.';
  }
  if (lower.includes('payload too large') || lower.includes('exceeded the maximum')) {
    return 'O arquivo excede o tamanho máximo permitido no Supabase Storage.';
  }
  if (lower.includes('mime') || lower.includes('content type')) {
    return 'Formato de arquivo não suportado pelo bucket de armazenamento.';
  }
  return msg || 'Erro ao enviar arquivo para o Supabase Storage.';
}

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function buildSignedUrlCacheKey(
  storagePath: string,
  download?: string | boolean,
): string {
  if (download === undefined || download === false) return storagePath;
  return `${storagePath}::dl=${download === true ? '1' : download}`;
}

export async function getSignedStorageUrl(
  storagePath?: string,
  expiresInSeconds = 3600,
  options?: { download?: string | boolean },
): Promise<string | undefined> {
  if (!storagePath) return undefined;
  const cacheKey = buildSignedUrlCacheKey(storagePath, options?.download);
  const cached = signedUrlCache.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAt - now > 60_000) {
    return cached.url;
  }

  const { bucket, path } = parseStoragePath(storagePath);
  const signOptions =
    options?.download !== undefined ? { download: options.download } : undefined;
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds, signOptions);

  if (error || !data?.signedUrl) {
    return undefined;
  }

  signedUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: now + expiresInSeconds * 1000,
  });
  return data.signedUrl;
}

export async function getDownloadStorageUrl(
  storagePath?: string,
  fileName?: string,
): Promise<string | undefined> {
  if (!storagePath) return undefined;
  return getSignedStorageUrl(storagePath, 3600, {
    download: fileName && fileName.trim() ? fileName.trim() : true,
  });
}

/**
 * React hook that resolves a fresh Supabase Storage signed URL from `storagePath`
 * while falling back to `fallbackUrl` (e.g. demo mode or inline data URLs).
 */
export function useSignedStorageUrl(storagePath?: string, fallbackUrl?: string): string | undefined {
  const [resolvedUrl, setResolvedUrl] = useState<string | undefined>(fallbackUrl);

  useEffect(() => {
    setResolvedUrl(fallbackUrl);
    if (!storagePath) return;

    let active = true;
    void getSignedStorageUrl(storagePath).then((signed) => {
      if (active && signed) {
        setResolvedUrl(signed);
      }
    });

    return () => {
      active = false;
    };
  }, [storagePath, fallbackUrl]);

  return resolvedUrl;
}

async function uploadObjectWithProgress(params: {
  bucket: string;
  objectPath: string;
  file: Blob;
  contentType: string;
  accessToken: string;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<void> {
  if (params.signal?.aborted) {
    throw new UploadCancelledError();
  }

  if (
    typeof XMLHttpRequest === 'undefined' ||
    !SUPABASE_CONFIG_META.configured ||
    !SUPABASE_CONFIG_META.url ||
    !supabaseAnonKey
  ) {
    params.onProgress?.(20);
    const { error } = await supabase.storage
      .from(params.bucket)
      .upload(params.objectPath, params.file, {
        contentType: params.contentType,
        cacheControl: '3600',
        upsert: false,
      });
    if (error) throw new Error(mapStorageError(error));
    params.onProgress?.(90);
    return;
  }

  const encodedPath = params.objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const endpoint = `${SUPABASE_CONFIG_META.url.replace(/\/+$/, '')}/storage/v1/object/${encodeURIComponent(params.bucket)}/${encodedPath}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('cacheControl', '3600');
    formData.append('', params.file);

    const onAbortSignal = () => {
      xhr.abort();
    };
    params.signal?.addEventListener('abort', onAbortSignal, { once: true });

    const cleanup = () => {
      params.signal?.removeEventListener('abort', onAbortSignal);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.max(1, Math.min(90, Math.round((event.loaded / event.total) * 90)));
        params.onProgress?.(pct);
      }
    };

    xhr.onabort = () => {
      cleanup();
      reject(new UploadCancelledError());
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error('Falha de rede ao enviar arquivo. Verifique sua conexão e tente novamente.'));
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress?.(90);
        resolve();
        return;
      }
      let serverMsg = `HTTP ${xhr.status}`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        serverMsg = parsed.message || parsed.error || serverMsg;
      } catch {
        if (xhr.responseText) serverMsg = xhr.responseText;
      }
      reject(new Error(mapStorageError(new Error(serverMsg))));
    };

    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('apikey', supabaseAnonKey);
    xhr.setRequestHeader('Authorization', `Bearer ${params.accessToken}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.send(formData);
  });
}

export async function uploadBrandFile(params: {
  brandId: string;
  file: File;
  scope: StorageScope;
  uploadedBy?: string;
  allowedKinds?: MediaKind[];
  generateThumbnail?: boolean;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<UploadedStorageFile> {
  if (params.signal?.aborted) {
    throw new UploadCancelledError();
  }

  const validation = validateStorageFile(params.file, params.allowedKinds);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const { kind, contentType } = validation;

  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;

  // Demo / unauthenticated preview fallback
  if (!session?.user) {
    params.onProgress?.(40);
    let localUrl: string | undefined;
    if (kind === 'image') {
      localUrl = await compressImageToDataUrl(params.file);
    }
    if (!localUrl) {
      localUrl = URL.createObjectURL(params.file);
    }
    params.onProgress?.(100);
    return {
      downloadUrl: localUrl,
      storagePath: undefined,
      thumbnailUrl: kind === 'image' ? localUrl : undefined,
      contentType,
      sizeBytes: params.file.size,
      kind,
    };
  }

  const bucket = resolveBucketForScope(params.scope);
  const safeName = sanitizeStorageFileName(params.file.name);
  const stamp = Date.now();
  const objectPath = `brands/${params.brandId}/${params.scope}/${stamp}_${safeName}`;
  const fullStoragePath = formatStoragePath(bucket, objectPath);

  params.onProgress?.(2);

  await uploadObjectWithProgress({
    bucket,
    objectPath,
    file: params.file,
    contentType,
    accessToken: session.access_token,
    signal: params.signal,
    onProgress: params.onProgress,
  });

  if (params.signal?.aborted) {
    throw new UploadCancelledError();
  }

  let thumbnailStoragePath: string | undefined;
  let thumbnailUrl: string | undefined;
  let durationSec: number | undefined;

  if ((kind === 'image' || kind === 'video') && params.generateThumbnail !== false) {
    try {
      const thumb = await generateMediaThumbnail(params.file, kind);
      durationSec = thumb?.durationSec;
      if (thumb?.blob && !params.signal?.aborted) {
        const thumbName = buildThumbnailFileName(params.file.name);
        const thumbPath = `brands/${params.brandId}/${params.scope}/thumbs/${stamp}_${thumbName}`;
        const { error: thumbErr } = await supabase.storage
          .from(bucket)
          .upload(thumbPath, thumb.blob, {
            contentType: 'image/jpeg',
            cacheControl: '3600',
            upsert: false,
          });
        if (!thumbErr) {
          thumbnailStoragePath = formatStoragePath(bucket, thumbPath);
          thumbnailUrl = await getSignedStorageUrl(thumbnailStoragePath, 3600);
        }
      }
    } catch {
      // Thumbnail generation is best-effort and never blocks the main upload
    }
  }

  if (params.signal?.aborted) {
    throw new UploadCancelledError();
  }

  params.onProgress?.(95);

  const signedUrl = await getSignedStorageUrl(fullStoragePath, 3600);
  if (!signedUrl) {
    throw new Error('Arquivo enviado, mas não foi possível gerar a URL assinada.');
  }

  params.onProgress?.(100);

  return {
    downloadUrl: signedUrl,
    storagePath: fullStoragePath,
    thumbnailUrl,
    thumbnailStoragePath,
    durationSec,
    contentType,
    sizeBytes: params.file.size,
    kind,
  };
}

export async function deleteStorageObject(storagePath?: string): Promise<void> {
  if (!storagePath) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session?.user) return;
  try {
    const { bucket, path } = parseStoragePath(storagePath);
    await supabase.storage.from(bucket).remove([path]);
    for (const key of signedUrlCache.keys()) {
      if (key === storagePath || key.startsWith(`${storagePath}::`)) {
        signedUrlCache.delete(key);
      }
    }
  } catch {
    // Best-effort cleanup
  }
}

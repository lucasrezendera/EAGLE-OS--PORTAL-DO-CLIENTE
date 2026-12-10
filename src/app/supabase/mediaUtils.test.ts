import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThumbnailFileName,
  computeThumbnailDimensions,
  formatMediaLimitsHint,
  inferAssetFileType,
  isImageUrl,
  isLegacyDataUrl,
  isPdfUrl,
  isVideoUrl,
  resolveDownloadFileName,
  STORAGE_MAX_IMAGE_BYTES,
  STORAGE_MAX_VIDEO_BYTES,
  validateStorageFile,
} from './mediaUtils';
import {
  buildSignedUrlCacheKey,
  formatStoragePath,
  isUploadCancelledError,
  parseStoragePath,
  resolveBucketForScope,
  sanitizeStorageFileName,
  UploadCancelledError,
} from './storageService';

describe('mediaUtils & Supabase storage validation', () => {
  it('validates allowed image, video, PDF and document types and enforces size limits', () => {
    const validImg = validateStorageFile({ name: 'banner.png', type: 'image/png', size: 1024 * 500 });
    assert.equal(validImg.valid, true);
    if (validImg.valid) assert.equal(validImg.kind, 'image');

    const validVideo = validateStorageFile({
      name: 'reel.mp4',
      type: 'video/mp4',
      size: 60 * 1024 * 1024,
    });
    assert.equal(validVideo.valid, true);
    if (validVideo.valid) assert.equal(validVideo.kind, 'video');

    const validPdf = validateStorageFile({
      name: 'manual.pdf',
      type: 'application/pdf',
      size: 2 * 1024 * 1024,
    });
    assert.equal(validPdf.valid, true);
    if (validPdf.valid) assert.equal(validPdf.kind, 'pdf');

    const validDocx = validateStorageFile({
      name: 'briefing.docx',
      type: '',
      size: 512_000,
    });
    assert.equal(validDocx.valid, true);
    if (validDocx.valid) assert.equal(validDocx.kind, 'document');

    const oversizedImg = validateStorageFile({
      name: 'huge.jpg',
      type: 'image/jpeg',
      size: STORAGE_MAX_IMAGE_BYTES + 1,
    });
    assert.equal(oversizedImg.valid, false);

    const oversizedVideo = validateStorageFile({
      name: 'huge.mp4',
      type: 'video/mp4',
      size: STORAGE_MAX_VIDEO_BYTES + 1,
    });
    assert.equal(oversizedVideo.valid, false);

    const invalidExe = validateStorageFile({
      name: 'script.exe',
      type: 'application/x-msdownload',
      size: 1024,
    });
    assert.equal(invalidExe.valid, false);

    const emptyFile = validateStorageFile({
      name: 'vazio.pdf',
      type: 'application/pdf',
      size: 0,
    });
    assert.equal(emptyFile.valid, false);
  });

  it('detects image, video, and PDF URLs including Supabase Storage signed URLs and legacy base64', () => {
    const storagePdf =
      'https://supabase.tedxindaiatuba.com.br/storage/v1/object/sign/portal-brand-files/brands/b1/files/manual.pdf?token=abc';
    const storageMp4 =
      'https://supabase.tedxindaiatuba.com.br/storage/v1/object/sign/portal-deliverable-media/brands/b1/deliverables/spot.mp4?token=xyz';
    const legacyBase64 = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

    assert.equal(isPdfUrl(storagePdf), true);
    assert.equal(isVideoUrl(storagePdf), false);

    assert.equal(isVideoUrl(storageMp4), true);
    assert.equal(isImageUrl(storageMp4), false);

    assert.equal(isImageUrl(legacyBase64), true);
    assert.equal(isVideoUrl(legacyBase64), false);

    assert.equal(inferAssetFileType('apresentacao.pptx'), 'DOCX');
    assert.equal(inferAssetFileType('filme.webm'), 'MP4');
    assert.equal(inferAssetFileType('contrato.pdf'), 'PDF');
  });

  it('sanitizes storage file names and resolves buckets safely', () => {
    assert.equal(sanitizeStorageFileName('../../Relatório Final (v2).pdf'), 'Relatorio_Final_v2_.pdf');
    const safe = sanitizeStorageFileName('Apresentação & Marca 2026.pdf');
    assert.equal(safe.includes('/'), false);
    assert.equal(safe.includes(' '), false);
    assert.equal(safe.endsWith('.pdf'), true);

    assert.equal(resolveBucketForScope('deliverables'), 'portal-deliverable-media');
    assert.equal(resolveBucketForScope('files'), 'portal-brand-files');

    const encoded = formatStoragePath('portal-deliverable-media', 'brands/b1/deliverables/v1.mp4');
    assert.deepEqual(parseStoragePath(encoded), {
      bucket: 'portal-deliverable-media',
      path: 'brands/b1/deliverables/v1.mp4',
    });
  });

  it('computes thumbnail dimensions, builds thumbnail names, and detects legacy base64 URLs', () => {
    assert.deepEqual(computeThumbnailDimensions(1920, 1080, 480), { width: 480, height: 270 });
    assert.deepEqual(computeThumbnailDimensions(1080, 1920, 480), { width: 270, height: 480 });
    assert.deepEqual(computeThumbnailDimensions(300, 200, 480), { width: 300, height: 200 });
    assert.deepEqual(computeThumbnailDimensions(0, 0, 480), { width: 1, height: 1 });

    assert.equal(buildThumbnailFileName('Apresentação Final (v2).png'), 'Apresentacao_Final_v2_thumb.jpg');
    assert.equal(buildThumbnailFileName('reel-campanha.mp4'), 'reel-campanha_thumb.jpg');

    assert.equal(isLegacyDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
    assert.equal(isLegacyDataUrl('https://supabase.tedxindaiatuba.com.br/storage/v1/object/sign/a.jpg'), false);
    assert.equal(isLegacyDataUrl(undefined), false);
  });

  it('resolves download file names, signed URL cache keys, limits hints, and abort errors', () => {
    assert.equal(resolveDownloadFileName('Manual.pdf', 'application/pdf'), 'Manual.pdf');
    assert.equal(resolveDownloadFileName('Manifesto da Marca', 'video/mp4'), 'Manifesto da Marca.mp4');
    assert.equal(
      resolveDownloadFileName('Key Visual', undefined, 'https://cdn.example.com/kv.webp?token=1'),
      'Key Visual.webp',
    );

    assert.equal(
      buildSignedUrlCacheKey('portal-brand-files:brands/b1/files/a.pdf'),
      'portal-brand-files:brands/b1/files/a.pdf',
    );
    assert.equal(
      buildSignedUrlCacheKey('portal-brand-files:brands/b1/files/a.pdf', 'Manual.pdf'),
      'portal-brand-files:brands/b1/files/a.pdf::dl=Manual.pdf',
    );
    assert.notEqual(
      buildSignedUrlCacheKey('portal-brand-files:brands/b1/files/a.pdf'),
      buildSignedUrlCacheKey('portal-brand-files:brands/b1/files/a.pdf', true),
    );

    const hint = formatMediaLimitsHint(['image', 'video']);
    assert.equal(hint.includes('25 MB'), true);
    assert.equal(hint.includes('150 MB'), true);

    assert.equal(isUploadCancelledError(new UploadCancelledError()), true);
    assert.equal(isUploadCancelledError(new DOMException('Aborted', 'AbortError')), true);
    assert.equal(isUploadCancelledError(new Error('Network error')), false);
  });
});

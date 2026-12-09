import type { AssetFile } from '../../shared/types/domain';

const MAX_DATA_URL_LENGTH = 260_000;
const MAX_DIMENSION = 900;

export function inferAssetFileType(fileName: string): AssetFile['fileType'] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'PDF';
  if (lower.endsWith('.png')) return 'PNG';
  if (lower.endsWith('.svg')) return 'SVG';
  if (lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.webm')) return 'MP4';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'DOCX';
  return 'JPG';
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') && file.type !== 'image/svg+xml';
}

/**
 * Compresses an uploaded image file to a compact JPEG data URL guaranteed
 * to stay well below Firestore's 1MB document limit and schema maxLength.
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

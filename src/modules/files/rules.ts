import type { AssetFile, Deliverable, PortalClock } from '../../shared/types/domain';

export function buildApprovedAssetFile(
  deliverable: Deliverable,
  approvedBy: string,
  clock: PortalClock,
): AssetFile {
  const latestVersion = deliverable.versions[deliverable.versions.length - 1];
  const fileType: AssetFile['fileType'] =
    deliverable.format === 'video'
      ? 'MP4'
      : deliverable.format === 'document'
        ? 'PDF'
        : 'JPG';

  const safeSlug = deliverable.title
    .replace(/[^\wÀ-ÿ\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 42);

  return {
    id: `file-approved-${deliverable.id}-v${deliverable.currentVersion}`,
    brandId: deliverable.brandId,
    projectId: deliverable.projectId,
    projectName: deliverable.projectName,
    name: `${safeSlug}_v${deliverable.currentVersion}_Final.${fileType.toLowerCase()}`,
    category: 'Entregas finais',
    fileType,
    sizeBytes: deliverable.format === 'video' ? 18_400_000 : 3_200_000,
    version: `v${deliverable.currentVersion}.0`,
    isCurrentValid: true,
    updatedAt: clock.todayIso(),
    approvedBy,
    period: clock.currentPeriod(),
    previewUrl: latestVersion?.slides[0]?.imageUrl,
  };
}

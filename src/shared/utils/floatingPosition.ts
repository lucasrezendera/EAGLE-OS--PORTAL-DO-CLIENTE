export interface RectLike {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface FloatingPositionInput {
  trigger: RectLike;
  viewport: ViewportSize;
  menuWidth: number;
  preferredHeight: number;
  align?: 'left' | 'right';
  offset?: number;
  viewportPadding?: number;
  matchTriggerWidth?: boolean;
  minWidth?: number;
}

export interface FloatingPositionResult {
  placement: 'bottom' | 'top';
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
}

/**
 * Computes fixed viewport coordinates for portaled Select & DropdownMenu surfaces.
 * Automatically flips upward when space below is tight, clamps horizontally inside
 * the viewport, and caps maxHeight so menus never clip off-screen.
 */
export function computeFloatingPosition({
  trigger,
  viewport,
  menuWidth,
  preferredHeight,
  align = 'left',
  offset = 8,
  viewportPadding = 10,
  matchTriggerWidth = false,
  minWidth = 0,
}: FloatingPositionInput): FloatingPositionResult {
  const maxAllowedWidth = Math.max(160, viewport.width - viewportPadding * 2);
  const desiredWidth = matchTriggerWidth
    ? Math.max(trigger.width, minWidth)
    : Math.max(menuWidth, minWidth);
  const width = Math.min(desiredWidth, maxAllowedWidth);

  const spaceBelow = Math.max(0, viewport.height - trigger.bottom - offset - viewportPadding);
  const spaceAbove = Math.max(0, trigger.top - offset - viewportPadding);

  const placement: 'bottom' | 'top' =
    spaceBelow >= preferredHeight || spaceBelow >= spaceAbove ? 'bottom' : 'top';

  const availableVertical = placement === 'bottom' ? spaceBelow : spaceAbove;
  const maxHeight = Math.max(120, Math.min(preferredHeight, availableVertical));

  const rawLeft = align === 'right' ? trigger.right - width : trigger.left;
  const maxLeft = Math.max(viewportPadding, viewport.width - width - viewportPadding);
  const left = Math.max(viewportPadding, Math.min(rawLeft, maxLeft));

  if (placement === 'bottom') {
    const top = Math.min(
      Math.max(viewportPadding, trigger.bottom + offset),
      Math.max(viewportPadding, viewport.height - viewportPadding - 60),
    );
    return {
      placement,
      left,
      top,
      width,
      maxHeight,
    };
  }

  const bottom = Math.max(viewportPadding, viewport.height - trigger.top + offset);
  return {
    placement,
    left,
    bottom,
    width,
    maxHeight,
  };
}

/**
 * Estimates pixel width from common Tailwind width utilities (e.g. w-64, w-72, w-[280px])
 * so right-aligned menus position accurately on first render before DOM measurement.
 */
export function estimateWidthFromClass(widthClass: string | undefined, fallback = 256): number {
  if (!widthClass) return fallback;
  const arbitrary = widthClass.match(/w-\[(\d+)px\]/);
  if (arbitrary) return Number(arbitrary[1]);
  const scale = widthClass.match(/\bw-(\d+(?:\.\d+)?)\b/);
  if (scale) return Math.round(Number(scale[1]) * 4);
  return fallback;
}

/**
 * Component rotation / mirroring geometry, shared by the canvas renderer
 * and wire endpoint maths so pins and wires always move with the part.
 *
 * The component box is rendered with CSS
 *   transform: rotate(rotation) scale(mirrorX ? -1 : 1, mirrorY ? -1 : 1)
 * and the default transform-origin (box centre). A local pin point p is
 * therefore mirrored about the centre first, then rotated about it.
 */

export interface Transformable {
  rotation?: number;
  mirrorX?: boolean;
  mirrorY?: boolean;
}

export function transformLocalPoint(
  px: number,
  py: number,
  width: number,
  height: number,
  t: Transformable,
): { x: number; y: number } {
  const cx = width / 2;
  const cy = height / 2;
  let dx = px - cx;
  let dy = py - cy;
  if (t.mirrorX) dx = -dx;
  if (t.mirrorY) dy = -dy;
  const rad = ((t.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

/** CSS transform string matching transformLocalPoint exactly. */
export function componentCssTransform(t: Transformable): string {
  const sx = t.mirrorX ? -1 : 1;
  const sy = t.mirrorY ? -1 : 1;
  return `rotate(${t.rotation || 0}deg) scale(${sx}, ${sy})`;
}

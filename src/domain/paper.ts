import type { Orientation, PaperSizeId, Rect } from './types'

type PaperSizeMm = {
  widthMm: number
  heightMm: number
}

const PAPER_SIZES_MM: Record<PaperSizeId, PaperSizeMm> = {
  A4: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
  A6: { widthMm: 105, heightMm: 148 },
}

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4
}

export function ptToMm(pt: number): number {
  return (pt * 25.4) / 72
}

export function getPaperSizePt(
  size: PaperSizeId,
  orientation: Orientation
): { width: number; height: number } {
  const base = PAPER_SIZES_MM[size]
  const width = mmToPt(base.widthMm)
  const height = mmToPt(base.heightMm)
  if (orientation === 'landscape') {
    return { width: height, height: width }
  }
  return { width, height }
}

export function insetRect(rect: Rect, insetPt: number): Rect {
  const width = Math.max(0, rect.width - insetPt * 2)
  const height = Math.max(0, rect.height - insetPt * 2)
  return {
    x: rect.x + insetPt,
    y: rect.y + insetPt,
    width,
    height,
  }
}

export function centerRectWithin(inner: Rect, outer: Rect): Rect {
  const width = Math.min(inner.width, outer.width)
  const height = Math.min(inner.height, outer.height)
  return {
    x: outer.x + (outer.width - width) / 2,
    y: outer.y + (outer.height - height) / 2,
    width,
    height,
  }
}

export function createRect(
  width: number,
  height: number,
  x = 0,
  y = 0
): Rect {
  return { x, y, width, height }
}

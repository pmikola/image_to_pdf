import type { Rect } from './types'

export type GridConfig = {
  cols: number
  rows: number
}

export type GridConstraints = {
  maxCols: number
  maxRows: number
  autoCols: number
  autoRows: number
}

export function computeGridConstraints(
  contentRect: Rect,
  tileWidth: number,
  tileHeight: number,
  gapPt = 0
): GridConstraints {
  const maxCols = Math.max(
    1,
    Math.floor((contentRect.width + gapPt) / (tileWidth + gapPt))
  )
  const maxRows = Math.max(
    1,
    Math.floor((contentRect.height + gapPt) / (tileHeight + gapPt))
  )
  return {
    maxCols,
    maxRows,
    autoCols: maxCols,
    autoRows: maxRows,
  }
}

export function clampGrid(
  config: GridConfig,
  constraints: GridConstraints
): GridConfig {
  const cols = clamp(config.cols, 1, constraints.maxCols)
  const rows = clamp(config.rows, 1, constraints.maxRows)
  return { cols, rows }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

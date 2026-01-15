import type { AppSettings, Rect } from './types'
import { clampGrid, computeGridConstraints } from './grid'
import { centerRectWithin, createRect, getPaperSizePt, insetRect, mmToPt } from './paper'

export type TilePlacement = {
  imageIndex: number
  rect: Rect
}

export type LayoutPage = {
  width: number
  height: number
  tiles: TilePlacement[]
}

export type GridInfo = {
  cols: number
  rows: number
  maxCols: number
  maxRows: number
  tileWidth: number
  tileHeight: number
  gapPt: number
}

export type LayoutResult = {
  pageSize: { width: number; height: number }
  pages: LayoutPage[]
  grid?: GridInfo
}

const DEFAULT_GAP_MM = 0

export function buildLayout(
  settings: AppSettings,
  imageCount: number
): LayoutResult {
  const pageSize = getPaperSizePt(settings.sheetSize, settings.orientation)
  const pageRect = createRect(pageSize.width, pageSize.height)
  const marginPt = mmToPt(settings.marginsMm)
  const contentRect = insetRect(pageRect, marginPt)

  if (settings.mode === 'single') {
    return buildSingleLayout(settings, pageSize, contentRect, imageCount)
  }

  return buildNupLayout(settings, pageSize, contentRect, imageCount)
}

function buildSingleLayout(
  settings: AppSettings,
  pageSize: { width: number; height: number },
  contentRect: Rect,
  imageCount: number
): LayoutResult {
  let frameRect = contentRect
  if (settings.frameSize !== 'Sheet') {
    const frameSize = getPaperSizePt(settings.frameSize, settings.orientation)
    const rawFrame = createRect(frameSize.width, frameSize.height)
    frameRect = centerRectWithin(rawFrame, contentRect)
  }

  const pages: LayoutPage[] = Array.from({ length: imageCount }, (_, i) => ({
    width: pageSize.width,
    height: pageSize.height,
    tiles: [{ imageIndex: i, rect: frameRect }],
  }))

  return { pageSize, pages }
}

function buildNupLayout(
  settings: AppSettings,
  pageSize: { width: number; height: number },
  contentRect: Rect,
  imageCount: number
): LayoutResult {
  const tileSize = getPaperSizePt(settings.tileSize, settings.orientation)
  const tileWidth = Math.min(tileSize.width, contentRect.width)
  const tileHeight = Math.min(tileSize.height, contentRect.height)
  const gapPt = mmToPt(DEFAULT_GAP_MM)
  const constraints = computeGridConstraints(
    contentRect,
    tileWidth,
    tileHeight,
    gapPt
  )
  const chosen = settings.autoGrid
    ? { cols: constraints.autoCols, rows: constraints.autoRows }
    : clampGrid(
        { cols: settings.gridCols, rows: settings.gridRows },
        constraints
      )

  const gridWidth = chosen.cols * tileWidth + (chosen.cols - 1) * gapPt
  const gridHeight = chosen.rows * tileHeight + (chosen.rows - 1) * gapPt
  const startX = contentRect.x + (contentRect.width - gridWidth) / 2
  const startY = contentRect.y + (contentRect.height - gridHeight) / 2

  const tilesPerPage = chosen.cols * chosen.rows
  const pageCount = Math.ceil(imageCount / tilesPerPage)
  const pages: LayoutPage[] = []

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    const tiles: TilePlacement[] = []
    for (let tileIndex = 0; tileIndex < tilesPerPage; tileIndex += 1) {
      const imageIndex = pageIndex * tilesPerPage + tileIndex
      if (imageIndex >= imageCount) {
        break
      }
      const row = Math.floor(tileIndex / chosen.cols)
      const col = tileIndex % chosen.cols
      const x = startX + col * (tileWidth + gapPt)
      const y = startY + (chosen.rows - 1 - row) * (tileHeight + gapPt)
      tiles.push({
        imageIndex,
        rect: { x, y, width: tileWidth, height: tileHeight },
      })
    }
    pages.push({ width: pageSize.width, height: pageSize.height, tiles })
  }

  return {
    pageSize,
    pages,
    grid: {
      cols: chosen.cols,
      rows: chosen.rows,
      maxCols: constraints.maxCols,
      maxRows: constraints.maxRows,
      tileWidth,
      tileHeight,
      gapPt,
    },
  }
}

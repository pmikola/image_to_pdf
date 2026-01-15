import type { FitMode } from '../domain/types'

export type JpegResult = {
  bytes: Uint8Array
  width: number
  height: number
  quality: number
}

type RenderOptions = {
  source: CanvasImageSource
  sourceWidth: number
  sourceHeight: number
  targetWidth: number
  targetHeight: number
  fitMode: FitMode
  background: string
  quality: number
}

const QUALITY_MIN = 0.4
const QUALITY_MAX = 0.9
const QUALITY_STEPS = 6
const SCALE_STEPS = 5
const SCALE_FACTOR = 0.85

export function computeTargetPixelSize(
  drawWidthPt: number,
  drawHeightPt: number,
  basePpi: number,
  maxDimension: number,
  sourceWidth: number,
  sourceHeight: number
): { width: number; height: number } {
  const targetWidth = Math.round((drawWidthPt / 72) * basePpi)
  const targetHeight = Math.round((drawHeightPt / 72) * basePpi)
  const clampScale = Math.min(
    1,
    sourceWidth / Math.max(1, targetWidth),
    sourceHeight / Math.max(1, targetHeight)
  )
  const clampedWidth = Math.max(
    1,
    Math.round(Math.min(targetWidth, maxDimension) * clampScale)
  )
  const clampedHeight = Math.max(
    1,
    Math.round(Math.min(targetHeight, maxDimension) * clampScale)
  )
  return { width: clampedWidth, height: clampedHeight }
}

export async function encodeJpegToBudget(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  fitMode: FitMode,
  budgetBytes: number
): Promise<JpegResult> {
  let bestResult: JpegResult | null = null
  let scale = 1

  for (let scaleStep = 0; scaleStep < SCALE_STEPS; scaleStep += 1) {
    const width = Math.max(1, Math.round(targetWidth * scale))
    const height = Math.max(1, Math.round(targetHeight * scale))

    let low = QUALITY_MIN
    let high = QUALITY_MAX

    for (let step = 0; step < QUALITY_STEPS; step += 1) {
      const quality = (low + high) / 2
      const bytes = await renderJpeg({
        source,
        sourceWidth,
        sourceHeight,
        targetWidth: width,
        targetHeight: height,
        fitMode,
        background: '#ffffff',
        quality,
      })

      if (bytes.length <= budgetBytes) {
        bestResult = { bytes, width, height, quality }
        low = quality
      } else {
        high = quality
      }
    }

    if (bestResult) {
      return bestResult
    }
    scale *= SCALE_FACTOR
  }

  const fallbackBytes = await renderJpeg({
    source,
    sourceWidth,
    sourceHeight,
    targetWidth: Math.max(1, Math.round(targetWidth * scale)),
    targetHeight: Math.max(1, Math.round(targetHeight * scale)),
    fitMode,
    background: '#ffffff',
    quality: QUALITY_MIN,
  })

  return {
    bytes: fallbackBytes,
    width: Math.max(1, Math.round(targetWidth * scale)),
    height: Math.max(1, Math.round(targetHeight * scale)),
    quality: QUALITY_MIN,
  }
}

export async function encodeJpegDefault(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  fitMode: FitMode,
  quality = 0.85
): Promise<JpegResult> {
  const bytes = await renderJpeg({
    source,
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
    fitMode,
    background: '#ffffff',
    quality,
  })

  return { bytes, width: targetWidth, height: targetHeight, quality }
}

async function renderJpeg(options: RenderOptions): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = options.targetWidth
  canvas.height = options.targetHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas not supported')
  }

  ctx.fillStyle = options.background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const fit = computeFit(
    options.sourceWidth,
    options.sourceHeight,
    options.targetWidth,
    options.targetHeight,
    options.fitMode
  )

  ctx.drawImage(
    options.source,
    fit.dx,
    fit.dy,
    fit.drawWidth,
    fit.drawHeight
  )

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (value) => {
        if (!value) {
          reject(new Error('JPEG encoding failed'))
          return
        }
        resolve(value)
      },
      'image/jpeg',
      options.quality
    )
  })

  const arrayBuffer = await blob.arrayBuffer()
  return new Uint8Array(arrayBuffer)
}

function computeFit(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  fitMode: FitMode
): { drawWidth: number; drawHeight: number; dx: number; dy: number } {
  const scale =
    fitMode === 'fill'
      ? Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
      : Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight)

  const drawWidth = sourceWidth * scale
  const drawHeight = sourceHeight * scale
  const dx = (targetWidth - drawWidth) / 2
  const dy = (targetHeight - drawHeight) / 2
  return { drawWidth, drawHeight, dx, dy }
}

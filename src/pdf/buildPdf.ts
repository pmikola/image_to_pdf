import { PDFDocument, rgb } from 'pdf-lib'
import type { AppSettings } from '../domain/types'
import { buildLayout } from '../domain/layout'
import { computeTargetPixelSize, encodeJpegDefault, encodeJpegToBudget } from '../image/compress'
import { decodeImageSource } from '../image/normalize'

export type ImageInput = {
  id: string
  file: File
  name: string
}

type ProgressCallback = (done: number, total: number) => void

const BASE_PPI = 220
const MAX_DIMENSION = 4096
const MIN_BUDGET_BYTES = 20000

export async function buildPdf(
  images: ImageInput[],
  settings: AppSettings,
  onProgress?: ProgressCallback
): Promise<Uint8Array> {
  const layout = buildLayout(settings, images.length)
  const pdfDoc = await PDFDocument.create()
  const totalPages = layout.pages.length
  const totalImages = images.length
  let processed = 0

  const totalBudget = settings.maxPdfSizeMB > 0
    ? settings.maxPdfSizeMB * 1024 * 1024
    : Number.POSITIVE_INFINITY
  const perPageBudget = totalBudget / Math.max(1, totalPages)

  for (const pageLayout of layout.pages) {
    const page = pdfDoc.addPage([pageLayout.width, pageLayout.height])
    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageLayout.width,
      height: pageLayout.height,
      color: rgb(1, 1, 1),
    })

    const perImageBudget = perPageBudget / Math.max(1, pageLayout.tiles.length)

    for (const tile of pageLayout.tiles) {
      const item = images[tile.imageIndex]
      const decoded = await decodeImageSource(item.file)
      const target = computeTargetPixelSize(
        tile.rect.width,
        tile.rect.height,
        BASE_PPI,
        MAX_DIMENSION,
        decoded.width,
        decoded.height
      )

      const budgetBytes = Number.isFinite(perImageBudget)
        ? Math.max(perImageBudget, MIN_BUDGET_BYTES)
        : Number.POSITIVE_INFINITY

      const jpegResult = Number.isFinite(budgetBytes)
        ? await encodeJpegToBudget(
            decoded.source,
            decoded.width,
            decoded.height,
            target.width,
            target.height,
            settings.fitMode,
            budgetBytes
          )
        : await encodeJpegDefault(
            decoded.source,
            decoded.width,
            decoded.height,
            target.width,
            target.height,
            settings.fitMode
          )

      const jpgImage = await pdfDoc.embedJpg(jpegResult.bytes)
      page.drawImage(jpgImage, {
        x: tile.rect.x,
        y: tile.rect.y,
        width: tile.rect.width,
        height: tile.rect.height,
      })

      decoded.release?.()
      processed += 1
      onProgress?.(processed, totalImages)
    }
  }

  return pdfDoc.save()
}

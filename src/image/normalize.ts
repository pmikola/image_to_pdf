export type DecodedImage = {
  source: CanvasImageSource
  width: number
  height: number
  release?: () => void
}

export async function decodeImageSource(file: File): Promise<DecodedImage> {
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
        colorSpaceConversion: 'default',
      })
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      }
    } catch {
      // fall back to HTMLImageElement
    }
  }

  const objectUrl = URL.createObjectURL(file)
  const img = new Image()
  img.src = objectUrl
  await img.decode()

  return {
    source: img,
    width: img.naturalWidth,
    height: img.naturalHeight,
    release: () => URL.revokeObjectURL(objectUrl),
  }
}

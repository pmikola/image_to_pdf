export type PaperSizeId = 'A4' | 'A5' | 'A6'

export type Orientation = 'portrait' | 'landscape'

export type LayoutMode = 'single' | 'nup'

export type FitMode = 'fit' | 'fill'

export type FrameSize = 'Sheet' | PaperSizeId

export type AppSettings = {
  mode: LayoutMode
  sheetSize: PaperSizeId
  orientation: Orientation
  marginsMm: number
  fitMode: FitMode
  frameSize: FrameSize
  tileSize: PaperSizeId
  autoGrid: boolean
  gridCols: number
  gridRows: number
  maxPdfSizeMB: number
}

export type Rect = {
  x: number
  y: number
  width: number
  height: number
}

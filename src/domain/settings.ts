import type { AppSettings } from './types'

export const DEFAULT_SETTINGS: AppSettings = {
  mode: 'single',
  sheetSize: 'A4',
  orientation: 'portrait',
  marginsMm: 10,
  fitMode: 'fit',
  frameSize: 'Sheet',
  tileSize: 'A5',
  autoGrid: true,
  gridCols: 2,
  gridRows: 2,
  maxPdfSizeMB: 8,
}

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import './App.css'
import { DEFAULT_SETTINGS } from './domain/settings'
import type { AppSettings, FitMode, PaperSizeId } from './domain/types'
import { buildLayout } from './domain/layout'
import { buildPdf } from './pdf/buildPdf'

type ImageItem = {
  id: string
  file: File
  name: string
  size: number
  previewUrl: string
}

const PAPER_SIZES: PaperSizeId[] = ['A4', 'A5', 'A6']
const FIT_OPTIONS: Array<{ value: FitMode; label: string }> = [
  { value: 'fit', label: 'Fit (no crop)' },
  { value: 'fill', label: 'Fill (crop)' },
]
const SIZE_PRESETS_MB = [2, 5, 8, 12]
const MAX_MB = 50

function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [images, setImages] = useState<ImageItem[]>([])
  const [buildError, setBuildError] = useState<string | null>(null)
  const [isBuilding, setIsBuilding] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null
  )
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const [pdfSizeBytes, setPdfSizeBytes] = useState<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imagesRef = useRef<ImageItem[]>([])
  const dragIdRef = useRef<string | null>(null)

  const layout = useMemo(
    () => buildLayout(settings, images.length),
    [settings, images.length]
  )
  const gridInfo = layout.grid
  const pageCount = layout.pages.length
  const tilesPerPage = gridInfo ? gridInfo.cols * gridInfo.rows : 1

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(() => {
    return () => {
      imagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl))
    }
  }, [])

  useEffect(() => {
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl)
      }
    }
  }, [pdfUrl])

  useEffect(() => {
    setPdfUrl(null)
    setPdfBlob(null)
    setPdfSizeBytes(null)
    setBuildError(null)
  }, [settings, images])

  useEffect(() => {
    if (settings.mode !== 'nup' || settings.autoGrid || !gridInfo) {
      return
    }
    const nextCols = clampNumber(settings.gridCols, 1, gridInfo.maxCols)
    const nextRows = clampNumber(settings.gridRows, 1, gridInfo.maxRows)
    if (nextCols !== settings.gridCols || nextRows !== settings.gridRows) {
      setSettings((prev) => ({
        ...prev,
        gridCols: nextCols,
        gridRows: nextRows,
      }))
    }
  }, [
    settings.mode,
    settings.autoGrid,
    settings.gridCols,
    settings.gridRows,
    gridInfo,
  ])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    if (!files.length) {
      return
    }
    const newItems = files.map((file) => ({
      id:
        typeof globalThis.crypto?.randomUUID === 'function'
          ? globalThis.crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`,
      file,
      name: file.name,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
    }))
    setImages((prev) => [...prev, ...newItems])
    event.target.value = ''
  }

  const removeImage = (id: string) => {
    setImages((prev) => {
      const next = prev.filter((item) => item.id !== id)
      const removed = prev.find((item) => item.id === id)
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl)
      }
      return next
    })
  }

  const clearImages = () => {
    setImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl))
      return []
    })
  }

  const moveImage = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) {
      return
    }
    setImages((prev) => reorderList(prev, fromIndex, toIndex))
  }

  const handleDragStart = (event: DragEvent<HTMLLIElement>, id: string) => {
    dragIdRef.current = id
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
  }

  const handleDragEnd = () => {
    dragIdRef.current = null
  }

  const handleDrop = (event: DragEvent<HTMLLIElement>, targetId: string) => {
    event.preventDefault()
    const sourceId = dragIdRef.current
    dragIdRef.current = null
    if (!sourceId || sourceId === targetId) {
      return
    }
    const sourceIndex = images.findIndex((item) => item.id === sourceId)
    const targetIndex = images.findIndex((item) => item.id === targetId)
    if (sourceIndex === -1 || targetIndex === -1) {
      return
    }
    moveImage(sourceIndex, targetIndex)
  }

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }

  const handleBuildPdf = async () => {
    if (images.length === 0 || isBuilding) {
      return
    }
    setBuildError(null)
    setIsBuilding(true)
    setProgress({ done: 0, total: images.length })
    try {
      const inputs = images.map((item) => ({
        id: item.id,
        file: item.file,
        name: item.name,
      }))
      const bytes = await buildPdf(inputs, settings, (done, total) => {
        setProgress({ done, total })
      })
      const bufferCopy = new Uint8Array(bytes.byteLength)
      bufferCopy.set(bytes)
      const blob = new Blob([bufferCopy.buffer], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      setPdfBlob(blob)
      setPdfUrl(url)
      setPdfSizeBytes(blob.size)
    } catch (error) {
      setBuildError(
        error instanceof Error ? error.message : 'PDF build failed.'
      )
    } finally {
      setIsBuilding(false)
      setProgress(null)
    }
  }

  const handleShare = async () => {
    if (!pdfBlob || !navigator.share) {
      return
    }
    const filename = buildPdfFileName(images)
    const file = new File([pdfBlob], filename, { type: 'application/pdf' })
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      setBuildError('Sharing is not available in this browser context.')
      return
    }
    try {
      await navigator.share({ files: [file], title: filename })
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return
      }
      setBuildError('Sharing failed.')
    }
  }

  const hasImages = images.length > 0
  const canShare = Boolean(pdfBlob && navigator.share)
  const effectiveGridCols = gridInfo?.cols ?? settings.gridCols
  const effectiveGridRows = gridInfo?.rows ?? settings.gridRows
  const maxGridCols = gridInfo?.maxCols ?? settings.gridCols
  const maxGridRows = gridInfo?.maxRows ?? settings.gridRows

  return (
    <div className="app">
      <header className="app__header">
        <div>
          <p className="app__eyebrow">Offline image converter</p>
          <h1 className="app__title">Image to PDF</h1>
          <p className="app__subtitle">
            Convert photos to printable PDFs without uploading files.
          </p>
        </div>
        <div className="app__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => fileInputRef.current?.click()}
          >
            Add photos
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={clearImages}
            disabled={!hasImages}
          >
            Clear
          </button>
          <input
            ref={fileInputRef}
            className="visually-hidden"
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileChange}
          />
        </div>
      </header>

      <main className="app__content">
        <section className="panel">
          <div className="panel__header">
            <h2>Pages</h2>
            <span className="panel__meta">
              {images.length} image{images.length === 1 ? '' : 's'} ·{' '}
              {pageCount} page{pageCount === 1 ? '' : 's'}
            </span>
          </div>
          {!hasImages ? (
            <div className="empty-state">
              <p>Add photos to begin. Each image becomes a PDF page in order.</p>
            </div>
          ) : (
            <ol className="image-list">
              {images.map((item, index) => (
                <li
                  key={item.id}
                  className="image-card"
                  draggable
                  onDragStart={(event) => handleDragStart(event, item.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => handleDrop(event, item.id)}
                  onDragEnd={handleDragEnd}
                >
                  <img
                    className="image-card__thumb"
                    src={item.previewUrl}
                    alt={item.name}
                  />
                  <div className="image-card__meta">
                    <div className="image-card__title">
                      <span className="image-card__index">
                        {index + 1}.
                      </span>
                      <span className="image-card__name">{item.name}</span>
                    </div>
                    <div className="image-card__details">
                      {formatBytes(item.size)}
                    </div>
                  </div>
                  <div className="image-card__actions">
                    <div className="stacked-buttons">
                      <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => moveImage(index, index - 1)}
                        disabled={index === 0}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => moveImage(index, index + 1)}
                        disabled={index === images.length - 1}
                      >
                        Down
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn--danger btn--small"
                      onClick={() => removeImage(item.id)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Layout</h2>
            <span className="panel__meta">
              {settings.mode === 'single'
                ? '1-up'
                : `N-up · ${effectiveGridCols}x${effectiveGridRows}`}
            </span>
          </div>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Mode</span>
              <select
                value={settings.mode}
                onChange={(event) =>
                  updateSettings({
                    mode: event.target.value as AppSettings['mode'],
                  })
                }
              >
                <option value="single">1-up (one image per page)</option>
                <option value="nup">N-up (multiple per page)</option>
              </select>
            </label>

            <label className="field">
              <span className="field__label">Sheet size</span>
              <select
                value={settings.sheetSize}
                onChange={(event) =>
                  updateSettings({
                    sheetSize: event.target.value as PaperSizeId,
                  })
                }
              >
                {PAPER_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Orientation</span>
              <select
                value={settings.orientation}
                onChange={(event) =>
                  updateSettings({
                    orientation: event.target.value as AppSettings['orientation'],
                  })
                }
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>

            <label className="field">
              <span className="field__label">Margins (mm)</span>
              <input
                type="number"
                min={0}
                max={30}
                step={1}
                value={settings.marginsMm}
                onChange={(event) =>
                  updateSettings({
                    marginsMm: clampNumber(
                      Number(event.target.value),
                      0,
                      30
                    ),
                  })
                }
              />
            </label>

            <label className="field">
              <span className="field__label">Fit mode</span>
              <select
                value={settings.fitMode}
                onChange={(event) =>
                  updateSettings({
                    fitMode: event.target.value as FitMode,
                  })
                }
              >
                {FIT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            {settings.mode === 'single' ? (
              <label className="field">
                <span className="field__label">Content frame</span>
                <select
                  value={settings.frameSize}
                  onChange={(event) =>
                    updateSettings({
                      frameSize: event.target.value as AppSettings['frameSize'],
                    })
                  }
                >
                  <option value="Sheet">Same as sheet</option>
                  {PAPER_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label className="field">
                  <span className="field__label">Tile size</span>
                  <select
                    value={settings.tileSize}
                    onChange={(event) =>
                      updateSettings({
                        tileSize: event.target.value as PaperSizeId,
                      })
                    }
                  >
                    {PAPER_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field field--inline">
                  <span className="field__label">Auto grid</span>
                  <input
                    type="checkbox"
                    checked={settings.autoGrid}
                    onChange={(event) =>
                      updateSettings({ autoGrid: event.target.checked })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field__label">
                    Columns (max {maxGridCols})
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={maxGridCols}
                    step={1}
                    disabled={settings.autoGrid}
                    value={effectiveGridCols}
                    onChange={(event) =>
                      updateSettings({
                        autoGrid: false,
                        gridCols: clampNumber(
                          Number(event.target.value),
                          1,
                          maxGridCols
                        ),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field__label">
                    Rows (max {maxGridRows})
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={maxGridRows}
                    step={1}
                    disabled={settings.autoGrid}
                    value={effectiveGridRows}
                    onChange={(event) =>
                      updateSettings({
                        autoGrid: false,
                        gridRows: clampNumber(
                          Number(event.target.value),
                          1,
                          maxGridRows
                        ),
                      })
                    }
                  />
                </label>
              </>
            )}
          </div>
          {settings.mode === 'nup' && gridInfo ? (
            <div className="panel__note">
              {gridInfo.cols} x {gridInfo.rows} tiles per sheet ·{' '}
              {tilesPerPage} images per page
            </div>
          ) : null}
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Export</h2>
            <span className="panel__meta">
              {settings.maxPdfSizeMB > 0
                ? `Target ${settings.maxPdfSizeMB} MB`
                : 'No size limit'}
            </span>
          </div>
          <div className="form-grid">
            <label className="field">
              <span className="field__label">Max PDF size (MB)</span>
              <input
                type="number"
                min={0}
                max={MAX_MB}
                step={0.5}
                value={settings.maxPdfSizeMB}
                onChange={(event) =>
                  updateSettings({
                    maxPdfSizeMB: clampNumber(
                      Number(event.target.value),
                      0,
                      MAX_MB
                    ),
                  })
                }
              />
              <span className="field__hint">Use 0 for no limit.</span>
            </label>
            <div className="field">
              <span className="field__label">Presets</span>
              <div className="preset-row">
                {SIZE_PRESETS_MB.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={
                      settings.maxPdfSizeMB === preset
                        ? 'btn btn--small btn--primary'
                        : 'btn btn--small'
                    }
                    onClick={() => updateSettings({ maxPdfSizeMB: preset })}
                  >
                    {preset} MB
                  </button>
                ))}
                <button
                  type="button"
                  className={
                    settings.maxPdfSizeMB === 0
                      ? 'btn btn--small btn--primary'
                      : 'btn btn--small'
                  }
                  onClick={() => updateSettings({ maxPdfSizeMB: 0 })}
                >
                  No limit
                </button>
              </div>
            </div>
          </div>
          <div className="export-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleBuildPdf}
              disabled={!hasImages || isBuilding}
            >
              {isBuilding ? 'Building PDF...' : 'Generate PDF'}
            </button>
            {progress ? (
              <span className="export-progress">
                Processing {progress.done} / {progress.total}
              </span>
            ) : null}
          </div>
          {buildError ? <div className="error">{buildError}</div> : null}
          {pdfUrl ? (
            <div className="export-result">
              <div className="export-meta">
                <span>Ready</span>
                {pdfSizeBytes ? (
                  <span>{formatBytes(pdfSizeBytes)}</span>
                ) : null}
              </div>
              <div className="export-buttons">
                <a
                  className="btn btn--primary"
                  href={pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open PDF
                </a>
                <a
                  className="btn"
                  href={pdfUrl}
                  download={buildPdfFileName(images)}
                >
                  Download
                </a>
                {canShare ? (
                  <button type="button" className="btn" onClick={handleShare}>
                    Share
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  )
}

function reorderList<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  const next = [...list]
  const [item] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, item)
  return next
}

function clampNumber(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return min
  }
  return Math.min(max, Math.max(min, value))
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) {
    return 'Unknown size'
  }
  if (bytes < 1024) {
    return `${bytes} B`
  }
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`
}

function buildPdfFileName(images: ImageItem[]): string {
  if (images.length === 1) {
    const base = images[0].name.replace(/\.[^.]+$/, '')
    return `${base || 'image'}.pdf`
  }
  const today = new Date()
  const stamp = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
  return `images-${stamp}.pdf`
}

export default App

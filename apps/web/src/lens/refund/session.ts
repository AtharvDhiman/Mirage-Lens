import { validateScreenshot } from '../file'
import { scanText, VisionSession, type Region } from '../ocr'
import { compatibility } from '../ReaderBar'
import { engines, promptVersion, targeted, transcript, inspect } from './prompts'
import { checkMasks, checkCurrency, checkCells, extractReading, type Reading } from './currency'
import { bound, plan, questions, rowVersion, emptyStats, type Stats, type Route } from './routing'
import type { Source } from './types'
export type Evidence = {
  id: string
  url: string
  digest: string
  size: number
  sample?: string
  saved?: boolean
  read: Reading
  error?: string
  identical?: boolean
  ready?: boolean
  stats?: Stats
  ocrCached?: boolean
  fullCached?: boolean
  previous?: Reading
}
export const maxDocs = 12
const maxBytes = 32 * 1024 * 1024
export const manual: Reading = { source: 'manual', raw: '', version: 'manual' }
export const modes: Record<Source, string> = {
  ocr: 'OCR only',
  assisted: 'Assisted review',
  vision: 'VisionPsy2 only',
  manual: 'Manual entry',
}
export const offline = location.protocol === 'file:'
export function download(body: string, format: 'html' | 'json', name = 'refund-summary') {
  const url = URL.createObjectURL(
    new Blob([body], { type: format === 'html' ? 'text/html;charset=utf-8' : 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.' + format
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}
type Options = {
  mode: Source
  region?: Region
  force?: boolean
  focusOnly?: boolean
  identity?: string
  routes?: Route[]
}
type Progress = (message: string) => void
type Scan = Awaited<ReturnType<typeof scanText>> &
  Pick<Reading, 'rupeeLines' | 'maskedLines' | 'cells'>
type Response = Scan | string

// The 490M reader spends visual tokens on plain paper too. A status line
// can be much narrower than its row. Strip only *exact* solid borders,
// keeping a margin and every glyph (including faint negations) at native
// resolution. Use the original rectangle for binding, preview and replay.
function statusPixels(image: HTMLImageElement, region: Region): Region {
  const { naturalWidth: width, naturalHeight: height } = image
  const y = Math.floor(region.y * height)
  const end = Math.ceil((region.y + region.height) * height)
  const rows = end - y
  const area = width * rows
  // Small rows are already at the worker's 64-token floor. Bound temporary
  // memory independently of the original upload size.
  if (
    region.x !== 0 ||
    region.width !== 1 ||
    y < 0 ||
    end > height ||
    !Number.isFinite(area) ||
    area <= 64 * 32 * 32 ||
    area > 1_000_000 ||
    width > 4096 ||
    rows > 4096
  )
    return region
  const canvas = document.createElement('canvas')
  try {
    canvas.width = width
    canvas.height = rows
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return region
    ctx.drawImage(image, 0, y, width, rows, 0, 0, width, rows)
    const { data } = ctx.getImageData(0, 0, width, rows)
    if (data.length !== area * 4 || data[3] !== 255) return region
    const pixels = new Uint32Array(data.buffer, data.byteOffset, area)
    const background = pixels[0]
    let left = width,
      right = 0,
      top = rows,
      bottom = 0
    for (let row = 0; row < rows; row++) {
      for (let x = 0; x < width; x++) {
        if (pixels[row * width + x] === background) continue
        left = Math.min(x, left)
        right = Math.max(x + 1, right)
        top = Math.min(row, top)
        bottom = row + 1
      }
    }
    if (!bottom) return region
    left = Math.max(0, left - 16)
    right = Math.min(width, right + 16)
    top = Math.max(0, top - 16)
    bottom = Math.min(rows, bottom + 16)
    if ((right - left) * (bottom - top) > area * 0.85) return region
    // Stay inside each boundary pixel. pixelBounds rounds outwards and
    // floating point error at an exact integer could add a neighbour.
    return {
      x: (left + 0.25) / width,
      y: (y + top + 0.25) / height,
      width: (right - left - 0.5) / width,
      height: (bottom - top - 0.5) / height,
    }
  } catch {
    // A blocked canvas readback must not prevent the normal worker path.
    return region
  } finally {
    canvas.width = canvas.height = 0
  }
}

// Keep both original boxes on the answer. A model receives an aligned
// heading and the selected row, never the intervening payments. Compound
// crops are scoped to one call and release their object URLs on all paths.
async function compound(
  image: HTMLImageElement,
  header: Region,
  region: Region,
  signal: AbortSignal,
) {
  const { naturalWidth: w, naturalHeight: h } = image
  const top = Math.floor(header.y * h),
    bottom = Math.ceil((header.y + header.height) * h)
  const y = Math.floor(region.y * h),
    end = Math.ceil((region.y + region.height) * h)
  if (
    header.x !== 0 ||
    region.x !== 0 ||
    header.width !== 1 ||
    region.width !== 1 ||
    top < 0 ||
    top >= bottom ||
    bottom > y + 1 ||
    end > h ||
    end <= y ||
    w * (bottom - top + end - y) > 8_000_000
  )
    throw Error('crop')
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = bottom - top + end - y
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('crop')
  try {
    ctx.drawImage(image, 0, top, w, bottom - top, 0, 0, w, bottom - top)
    ctx.drawImage(image, 0, y, w, end - y, 0, bottom - top, w, end - y)
    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('crop')))),
    )
    signal.throwIfAborted()
    const url = URL.createObjectURL(png)
    try {
      const joined = new Image()
      joined.src = url
      await joined.decode()
      signal.throwIfAborted()
      return joined
    } finally {
      URL.revokeObjectURL(url)
    }
  } finally {
    canvas.width = canvas.height = 0
  }
}

export class LocalCase {
  private jobs = new AbortController()
  private urls = new Set<string>()
  private cache = new Map<string, Response>()
  private model = new VisionSession()
  private serial = 0
  get mobile() {
    return this.model.mobile
  }
  useEngine(mobile: boolean) {
    if (this.model.mobile === mobile) return
    this.release()
    this.model = new VisionSession(mobile)
  }
  next() {
    return 'd' + this.serial++
  }
  cancel() {
    this.jobs.abort()
    this.jobs = new AbortController()
  }
  start() {
    this.cancel()
    return this.jobs.signal
  }
  invalidate() {
    this.cancel()
    this.cache.clear()
  }
  release() {
    this.invalidate()
    this.model.dispose()
  }
  forget(doc: Evidence) {
    if (this.urls.delete(doc.url)) URL.revokeObjectURL(doc.url)
  }
  clear() {
    this.release()
    this.urls.forEach((url) => URL.revokeObjectURL(url))
    this.urls.clear()
  }
  async incoming(f: File, existing: Evidence[], signal: AbortSignal): Promise<Evidence> {
    if (existing.length >= maxDocs || existing.reduce((n, d) => n + d.size, 0) + f.size > maxBytes)
      throw Error('limit')
    await validateScreenshot(f)
    signal.throwIfAborted()
    const id = this.next()
    const digest = crypto.subtle
      ? Array.from(
          new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())),
          (n) => n.toString(16).padStart(2, '0'),
        ).join('')
      : id
    signal.throwIfAborted()
    const url = URL.createObjectURL(f)
    this.urls.add(url)
    return {
      id,
      url,
      digest,
      size: f.size,
      read: manual,
      identical: existing.some((d) => d.digest === digest),
    }
  }
  private async cached<T extends Response>(
    key: string,
    signal: AbortSignal,
    request: () => Promise<T>,
    progress: Progress,
    force = false,
  ) {
    const found = this.cache.get(key)
    if (!force && found) {
      progress('Reusing this local read')
      return found as T
    }
    const result = await request()
    signal.throwIfAborted()
    if (this.cache.size >= 48) this.cache.delete(this.cache.keys().next().value!)
    if (typeof result === 'string' ? result.trim() : result.text.trim()) this.cache.set(key, result)
    return result
  }
  async read(
    doc: Evidence,
    options: Options,
    signal: AbortSignal,
    progress: Progress,
    partial: (doc: Evidence) => void,
  ): Promise<Evidence> {
    signal.throwIfAborted()
    const { mode, force, focusOnly } = options
    if (offline || mode === 'manual') return { ...doc, read: manual, ready: true }
    // A settled page needs neither another decode nor a model worker.
    let original: HTMLImageElement | undefined
    const pixels = async () => {
      if (!original) {
        original = new Image()
        original.src = doc.url
        await original.decode()
      }
      signal.throwIfAborted()
      return original
    }
    const version = this.mobile ? engines.mobile : engines.desktop
    const stats =
      mode === 'assisted' || focusOnly ? structuredClone(doc.stats ?? emptyStats()) : emptyStats()
    const fresh = {
      ...doc,
      saved: false,
      error: undefined,
      ready: true,
      stats,
      previous: undefined,
      fullCached: undefined,
      ocrCached: mode === 'assisted' ? doc.ocrCached : undefined,
    }
    const full = async (prompt: string, region?: Region, header?: Region) => {
      const compactStatus =
        this.mobile && !focusOnly && !!region && !header && prompt === questions.status
      const key = JSON.stringify([
        doc.digest,
        region,
        header,
        region ? rowVersion : promptVersion,
        prompt,
        version,
        this.mobile ? 'wasm-gguf' : 'webgpu-f16',
        this.model.compact,
        compactStatus ? 'status-solid-borders-v1' : 'bitmap-v1',
      ])
      const cached = !force && this.cache.has(key)
      if (!cached && !this.mobile) {
        const message = await compatibility()
        signal.throwIfAborted()
        if (!message.startsWith('WebGPU checks passed')) throw Error('gpu')
      }
      const start = performance.now()
      if (cached) stats.hits++
      else stats.calls++
      try {
        const raw = await this.cached(
          key,
          signal,
          async () => {
            const image = await pixels()
            if (!header || !region) {
              const bounds = compactStatus && region ? statusPixels(image, region) : region
              return this.model.run(image, prompt, signal, progress, bounds)
            }
            const joined = await compound(image, header, region, signal)
            try {
              return await this.model.run(joined, prompt, signal, progress, {
                x: 0,
                y: 0,
                width: 1,
                height: 1,
              })
            } finally {
              joined.removeAttribute('src')
            }
          },
          progress,
          force,
        )
        return {
          raw,
          cached,
          prompt,
          version: version + ' ' + rowVersion,
          elapsedMs: Math.round(performance.now() - start),
        }
      } finally {
        if (!cached) stats.modelMs += Math.round(performance.now() - start)
      }
    }
    if (!focusOnly && mode === 'ocr') {
      const start = performance.now()
      const key = doc.digest + '-tesseract7-words-masks-cells-3'
      const cached = !force && this.cache.has(key)
      const scan = await this.cached(
        key,
        signal,
        async () => {
          const image = await pixels()
          const result = await scanText(image, signal, progress)
          signal.throwIfAborted()
          return {
            ...result,
            maskedLines: checkMasks(image, result.lines),
            cells: await checkCells(image, result.lines, signal, progress),
            rupeeLines: await checkCurrency(image, result, signal, progress),
          }
        },
        progress,
        force,
      )
      stats.ocrMs = Math.round(performance.now() - start)
      signal.throwIfAborted()
      if (!scan.text && doc.read.raw) throw Error('empty')
      const read: Reading = {
        raw: scan.text,
        lines: scan.lines,
        rupeeLines: scan.rupeeLines,
        cells: scan.cells,
        maskedLines: scan.maskedLines,
        source: 'ocr',
        version: 'Tesseract 7',
      }
      return {
        ...fresh,
        read,
        ocrCached: cached,
        error: !scan.text
          ? 'No readable text. Add a clearer screenshot or enter the fields.'
          : undefined,
      }
    }
    let read = { ...doc.read, incomplete: focusOnly ? doc.read.incomplete : undefined } as Reading
    try {
      if (!focusOnly && mode === 'vision') {
        const { raw, cached } = await full(transcript)
        return {
          ...fresh,
          read: { ...manual, vision: raw, source: mode, version },
          fullCached: cached,
        }
      }
      const rows = extractReading(doc.id, read)
      if (focusOnly) {
        const area = options.region
        const selected = rows.find((r) => r.identity === options.identity)
        const direct =
          area && selected && read.raw && bound(selected, rows, area)
            ? plan(rows, read).find((a) => a.identity === selected.identity)
            : undefined
        const header =
          direct && JSON.stringify(area) === JSON.stringify(direct.region)
            ? direct.header
            : undefined
        const answer = await full(
          direct ? questions[direct.kind] : area ? targeted : inspect,
          area,
          header,
        )
        if (direct && area) {
          read = {
            ...read,
            source: 'assisted',
            version,
            visual: [
              ...(read.visual ?? []),
              { ...answer, region: area, header, identity: direct.identity, kind: direct.kind },
            ],
          }
        }
        return {
          ...doc,
          stats,
          read: { ...read, region: area, focus: answer.raw },
          error: undefined,
          ready: true,
        }
      }
      if (!options.routes) throw Error('Missing visual plan')
      stats.routes = options.routes.map((route) => ({
        ...route,
        state: route.priority ? 'queued' : 'skipped',
      }))
      for (const route of [...stats.routes].sort((a, b) => b.priority - a.priority)) {
        if (!route.priority || !route.region) continue
        const { region, header, identity, kind } = route
        progress('Checking ' + kind + ' on the original row')
        const answer = await full(questions[kind], region, header)
        signal.throwIfAborted()
        route.state = answer.cached ? 'cached' : 'fresh'
        read = {
          ...read,
          source: 'assisted',
          version,
          visual: [...(read.visual ?? []), { ...answer, region, header, identity, kind }],
        }
        partial({ ...fresh, stats: structuredClone(stats), read })
      }
      return { ...fresh, read }
    } catch (err) {
      signal.throwIfAborted()
      const error =
        err instanceof Error && err.message === 'gpu'
          ? 'WebGPU is unavailable. Use OCR only or enter the fields.'
          : 'Reader unavailable or interrupted. Retry or use OCR only.'
      const queued = stats.routes.filter((r) => r.state === 'queued')
      for (const [i, r] of queued.entries()) {
        r.state = i ? 'skipped' : 'failed'
        if (i) r.reason = 'Reader interrupted'
      }
      return {
        ...doc,
        stats,
        read: { ...read, incomplete: 'Read interrupted. Retry this page before matching.' },
        error,
      }
    }
  }
}

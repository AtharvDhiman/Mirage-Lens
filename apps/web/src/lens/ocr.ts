import { createWorker, OEM, PSM, type Line } from 'tesseract.js'
import { prepareOcrPixels } from './ocrPixels'

const base = new URL('./reader/', document.baseURI).href
export type Region = { x: number; y: number; width: number; height: number }
export type TextLine = {
  text: string
  box: Region
  confidence: number
  words?: { text: string; box: Region; confidence: number }[]
  amounts?: { text: string; box: Region }[]
}
type TextScan = { text: string; lines: TextLine[] }
type Progress = (message: string) => void

// Work from the displayed pixels, flatten transparency against the preview and
// remove faint grid lines. Cap the temporary bitmap on small-memory devices.
function forText(image: HTMLImageElement, adaptive: boolean, reuse?: HTMLCanvasElement) {
  const canvas = reuse ?? document.createElement('canvas')
  const { naturalWidth: w, naturalHeight: h } = image
  if (!w || !h) throw Error('Invalid screenshot.')
  const scale =
    Math.min(2.5, 2048 / Math.max(w, h), Math.sqrt(2_500_000 / (w * h))) * (reuse ? 0.8 : 1)
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw Error()
  ctx.fillStyle = '#121214'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
  prepareOcrPixels(frame.data, canvas.width, scale, adaptive)
  ctx.putImageData(frame, 0, 0)
  return canvas
}

// Strong labels can hide a weak number in Tesseract's row average.
function numberConfidence(line: Line) {
  let score: number | undefined
  for (const word of line.words ?? [])
    if (/\d|^[$€£₹¥%+−-]$/.test(word.text))
      score = Math.min(score ?? 100, Math.max(0, word.confidence || 0))
  return score
}

// Keep only complete, separate amount words on a shared row. Never infer
// a digit's position from the length of the text or split off its sign.
function amountBoxes(line: Line, text: string, canvas: HTMLCanvasElement) {
  if (!line.words || line.words.map((w) => w.text).join(' ') !== text) return
  const values = line.words.filter((w) => /[\d$€£₹¥%+−-]/.test(w.text))
  if (values.length < 2) return
  const amounts = []
  let right = line.bbox.x0
  for (const word of values) {
    if (!/^[+−-]?[$€£₹¥]?\d+(?:,\d{3})*(?:\.\d+)?%?$/.test(word.text) || !word.bbox) return
    const { x0, x1, y0, y1 } = word.bbox
    if (
      !(
        x0 >= right &&
        x1 > x0 &&
        x1 <= line.bbox.x1 &&
        y0 >= line.bbox.y0 &&
        y1 > y0 &&
        y1 <= line.bbox.y1 &&
        x0 >= 0 &&
        y0 >= 0 &&
        x1 <= canvas.width &&
        y1 <= canvas.height
      )
    )
      return
    right = x1
    amounts.push({
      text: word.text,
      box: {
        x: x0 / canvas.width,
        y: y0 / canvas.height,
        width: (x1 - x0) / canvas.width,
        height: (y1 - y0) / canvas.height,
      },
    })
  }
  return amounts
}

const cancelled = 'Analysis cancelled.'
const startupFailure =
  'Text reader could not initialize. Try a smaller image or enter the figures manually.'
const timedOut = 'Analysis timed out. Try a smaller crop or enter the figures manually.'

function validSize(image: HTMLImageElement) {
  const { naturalWidth: w, naturalHeight: h } = image
  return w > 0 && h > 0 && w * h <= 8_000_000
}

// Crop at native resolution before downsampling. A small label on a large
// screenshot should get its own image budget. Never send the source URL.
function pixelBounds(image: HTMLImageElement, region: Region): [number, number, number, number] {
  const { naturalWidth: w, naturalHeight: h } = image
  const { x, y, width, height } = region
  const left = Math.floor(Math.max(0, x) * w)
  const top = Math.floor(Math.max(0, y) * h)
  const right = Math.ceil(Math.min(1, x + width) * w)
  const bottom = Math.ceil(Math.min(1, y + height) * h)
  if (
    ![x, y, width, height].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    left >= right ||
    top >= bottom
  )
    throw Error('Select a region inside the screenshot.')
  return [left, top, right - left, bottom - top]
}

// Freeze the engine at session creation. Resizing or attaching a keyboard must
// never change the download a user was shown, or relabel an earlier reading.
export function mobileVision() {
  if (typeof navigator === 'undefined') return false
  const client = navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  return (
    client.userAgentData?.mobile === true ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(client.userAgent ?? '') ||
    (client.platform === 'MacIntel' && client.maxTouchPoints > 1)
  )
}

// Each investigator owns one lazy worker. It keeps only the model between
// questions. A cancelled GPU operation must stop before a new one can start.
export class VisionSession {
  readonly mobile: boolean
  constructor(useCpu = mobileVision()) {
    this.mobile = useCpu
  }
  get label() {
    return this.mobile ? 'VisionPsy2 · Live 490M' : 'VisionPsy2 · Live 850M'
  }
  // Limit the AI copy only. Original pixels, independent OCR and saved
  // evidence stay full size, and the caller can opt back into full resolution.
  compact =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse) and (max-width: 900px)').matches

  get ready() {
    return !!this.worker && !this.cancel
  }
  private worker?: Worker
  private cancel?: () => void

  dispose() {
    this.cancel?.()
    const worker = this.worker
    if (!worker) return
    this.worker = undefined
    // When idle, let ONNX release the model before the worker exits.
    const timer = window.setTimeout(shutdown, 2000)
    function shutdown() {
      window.clearTimeout(timer)
      worker?.terminate()
    }
    worker.onmessage = worker.onerror = worker.onmessageerror = shutdown
    try {
      worker.postMessage({ type: 'dispose' })
    } catch {
      shutdown()
    }
  }

  run(
    image: HTMLImageElement,
    prompt: string,
    signal: AbortSignal,
    progress: Progress,
    region?: Region,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(Error(cancelled))
      if (this.cancel) return reject(Error('Wait for the current reading to finish.'))
      if (prompt.length > 2048) return reject(Error('Please shorten your question.'))
      if (!validSize(image)) return reject(Error('Choose a readable image up to 8 megapixels.'))
      const bounds = region && pixelBounds(image, region)

      const filename = this.mobile ? 'vision-worker-mobile.mjs' : 'vision-worker.mjs'
      const worker = (this.worker ??= new Worker(base + filename, { type: 'module' }))
      let screen: WakeLockSentinel | undefined
      const finish = (text?: string, error?: string) => {
        if (this.cancel !== cancel) return
        this.cancel = undefined
        void screen?.release().catch(() => {})
        window.clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        worker.onmessage = worker.onerror = worker.onmessageerror = null
        if (text !== undefined) resolve(text.trim().slice(0, 15999))
        else {
          // Hard termination interrupts downloads, unresponsive GPU work and
          // discarded replies. A subsequent run gets a clean worker.
          worker.terminate()
          this.worker = undefined
          reject(Error(error || 'VisionPsy2 could not read this screenshot. Try a closer crop.'))
        }
      }
      const cancel = () => finish(undefined, cancelled)
      this.cancel = cancel
      // A sleeping phone may suspend a long inference. Hold the screen only
      // for an explicit live read, then release on stop, failure or success.
      if (this.mobile && document.visibilityState === 'visible' && navigator.wakeLock) {
        void navigator.wakeLock
          .request('screen')
          .then((lock) => {
            if (this.cancel === cancel) screen = lock
            else void lock.release().catch(() => {})
          })
          .catch(() => {})
      }
      // Large downloads on Wi-Fi may outlive a fixed ten-minute timer.
      // Extend only for a new progress event and always cap the lifetime.
      const started = Date.now()
      let lastProgress = ''
      const schedule = () =>
        window.setTimeout(
          () => finish(undefined, timedOut),
          Math.max(0, Math.min(600000, 1800000 - (Date.now() - started))),
        )
      let timer = schedule()
      signal.addEventListener('abort', cancel, { once: true })
      worker.onerror = worker.onmessageerror = () =>
        finish(undefined, 'VisionPsy2 is unavailable in this browser.')
      worker.onmessage = ({ data }) => {
        if (this.cancel !== cancel) return
        if (data?.type === 'progress' && typeof data.message === 'string') {
          if (data.message !== lastProgress) {
            lastProgress = data.message
            window.clearTimeout(timer)
            timer = schedule()
          }
          progress(data.message)
        } else if (data?.type === 'done' && typeof data.raw === 'string' && data.raw.trim())
          finish(data.raw)
        else finish(undefined, data?.type === 'error' ? data.message : undefined)
      }
      const start = async () => {
        const width = bounds?.[2] ?? image.naturalWidth
        const height = bounds?.[3] ?? image.naturalHeight
        // Crops already contain just the selected evidence. Keep them at
        // native resolution rather than discarding tiny fractional digits.
        const factor =
          this.mobile && !bounds
            ? Math.min(1, 1024 / Math.max(width, height), Math.sqrt(640000 / (width * height)))
            : this.compact && !bounds
              ? Math.min(1, 480 / Math.max(width, height), Math.sqrt(96000 / (width * height)))
              : 1
        const bitmap = await (bounds
          ? createImageBitmap(image, ...bounds)
          : factor < 1
            ? createImageBitmap(image, {
                resizeWidth: Math.max(1, Math.round(width * factor)),
                resizeHeight: Math.max(1, Math.round(height * factor)),
                resizeQuality: 'high',
              })
            : createImageBitmap(image))
        if (this.cancel !== cancel) return bitmap.close()
        try {
          worker.postMessage({ bitmap, prompt: prompt.trim(), cropped: !!region }, [bitmap])
        } catch {
          bitmap.close()
          finish()
        }
      }
      start().catch(() =>
        finish(undefined, 'Select a readable image or crop inside the screenshot.'),
      )
    })
  }
}

// Encoding a canvas can outlive an abort or the first attempt's deadline.
// Finish both async steps here so a terminated worker never receives a late job.
async function encodePng(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('Could not encode this screenshot.')
  // The browser reader accepts Uint8Array. Its declaration names only the
  // Node subtype Buffer for byte input. No Node polyfill is needed at runtime.
  return new Uint8Array(await blob.arrayBuffer()) as Buffer
}

function recognize(
  image: HTMLImageElement,
  signal: AbortSignal,
  progress: Progress,
  locations: boolean,
  deadlineMs = 75000,
  compatibility = false,
): Promise<TextScan> {
  return new Promise((resolve, reject) => {
    let stop = () => {}
    let ended = false
    let fallback: TextScan | undefined
    const finish = (result?: TextScan, message?: string) => {
      if (ended) return
      ended = true
      window.clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      stop()
      if (result) resolve(result)
      else
        reject(
          Error(
            message || 'The reader could not start. Check your connection or try another image.',
          ),
        )
    }
    const cancel = () => finish(undefined, cancelled)
    const timer = window.setTimeout(() => finish(fallback, timedOut), deadlineMs)
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) return cancel()
    if (!validSize(image)) return finish(undefined, 'Choose a readable image up to 8 megapixels.')
    async function run() {
      const folder = base.slice(0, -1)
      let initializing = true
      const worker = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: base + 'worker.min.js',
        workerBlobURL: false,
        corePath: compatibility ? folder + '/tesseract-core-lstm.wasm.js' : folder,
        langPath: folder,
        cacheMethod: 'none',
        errorHandler: (reason) => {
          // A WebKit WASM startup trap can reject the initialize job while
          // the library's worker promise remains pending. No page was read.
          const trapped = initializing && /out of bounds memory access/i.test(String(reason))
          finish(fallback, trapped ? startupFailure : undefined)
        },
        logger: ({ status, progress: value }) => {
          if (!ended && status === 'recognizing text')
            progress('Reading English text · ' + Math.round(value * 100) + '%')
        },
      })
      initializing = false
      stop = () => {
        void worker.terminate()
      }
      if (ended) return stop()
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
      if (ended) return
      const canvas = forText(image, locations)
      const bytes = await encodePng(canvas)
      if (ended) return
      const { data } = await worker.recognize(bytes, {}, { text: true, blocks: locations })
      if (ended) return
      if (!locations) return finish({ text: data.text.trim().slice(0, 15999), lines: [] })
      // Build the transcript from the same lines used for highlights, so
      // paragraph separators and blank OCR rows can never shift their index.
      const lines: TextLine[] = []
      const weak = new Map<TextLine, number>()
      const unit = (n: number) => Math.max(0, Math.min(1, n))
      for (const block of data.blocks ?? [])
        for (const paragraph of block.paragraphs)
          for (const line of paragraph.lines) {
            const { x0, x1, y0, y1 } = line.bbox
            const x = unit(x0 / canvas.width),
              y = unit(y0 / canvas.height)
            const width = unit(x1 / canvas.width) - x,
              height = unit(y1 / canvas.height) - y
            if (!(width > 0 && height > 0)) continue
            const confidence = Math.max(0, Math.min(100, line.confidence || 0))
            for (const value of line.text.split(/\r?\n/)) {
              const text = value.trim()
              if (!text) continue
              const row: TextLine = { text, box: { x, y, width, height }, confidence }
              if (
                line.words?.length &&
                line.words.length <= 128 &&
                line.words.map((w) => w.text).join(' ') === text
              ) {
                const words = line.words.flatMap((w) => {
                  if (!w.bbox) return []
                  const { x0, y0, x1, y1 } = w.bbox
                  if (
                    !(
                      x1 > x0 &&
                      x0 >= 0 &&
                      y1 > y0 &&
                      y0 >= 0 &&
                      x1 <= canvas.width &&
                      y1 <= canvas.height
                    )
                  )
                    return []
                  return [
                    {
                      text: w.text,
                      confidence: Math.max(0, Math.min(100, w.confidence || 0)),
                      box: {
                        x: x0 / canvas.width,
                        y: y0 / canvas.height,
                        width: (x1 - x0) / canvas.width,
                        height: (y1 - y0) / canvas.height,
                      },
                    },
                  ]
                })
                if (words.length === line.words.length) row.words = words
              }
              const amounts = amountBoxes(line, text, canvas)
              if (amounts) row.amounts = amounts
              const score = numberConfidence(line)
              if (confidence >= 65 && score !== undefined && score < 65) {
                weak.set(row, confidence)
                row.confidence = score
              }
              lines.push(row)
            }
          }
      // If Tesseract has no valid layout, keep the transcript available for
      // manual review without inventing any evidence coordinates.
      const scan = {
        text: lines.length
          ? lines.map((line) => line.text).join('\n')
          : data.text.trim().slice(0, 15999),
        lines,
      }
      // Recheck only a weak number masked by a confident row. One smaller
      // raster of the same image reuses the canvas and worker. Never replace
      // text, coordinates or a low row score with a second guess.
      if (weak.size && lines.length <= 80) {
        fallback = scan
        progress('Rechecking unclear figures')
        if (ended) return
        const next = await encodePng(forText(image, true, canvas))
        if (ended) return
        const repeat = await worker.recognize(next, {}, { blocks: true })
        if (ended) return
        const rows = repeat.data.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
        if (
          rows?.length === lines.length &&
          rows.every((r, i) => r.text.trim() === lines[i].text)
        ) {
          for (const [i, row] of lines.entries()) {
            const first = weak.get(row)
            const second = rows[i]
            const score = numberConfidence(second) ?? 0
            if (first && second.confidence >= 65 && score >= 65)
              row.confidence = Math.min(first, second.confidence, score)
          }
        }
      }
      finish(scan)
    }
    run().catch(() => finish(fallback))
  })
}

export async function scanText(
  image: HTMLImageElement,
  signal: AbortSignal,
  progress: Progress,
): Promise<TextScan> {
  // Restart a stalled OCR worker once within the original 75-second budget.
  // Never retry cancellations or replace an existing low-confidence reading.
  const deadline = Date.now() + 75000
  try {
    return await recognize(image, signal, progress, true, 15000)
  } catch (error) {
    if (
      signal.aborted ||
      !(error instanceof Error) ||
      ![timedOut, startupFailure].includes(error.message)
    )
      throw error
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw error
    progress('Restarting the text reader in compatibility mode')
    return recognize(image, signal, progress, true, Math.min(60000, remaining), true)
  }
}

export async function browserRead(
  image: HTMLImageElement,
  vision: boolean,
  signal: AbortSignal,
  progress: Progress,
) {
  if (!vision) return (await recognize(image, signal, progress, false)).text
  const session = new VisionSession()
  try {
    // No question selects the original scorecard JSON prompt.
    return await session.run(image, '', signal, progress)
  } finally {
    session.dispose()
  }
}

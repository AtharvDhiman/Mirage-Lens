import { validateScreenshot } from '../file'
import { scanText, VisionSession, type Region } from '../ocr'
import { compatibility } from '../ReaderBar'
import { engines, promptVersion, targeted, transcript, inspect } from './prompts'
import { checkCurrency, extractReading, type Reading } from './currency'
import { needsVision, cropFor } from './parse'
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
type Options = { mode: Source; region?: Region; force?: boolean; focusOnly?: boolean }
type Progress = (message: string) => void
type Scan = Awaited<ReturnType<typeof scanText>> & Pick<Reading, 'rupeeLines'>
type Response = Scan | string

export class LocalCase {
  private jobs = new AbortController()
  private urls = new Set<string>()
  private cache = new Map<string, Response>()
  private model = new VisionSession()
  private serial = 0
  get mobile() {
    return this.model.mobile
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
  ) {
    signal.throwIfAborted()
    const { mode, force, focusOnly } = options
    if (offline || mode === 'manual') return { ...doc, read: manual, ready: true }
    const image = new Image()
    image.src = doc.url
    await image.decode()
    signal.throwIfAborted()
    const version = this.mobile ? engines.mobile : engines.desktop
    const full = (prompt: string, region?: Region) => {
      const key = JSON.stringify([
        doc.digest,
        region,
        promptVersion,
        prompt,
        version,
        this.model.compact,
      ])
      return this.cached(
        key,
        signal,
        () => this.model.run(image, prompt, signal, progress, region),
        progress,
        force,
      )
    }
    const fresh = { ...doc, saved: false, error: undefined, ready: true }
    let read: Reading = { ...manual }
    if (!focusOnly && mode !== 'vision') {
      const scan = await this.cached(
        doc.digest + '-tesseract7',
        signal,
        async () => {
          const result = await scanText(image, signal, progress)
          signal.throwIfAborted()
          return { ...result, rupeeLines: await checkCurrency(image, result, signal, progress) }
        },
        progress,
        force,
      )
      signal.throwIfAborted()
      read = {
        raw: scan.text,
        lines: scan.lines,
        rupeeLines: scan.rupeeLines,
        source: 'ocr',
        version: 'Tesseract 7',
      }
      const done = {
        ...fresh,
        read,
        error: !scan.text
          ? 'No readable text. Add a clearer screenshot or enter the fields.'
          : undefined,
      }
      partial(done)
      if (mode === 'ocr' || (!force && !needsVision(extractReading(doc.id, read)))) return done
    }
    if (!this.mobile) {
      const message = await compatibility()
      signal.throwIfAborted()
      if (!message.startsWith('WebGPU checks passed')) throw Error('gpu')
    }
    if (focusOnly) {
      const focus = await full(options.region ? targeted : inspect, options.region)
      return {
        ...doc,
        read: { ...doc.read, region: options.region, focus },
        error: undefined,
        ready: true,
      }
    }
    read = { ...read, vision: await full(transcript), version, source: mode }
    signal.throwIfAborted()
    if (mode === 'assisted') {
      const disputed = extractReading(doc.id, read).find((r) =>
        r.disputed.some((k) => k === 'status' || k === 'amount'),
      )
      const region = disputed && cropFor(disputed)
      if (region) {
        partial({ ...fresh, read })
        try {
          read = { ...read, region, focus: await full(targeted, region) }
        } catch {
          signal.throwIfAborted()
          return {
            ...fresh,
            read,
            error: 'The close-up failed. Both original readings remain available.',
          }
        }
      }
    }
    return { ...fresh, read }
  }
}

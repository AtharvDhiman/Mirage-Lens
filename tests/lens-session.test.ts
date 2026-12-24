import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { createWorker } = vi.hoisted(() => ({ createWorker: vi.fn() }))
vi.mock('tesseract.js', () => ({ createWorker, OEM: { LSTM_ONLY: 1 }, PSM: { SINGLE_BLOCK: 6 } }))

// Browser primitives are replaced here so no test opens a network connection
// or allocates a GPU. These checks exercise the actual session state machine.
class TestWorker {
  onmessage?: (event: { data: unknown }) => void
  onerror?: () => void
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor(public url: string) {
    workers.push(this)
  }
  send(data: unknown) {
    this.onmessage?.({ data })
  }
}

const workers: TestWorker[] = []
const image = {
  naturalWidth: 1000,
  naturalHeight: 500,
  src: 'blob:private-file',
} as HTMLImageElement
const base = 'https://test.invalid/Mirage-Lens/'
const progress = vi.fn()
const bitmap = { close: vi.fn() }
const decode = vi.fn()
let api: typeof import('../apps/web/src/lens/ocr')
let request: AbortController

beforeEach(async () => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  request = new AbortController()
  workers.length = 0
  decode.mockResolvedValue(bitmap)
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', {
    baseURI: base,
    createElement: () => ({
      toBlob: (done: BlobCallback) => done(new Blob(['png'])),
      getContext: () => ({
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        putImageData: vi.fn(),
        getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      }),
    }),
  })
  vi.stubGlobal('createImageBitmap', decode)
  vi.stubGlobal('Worker', TestWorker)
  api = await import('../apps/web/src/lens/ocr')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('VisionPsy2 session', () => {
  it('uses the local 490M reader on Android even with a wide screen, releasing the display on completion', async () => {
    const release = vi.fn(async () => {})
    const keepAwake = vi.fn(async () => ({ release }))
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      wakeLock: { request: keepAwake },
    })
    Object.assign(document, { visibilityState: 'visible' })
    const session = new api.VisionSession()
    expect(session.label).toContain('490M')
    const pending = session.run(image, 'read', request.signal, progress)
    await Promise.resolve()
    expect(workers[0].url).toBe(base + 'reader/vision-worker-mobile.mjs')
    expect(keepAwake).toHaveBeenCalledWith('screen')
    workers[0].send({ type: 'done', raw: 'Phone' })
    await expect(pending).resolves.toBe('Phone')
    expect(release).toHaveBeenCalledOnce()
  })

  it('handles iPad desktop user agents and a wake lock arriving after cancellation', async () => {
    const release = vi.fn(async () => {})
    vi.stubGlobal('navigator', {
      platform: 'MacIntel',
      maxTouchPoints: 5,
      wakeLock: { request: async () => ({ release }) },
    })
    Object.assign(document, { visibilityState: 'visible' })
    const session = new api.VisionSession()
    expect(session.mobile).toBe(true)
    const pending = session.run(image, 'read', request.signal, progress)
    request.abort()
    await expect(pending).rejects.toThrow('cancelled')
    expect(release).toHaveBeenCalledOnce()
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    expect(session.ready).toBe(false)
  })

  it('reuses a warm worker and transfers only the selected pixels and current question', async () => {
    const session = new api.VisionSession()
    expect(workers).toHaveLength(0)
    const first = session.run(image, ' Inspect total ', request.signal, progress)
    await Promise.resolve()
    const worker = workers[0]
    expect(worker.url).toBe(base + 'reader/vision-worker.mjs')
    expect(worker.postMessage).toHaveBeenCalledWith(
      { bitmap, prompt: 'Inspect total', cropped: false },
      [bitmap],
    )
    worker.send({ type: 'progress', message: 'Reading' })
    expect(progress).toHaveBeenCalledWith('Reading')
    await expect(session.run(image, 'second', request.signal, progress)).rejects.toThrow('Wait')
    worker.send({ type: 'done', raw: ' $19.80 ' })
    await expect(first).resolves.toBe('$19.80')
    const next = session.run(image, 'Tax?', request.signal, progress, {
      x: 0.15,
      y: 0.8,
      width: 0.95,
      height: 0.01,
    })
    await Promise.resolve()
    expect(workers).toHaveLength(1)
    expect(decode).toHaveBeenLastCalledWith(image, 150, 400, 850, 5)
    expect(worker.postMessage).toHaveBeenLastCalledWith({ bitmap, prompt: 'Tax?', cropped: true }, [
      bitmap,
    ])
    worker.send({ type: 'done', raw: 'unknown' })
    await expect(next).resolves.toBe('unknown')
    session.dispose()
    session.dispose()
    expect(worker.postMessage).toHaveBeenLastCalledWith({ type: 'dispose' })
    worker.send({ type: 'disposed' })
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('rejects an invalid crop, an oversized image or prompt, and a pre-cancelled call before doing any work', async () => {
    const session = new api.VisionSession()
    for (const x of [NaN, 1, -3])
      await expect(
        session.run(image, 'field', request.signal, progress, {
          x,
          y: 0.1,
          width: 0.9,
          height: 0.1,
        }),
      ).rejects.toThrow('region')
    const huge = { naturalWidth: 4001, naturalHeight: 2000 } as HTMLImageElement
    await expect(session.run(huge, 'field', request.signal, progress)).rejects.toThrow('megapixels')
    await expect(session.run(image, 'q'.repeat(2049), request.signal, progress)).rejects.toThrow(
      'shorten',
    )
    request.abort()
    await expect(session.run(image, 'field', request.signal, progress)).rejects.toThrow('cancelled')
    expect(workers).toHaveLength(0)
    expect(decode).not.toHaveBeenCalled()
  })
  it('discards a late decode after cancellation even when another question already started', async () => {
    let complete!: (value: typeof bitmap) => void
    decode.mockReturnValueOnce(
      new Promise<typeof bitmap>((resolve) => {
        complete = resolve
      }),
    )
    const session = new api.VisionSession()
    const cancelled = session.run(image, 'first', request.signal, progress)
    request.abort()
    await expect(cancelled).rejects.toThrow('cancelled')
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    const next = session.run(image, 'second', new AbortController().signal, progress)
    const late = { close: vi.fn() }
    complete(late)
    await Promise.resolve()
    expect(late.close).toHaveBeenCalledOnce()
    expect(workers[0].postMessage).not.toHaveBeenCalled()
    expect(workers[1].postMessage).toHaveBeenCalledOnce()
    session.dispose()
    await expect(next).rejects.toThrow('cancelled')
    expect(workers[1].terminate).toHaveBeenCalledOnce()
  })
  it('shrinks just the compact AI input and gives a progressing download time to finish', async () => {
    const session = new api.VisionSession()
    session.compact = true
    const first = session.run(image, 'read', request.signal, progress)
    await Promise.resolve()
    expect(decode).toHaveBeenCalledWith(image, {
      resizeWidth: 438,
      resizeHeight: 219,
      resizeQuality: 'high',
    })
    vi.advanceTimersByTime(550000)
    workers[0].send({ type: 'progress', message: 'Loading VisionPsy2 · 92%' })
    vi.advanceTimersByTime(120000)
    workers[0].send({ type: 'done', raw: 'Receipt' })
    await expect(first).resolves.toBe('Receipt')
    expect(vi.getTimerCount()).toBe(0)
  })
  it('terminates stalled operations and rejects a malformed worker response', async () => {
    const session = new api.VisionSession()
    const first = session.run(image, 'read', request.signal, progress)
    await Promise.resolve()
    vi.advanceTimersByTime(600000)
    await expect(first).rejects.toThrow('timed out')
    expect(workers[0].terminate).toHaveBeenCalledOnce()
    const second = session.run(image, 'read', request.signal, progress)
    await Promise.resolve()
    workers[1].send({ type: 'done', raw: {} })
    await expect(second).rejects.toThrow('could not read')
    expect(workers[1].terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('keeps the one-shot scoreboard protocol and times out an unresponsive disposal', async () => {
    const pending = api.browserRead(image, true, request.signal, progress)
    await Promise.resolve()
    expect(workers[0].postMessage).toHaveBeenCalledWith({ bitmap, prompt: '', cropped: false }, [
      bitmap,
    ])
    workers[0].send({ type: 'done', raw: '{"strategy":"Flash"}' })
    await expect(pending).resolves.toBe('{"strategy":"Flash"}')
    vi.advanceTimersByTime(2000)
    expect(workers[0].terminate).toHaveBeenCalledOnce()
  })
})

describe('Text scan', () => {
  it('ignores a late PNG after the deadline and submits only the replacement scan', async () => {
    let release: BlobCallback | undefined
    const canvas = document.createElement('canvas')
    vi.spyOn(canvas, 'toBlob').mockImplementationOnce((done) => {
      release = done
    })
    vi.spyOn(document, 'createElement').mockReturnValue(canvas)
    const first = { terminate: vi.fn(), setParameters: vi.fn(), recognize: vi.fn() }
    const replacement = {
      terminate: vi.fn(),
      setParameters: vi.fn(),
      recognize: vi.fn().mockResolvedValue({ data: { text: 'Replacement', blocks: [] } }),
    }
    createWorker.mockResolvedValueOnce(first).mockResolvedValueOnce(replacement)
    const pending = api.scanText(image, request.signal, progress)
    await vi.advanceTimersByTimeAsync(15001)
    await expect(pending).resolves.toMatchObject({ text: 'Replacement' })
    expect(first.terminate).toHaveBeenCalledOnce()
    expect(release).toBeDefined()
    release!(new Blob(['late']))
    await vi.advanceTimersByTimeAsync(1)
    expect(first.recognize).not.toHaveBeenCalled()
    expect(replacement.recognize).toHaveBeenCalledOnce()
    expect(replacement.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('uses site-relative OCR files and preserves alignment after blank and invalid lines', async () => {
    const line = {
      text: ' Tax $4.50 \n \nTotal $18.00 ',
      confidence: 103,
      bbox: { x0: 0, y0: 256, x1: 2048, y1: 512 },
    }
    const worker = {
      terminate: vi.fn(),
      setParameters: vi.fn(),
      recognize: vi.fn().mockResolvedValue({
        data: {
          text: 'Raw transcript',
          blocks: [
            {
              paragraphs: [
                { lines: [line, { ...line, bbox: { x0: 50, x1: 10, y0: 10, y1: 20 } }] },
              ],
            },
          ],
        },
      }),
    }
    createWorker.mockResolvedValue(worker)
    const result = await api.scanText(image, request.signal, progress)
    expect(createWorker).toHaveBeenCalledWith(
      'eng',
      1,
      expect.objectContaining({
        workerPath: base + 'reader/worker.min.js',
        corePath: base + 'reader',
        langPath: base + 'reader',
        cacheMethod: 'none',
      }),
    )
    expect(result.text).toBe('Tax $4.50\nTotal $18.00')
    expect(result.lines).toEqual(
      ['Tax $4.50', 'Total $18.00'].map((text) => ({
        text,
        confidence: 100,
        box: { x: 0, y: 0.25, width: 1, height: 0.25 },
      })),
    )
    expect(worker.terminate).toHaveBeenCalledOnce()
    await expect(api.browserRead(image, false, request.signal, progress)).resolves.toBe(
      'Raw transcript',
    )
    expect(worker.recognize).toHaveBeenLastCalledWith(
      expect.anything(),
      {},
      { text: true, blocks: false },
    )
    expect(worker.terminate).toHaveBeenCalledTimes(2)
  })
  it('uses the local scalar reader once when WebKit rejects engine initialization', async () => {
    const worker = {
      terminate: vi.fn(),
      setParameters: vi.fn(),
      recognize: vi
        .fn()
        .mockResolvedValue({ data: { text: 'Only the actual OCR result', blocks: [] } }),
    }
    createWorker
      .mockImplementationOnce((_language, _mode, options) => {
        options.errorHandler('RuntimeError: Out of bounds memory access')
        return new Promise(() => {})
      })
      .mockResolvedValueOnce(worker)
    await expect(api.scanText(image, request.signal, progress)).resolves.toMatchObject({
      text: 'Only the actual OCR result',
    })
    expect(createWorker).toHaveBeenCalledTimes(2)
    expect(createWorker.mock.calls[1][2].corePath).toBe(base + 'reader/tesseract-core-lstm.wasm.js')
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('holds after a second startup failure and never retries an arbitrary error', async () => {
    const trap = (
      _language: string,
      _mode: number,
      options: { errorHandler: (r: string) => void },
    ) => {
      options.errorHandler('RuntimeError: out of bounds memory access')
      return new Promise(() => {})
    }
    createWorker.mockImplementationOnce(trap).mockImplementationOnce(trap)
    await expect(api.scanText(image, request.signal, progress)).rejects.toThrow(
      'could not initialize',
    )
    expect(createWorker).toHaveBeenCalledTimes(2)
    createWorker.mockRejectedValueOnce(Error('Invalid image'))
    await expect(api.scanText(image, request.signal, progress)).rejects.toThrow('could not start')
    expect(createWorker).toHaveBeenCalledTimes(3)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('terminates an OCR worker that finished initializing after the task timed out', async () => {
    const worker = { terminate: vi.fn(), setParameters: vi.fn() }
    const pending = new Promise((resolve) => setTimeout(() => resolve(worker), 80000))
    createWorker.mockReturnValueOnce(pending)
    const scan = api.scanText(image, request.signal, progress)
    vi.advanceTimersByTime(75000)
    await expect(scan).rejects.toThrow('timed out')
    await vi.advanceTimersByTimeAsync(5000)
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(worker.setParameters).not.toHaveBeenCalled()
  })
})

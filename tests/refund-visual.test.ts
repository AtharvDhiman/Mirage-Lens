import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Evidence } from '../apps/web/src/lens/refund/session'
import { questions, type Route } from '../apps/web/src/lens/refund/routing'

vi.mock('../apps/web/src/lens/ReaderBar', () => ({
  compatibility: async () => 'WebGPU checks passed',
}))

const region = { x: 0, y: 0.25, width: 1, height: 0.25 }
const doc: Evidence = {
  id: 'd0',
  size: 100,
  url: 'blob:fixture',
  digest: 'fixture',
  read: { source: 'ocr', raw: 'Status:', version: 'fixture' },
}
const context = {
  drawImage: vi.fn(),
  getImageData: vi.fn(),
}
const canvas = { width: 0, height: 0, getContext: () => context }
const bitmap = vi.fn()
const events = vi.fn()
let work: import('../apps/web/src/lens/refund/session').LocalCase
let pixels: Uint8ClampedArray
beforeEach(async () => {
  vi.clearAllMocks()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('location', { protocol: 'https:' })
  vi.stubGlobal('navigator', { userAgent: 'Mobile' })
  vi.stubGlobal('document', { baseURI: 'https://test.invalid/', createElement: () => canvas })
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 840
      naturalHeight = 800
      decode = async () => {}
    },
  )
  vi.stubGlobal(
    'Worker',
    class {
      onmessage?: (e: { data: unknown }) => void
      terminate() {}
      postMessage(data: { type?: string }) {
        events(data)
        this.onmessage?.({
          data: data.type === 'dispose' ? { type: 'disposed' } : { type: 'done', raw: 'Pending' },
        })
      }
    },
  )
  bitmap.mockResolvedValue({ close: vi.fn() })
  vi.stubGlobal('createImageBitmap', bitmap)
  pixels = new Uint8ClampedArray(840 * 200 * 4).fill(255)
  // The first and last non-paper pixels. Both boundaries of the requested
  // row must survive normalisation and floating-point outward rounding.
  pixels[4 * 40] = 0
  pixels[4 * (840 * 199 + 339)] = 0
  context.getImageData.mockReturnValue({ data: pixels })
  const { LocalCase } = await import('../apps/web/src/lens/refund/session')
  work = new LocalCase()
})
afterEach(() => {
  work.clear()
  vi.unstubAllGlobals()
})

function read(kind: Route['kind'] = 'status', force = false) {
  const route: Route = { identity: 'row', kind, priority: 1, reason: 'unresolved', region }
  return work.read(
    doc,
    { mode: 'assisted', routes: [route], force },
    work.start(),
    vi.fn(),
    vi.fn(),
  )
}

test('490M removes only blank columns, keeps the source evidence and forces a real warm diagnostic', async () => {
  const first = await read()
  expect(context.drawImage).toHaveBeenCalledWith(
    expect.anything(),
    0,
    200,
    840,
    200,
    0,
    0,
    840,
    200,
  )
  expect(bitmap).toHaveBeenCalledWith(expect.anything(), 24, 200, 332, 200)
  expect(events).toHaveBeenCalledWith(
    expect.objectContaining({ cropped: true, prompt: questions.status }),
  )
  expect(first.read.visual?.[0]).toMatchObject({ raw: 'Pending', cached: false, region })
  expect(canvas).toMatchObject({ width: 0, height: 0 })
  expect((await read()).read.visual?.[0].cached).toBe(true)
  expect((await read('status', true)).read.visual?.[0].cached).toBe(false)
  expect(bitmap).toHaveBeenCalledTimes(2)
})

test('one off-white pixel at the far edge is evidence, even with an otherwise blank margin', async () => {
  pixels[4 * (840 * 104 + 806)] = 254
  await read()
  expect(bitmap).toHaveBeenCalledWith(expect.anything(), 0, 200, 840, 200)
})

test('a dark row preserves small glyphs at both edges, blank or transparent paper stays unchanged', async () => {
  for (let i = 0; i < pixels.length; i += 4) pixels.fill(20, i, i + 3)
  await read()
  expect(bitmap).toHaveBeenLastCalledWith(expect.anything(), 0, 200, 840, 200)
  pixels[4 * (840 * 30 + 123)] = 21
  pixels[4 * (840 * 130 + 520)] = 19
  await read('status', true)
  expect(bitmap).toHaveBeenLastCalledWith(expect.anything(), 107, 214, 430, 133)
  pixels[3] = 0
  await read('status', true)
  expect(bitmap).toHaveBeenLastCalledWith(expect.anything(), 0, 200, 840, 200)
})

test('a blocked canvas readback falls back to the original bounds without losing a model call', async () => {
  context.getImageData.mockImplementationOnce(() => {
    throw Error('readback unavailable')
  })
  expect((await read()).read.visual?.[0].raw).toBe('Pending')
  expect(bitmap).toHaveBeenCalledWith(expect.anything(), 0, 200, 840, 200)
  expect(canvas).toMatchObject({ width: 0, height: 0 })
})

test('reference questions remain native and switching engines releases the worker and cached reads', async () => {
  await read('posting')
  expect(context.drawImage).not.toHaveBeenCalled()
  expect(bitmap).toHaveBeenCalledWith(expect.anything(), 0, 200, 840, 200)
  work.useEngine(true)
  expect((await read('posting')).read.visual?.[0].cached).toBe(true)
  work.useEngine(false)
  expect(events).toHaveBeenCalledWith({ type: 'dispose' })
  expect(work.mobile).toBe(false)
  await read()
  expect(context.drawImage).not.toHaveBeenCalled()
  work.useEngine(true)
  expect((await read('posting')).read.visual?.[0].cached).toBe(false)
})

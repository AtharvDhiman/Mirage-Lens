// Single-threaded local reader. Keep the 850M study worker unchanged.
const revision = '6cf5815fe06c87445e4870523d0d27b4225416c9'
const root = 'https://huggingface.co/qvac/VisionPsy2-490M-GGUF/resolve/' + revision + '/'
const files = [
  ['VisionPsy2-490M-q4_k_m-imat.gguf', 244321248],
  ['mmproj-VisionPsy2-490M-q8.gguf', 113564288],
]
const total = files.reduce((sum, [, size]) => sum + size, 0)
const scoreboard =
  'Transcribe the scoreboard. Return only a JSON object with keys ' +
  'strategy (name), net (signed dollar amount including the sign), ' +
  'filled (integer), total (total followers as an integer). ' +
  'Use null for any hidden or unreadable value. Do not guess.'
const progress = (message) => self.postMessage({ type: 'progress', message })
const local = (name) => new URL(name, import.meta.url).href
const silence = () => {}
let model
let busy = false

// Only the pinned model files enter the cache. Stream into browser-backed
// Blobs sequentially so the JS heap never needs both full ArrayBuffers.
async function weights() {
  const cache = await self.caches?.open('mirage-visionpsy2-490m-' + revision).catch(() => null)
  const blobs = []
  let received = 0,
    last = -1
  function advance(n) {
    received += n
    const percent = Math.min(100, Math.floor((100 * received) / total))
    if (percent > last) {
      last = percent
      progress('Loading VisionPsy2-490M · ' + percent + '%')
    }
  }
  for (const [name, size] of files) {
    const url = root + name
    const hit = await cache?.match(url).catch(() => null)
    const previous = await hit?.blob().catch(() => null)
    if (previous?.size === size) {
      advance(size)
      blobs.push(previous)
      continue
    }
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
    if (!response.ok || !response.body) throw Error()
    let length = 0
    const stream = response.body.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          length += chunk.byteLength
          if (length > size) throw Error()
          advance(chunk.byteLength)
          controller.enqueue(chunk)
        },
      }),
    )
    const blob = await new Response(stream).blob()
    if (blob.size !== size) throw Error()
    await cache?.put(url, new Response(blob)).catch(() => {})
    blobs.push(blob)
  }
  return blobs
}

async function imageBytes(bitmap, crop) {
  const w = bitmap.width,
    h = bitmap.height
  if (!w || !h || w * h > 8000000) throw Error()
  const scale = Math.min(1, 1024 / Math.max(w, h), Math.sqrt(640000 / (w * h)))
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale))
  const pad = crop ? Math.max(64, Math.ceil(width / 6)) : 32
  const surface = new OffscreenCanvas(Math.max(width, 32), Math.max(height, pad))
  const ctx = surface.getContext('2d', { alpha: false })
  ctx.fillStyle = '#121214'
  ctx.fillRect(0, 0, surface.width, surface.height)
  ctx.drawImage(bitmap, 0, Math.floor((surface.height - height) / 2), width, height)
  return (await surface.convertToBlob({ type: 'image/png' })).arrayBuffer()
}

self.onmessage = async ({ data }) => {
  if (data?.type === 'dispose') {
    try {
      await model?.exit()
    } finally {
      self.postMessage({ type: 'disposed' })
      self.close()
    }
    return
  }
  const bitmap = data?.bitmap
  if (busy) {
    bitmap?.close?.()
    self.postMessage({ type: 'error', message: 'Wait for the current reading to finish.' })
    return
  }
  busy = true
  let failure = 'Select a readable image or crop.'
  try {
    const question = typeof data?.prompt === 'string' ? data.prompt.trim() : ''
    if (!(bitmap instanceof ImageBitmap) || question.length > 2048) throw Error()
    const png = await imageBytes(bitmap, !!data.cropped)
    bitmap.close()
    if (!model) {
      failure = 'This browser could not start the mobile reader. Try a recent browser.'
      progress('Starting the on-device reader…')
      const { Wllama } = await import('./wllama.mjs')
      model = new Wllama(
        { default: local('./wllama.wasm') },
        {
          suppressNativeLog: true,
          logger: { debug: silence, log: silence, warn: silence, error: silence },
        },
      )
      model.setCompat({ wasm: local('./wllama-compat.wasm') })
      failure = 'The model download did not finish. Reconnect to Wi-Fi and retry.'
      const blobs = await weights()
      progress('Preparing VisionPsy2-490M on the CPU…')
      failure = 'The mobile model could not start. Free some memory or use the text scan.'
      await model.loadModel(blobs, {
        n_gpu_layers: 0,
        mmproj_offload: false,
        n_threads: 1,
        n_parallel: 1,
        rpc_workers: 0,
        n_ctx: 768,
        n_batch: 128,
        n_ubatch: 64,
        n_ctx_checkpoints: 0,
        warmup: false,
        cache_idle_slots: false,
        n_cache_reuse: 0,
        reasoning: false,
        image_min_tokens: 64,
        image_max_tokens: 128,
      })
      blobs.length = 0
      if (!model.getLoadedContextInfo().has_image_input) throw Error()
    }
    failure =
      'VisionPsy2-490M could not finish this read. Try a smaller crop or a shorter question.'
    progress('Reading locally with VisionPsy2-490M…')
    const reply = await model.createChatCompletion({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', data: png },
            { type: 'text', text: question || scoreboard },
          ],
        },
      ],
      chat_template_kwargs: { enable_thinking: false },
      cache_prompt: false,
      temperature: 0,
      max_tokens: data.cropped
        ? 48
        : question.startsWith('Use only the visible screenshot.')
          ? 96
          : 192,
      stream: false,
    })
    const choice = reply.choices[0]
    const raw = choice?.message?.content?.trim()
    if (!raw || choice.finish_reason !== 'stop') throw Error()
    self.postMessage({ type: 'done', raw })
  } catch {
    self.postMessage({ type: 'error', message: failure })
  } finally {
    bitmap?.close?.()
    busy = false
  }
}

// Session-local GPU model. Never fetch a screenshot, prompt or model reply.
const MODEL = 'cynthiateeters/VisionPsy2-850M-ONNX'
const REVISION = '5ad0e427c20c9bb6b4c082f582412e0cdc16665b'
const MODEL_BYTES = 808_930_799
const PROMPT =
  'Transcribe the scoreboard. Return only a JSON object with keys ' +
  'strategy (name), net (signed dollar amount including the sign), ' +
  'filled (integer), total (total followers as an integer). ' +
  'Use null for any hidden or unreadable value. Do not guess.'

function progress(message) {
  self.postMessage({ type: 'progress', message })
}

// Use the pinned byte count so progress stays monotonic when the browser
// serves cached files or a redirect omits the content length.
function loadingProgress() {
  const files = new Map()
  let bytes = 0
  let last = 0
  return ({ status, file, loaded }) => {
    if (status !== 'progress' || !Number.isFinite(loaded)) return
    const previous = files.get(file) ?? 0
    if (loaded <= previous) return
    files.set(file, loaded)
    bytes += loaded - previous
    const percent = Math.min(100, Math.floor((100 * bytes) / MODEL_BYTES))
    if (percent <= last) return
    last = percent
    progress(
      percent < 100 ? `Loading VisionPsy2 · ${percent}%` : 'Preparing the model on your GPU…',
    )
  }
}

function flatten(bitmap, custom, cropped) {
  const long = Math.max(bitmap.width, bitmap.height)
  const short = Math.min(bitmap.width, bitmap.height)
  if (!short || long * short > 8_000_000) return null
  if (!custom && !cropped && (short < 24 || long > 10 * short)) return null

  // A selected line can be only a few pixels tall. Upsample it in isolation,
  // preserving aspect ratio. Pad on the short axis instead of stretching
  // digits to the model's patch size or revealing neighboring lines.
  const scale =
    custom || cropped
      ? Math.min(cropped ? 3 : 1, 1280 / long, Math.sqrt(800_000 / (long * short)))
      : Math.min(1, 896 / long)
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const width = custom || cropped ? Math.max(w, 96, Math.ceil(h / 10)) : w
  const height = custom || cropped ? Math.max(h, 96, Math.ceil(w / 10)) : h
  const x = Math.floor((width - w) / 2)
  const y = Math.floor((height - h) / 2)
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) return null
  ctx.fillStyle = '#121214'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, x, y, w, h)
  if (w !== width || h !== height) {
    // Sample the selected edge only. No out-of-crop pixels are available.
    const [r, g, b] = ctx.getImageData(x, y, 1, 1).data
    ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')'
    ctx.fillRect(0, 0, width, y)
    ctx.fillRect(0, y + h, width, height - y - h)
    ctx.fillRect(0, y, x, h)
    ctx.fillRect(x + w, y, width - x - w, h)
  }
  return ctx.getImageData(0, 0, width, height)
}

function configure(env) {
  env.allowLocalModels = false
  // Transformers.js 4.3.2 probes tokenizer_config.json without forwarding
  // the supplied revision. Pin the URL template and the cache key as well.
  env.remotePathTemplate = `{model}/resolve/${REVISION}/`
  env.useWasmCache = false
  const wasm = env.backends.onnx.wasm
  wasm.numThreads = 1
  wasm.proxy = false
  wasm.wasmPaths = new URL('./', import.meta.url).href
  const prefix = `https://huggingface.co/${MODEL}/resolve/${REVISION}/`
  env.fetch = (url, options) => {
    const path = String(url)
    if (!path.startsWith(prefix) || /[?#]/.test(path)) throw new Error('Unexpected model path')
    return fetch(url, {
      ...options,
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  }
}

let engine
let busy = false

async function dispose() {
  const previous = engine
  engine = undefined
  try {
    await previous?.model.dispose()
  } finally {
    self.postMessage({ type: 'disposed' })
    self.close()
  }
}

async function read({ data }) {
  if (data?.type === 'dispose') return dispose()
  if (busy) {
    data?.bitmap?.close?.()
    self.postMessage({ type: 'error', message: 'Wait for the current reading to finish.' })
    return
  }
  busy = true
  let bitmap = data?.bitmap
  let failure = 'Choose a readable screenshot or a closer crop.'
  const question = typeof data?.prompt === 'string' ? data.prompt.trim() : ''
  try {
    if (!(bitmap instanceof ImageBitmap) || question.length > 2048) throw new Error()
    const frame = flatten(bitmap, !!question, !!data.cropped)
    bitmap.close()
    bitmap = null
    if (!frame) throw new Error()

    if (!engine) {
      failure = 'VisionPsy2 needs a WebGPU browser with half-precision support.'
      progress('Checking your graphics device…')
      const adapter = await navigator.gpu?.requestAdapter()
      if (
        !adapter?.features.has('shader-f16') ||
        adapter.info?.isFallbackAdapter ||
        adapter.isFallbackAdapter
      ) {
        throw new Error()
      }
      failure = 'The graphics device cannot hold the VisionPsy2 buffers.'
      if (
        !(adapter.limits.maxBufferSize >= 256 * 1024 ** 2) ||
        !(adapter.limits.maxStorageBufferBindingSize >= 128 * 1024 ** 2)
      ) {
        throw new Error()
      }

      failure = 'VisionPsy2 could not load. Check your connection and available device memory.'
      progress('Loading VisionPsy2 on this device…')
      const { AutoProcessor, Qwen3_5ForConditionalGeneration, RawImage, env } = await import(
        './transformers.min.js'
      )
      configure(env)
      const options = { revision: REVISION, progress_callback: loadingProgress() }
      const processor = await AutoProcessor.from_pretrained(MODEL, options)
      const model = await Qwen3_5ForConditionalGeneration.from_pretrained(MODEL, {
        ...options,
        device: 'webgpu',
        dtype: { embed_tokens: 'q4f16', vision_encoder: 'fp16', decoder_model_merged: 'q4f16' },
      })

      engine = { model, processor, RawImage }
    }
    const { model, processor, RawImage } = engine
    failure = 'VisionPsy2 could not read this screenshot. Try a closer crop.'
    progress(
      question
        ? 'Reading the screenshot on your device…'
        : 'Reading the scoreboard on your device…',
    )
    const image = new RawImage(frame.data, frame.width, frame.height, 4).rgb()
    const messages = [
      { role: 'user', content: [{ type: 'image' }, { type: 'text', text: question || PROMPT }] },
    ]
    const prompt = processor.apply_chat_template(messages, {
      add_generation_prompt: true,
      enable_thinking: false,
    })
    const inputs = await processor(prompt, image)
    let output, tokens, raw
    try {
      output = await model.generate({
        ...inputs,
        max_new_tokens: data.cropped
          ? 32
          : question.startsWith('Use only the visible screenshot.')
            ? 80
            : question
              ? 256
              : 96,
        do_sample: false,
      })
      tokens = output.slice(null, [inputs.input_ids.dims.at(-1), null])
      const decoded = processor.batch_decode(tokens, {
        skip_special_tokens: true,
        clean_up_tokenization_spaces: false,
      })
      raw = decoded[0]?.trim()
      if (!raw) throw new Error()
    } finally {
      // Only the weights and processor are session-wide. No chat history,
      // screenshot tensors or generated tokens should survive a question.
      for (const tensor of new Set([tokens, output, ...Object.values(inputs)])) tensor?.dispose?.()
    }
    // Complete cleanup before notifying the UI. A failure here must not
    // surface as a delayed error for the next question on the same worker.
    self.postMessage({ type: 'done', raw })
  } catch {
    self.postMessage({ type: 'error', message: failure })
  } finally {
    bitmap?.close?.()
    busy = false
  }
}

self.addEventListener('message', read)

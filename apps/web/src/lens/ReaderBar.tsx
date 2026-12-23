import { useState } from 'react'
import { Cpu, ScanLine } from 'lucide-react'
import { FieldStudy } from './FieldStudy'
import './reader-bar.css'

type Options = {
  onScan: (file: File) => Promise<void>
  replace: boolean
  enabled: boolean
  warm: boolean
  busy: boolean
  onToggle: () => void
}

export function ReaderBar({ onScan, replace, enabled, warm, busy, onToggle }: Options) {
  return (
    <div className="ix-auto" data-active={enabled}>
      <span>
        <Cpu aria-hidden="true" />
        {enabled
          ? 'OCR + VisionPsy2 on new uploads'
          : warm
            ? 'AI ready · Text scan first'
            : 'Local text scan on upload'}
      </span>
      <FieldStudy onScan={onScan} replace={replace} busy={busy} enabled={enabled} />
      <button type="button" onClick={onToggle} disabled={busy} aria-pressed={enabled}>
        <ScanLine aria-hidden="true" />
        {enabled ? 'Turn off auto-read' : 'Auto-read with VisionPsy2'}
      </button>
    </div>
  )
}

// Probe only on request. Adapter details stay in the browser and no
// model, third-party script or image is fetched during this check.
type Probe = {
  features: { has: (name: string) => boolean }
  limits: { maxBufferSize: number; maxStorageBufferBindingSize: number }
  isFallbackAdapter?: boolean
  info?: { isFallbackAdapter?: boolean }
}
export async function compatibility() {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<Probe | null> } })
      .gpu
    const adapter = await gpu?.requestAdapter()
    if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter)
      return 'WebGPU hardware is unavailable here. Use the text scan or try a compatible device.'
    if (!adapter.features.has('shader-f16'))
      return 'Your browser lacks WebGPU half precision. The local text scan still works.'
    if (
      adapter.limits.maxBufferSize < 268435456 ||
      adapter.limits.maxStorageBufferBindingSize < 134217728
    )
      return 'GPU buffer limits are too low. You can still use the text scan.'
    return 'WebGPU checks passed. Free memory and download speed still affect loading.'
  } catch {
    return 'Could not check WebGPU. You can keep using the local text scan.'
  }
}

export function DeviceAdvice() {
  const [result, setResult] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <div className="ix-device">
      <button
        type="button"
        className="ix-link"
        disabled={pending}
        onClick={async () => {
          setPending(true)
          setResult(await compatibility())
          setPending(false)
        }}
      >
        <Cpu aria-hidden="true" /> {pending ? 'Checking…' : 'Check GPU without downloading'}
      </button>
      <small aria-live="polite">{result}</small>
    </div>
  )
}

export function ScanProgress({
  message,
  elapsed,
  onStop,
}: {
  message: string
  elapsed: number
  onStop: () => void
}) {
  const percent = message.match(/(\d+)%/)
  const gpu = message.includes('VisionPsy2') || message.includes('GPU')
  const wait = elapsed < 60 ? elapsed + 's' : Math.floor(elapsed / 60) + 'm ' + (elapsed % 60) + 's'
  return (
    <div className="ix-progress">
      <i />
      <div className="ix-loading">
        <span role="status">{message}</span>
        {percent && <progress aria-label="Reading progress" value={Number(percent[1])} max={100} />}
        <small>
          {wait}
          {gpu && elapsed > 10 ? ' · Keep this tab open' : elapsed > 25 ? ' · Reading locally' : ''}
        </small>
      </div>
      <button onClick={onStop}>Stop</button>
    </div>
  )
}

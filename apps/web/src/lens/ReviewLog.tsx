import { ChevronDown, Download } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Audit } from './audit'
import { sources, verdict, type Source } from './investigation'

type Props = {
  original: Audit
  result: Audit
  edits: Record<string, string>
  liveLabel: string
  source: Source
  reviewed: boolean
  busy: boolean
  ocrMs?: number
  aiMs?: number
}

// A new screenshot mounts a new Investigation, resetting this accumulator.
// Retain duration only. Never retain interaction targets, keys or event data.
function useReviewTime(busy: boolean) {
  const totalMs = useRef(0)
  useEffect(() => {
    if (busy) return
    let since: number | undefined
    function pause() {
      if (since !== undefined) {
        totalMs.current += Math.min(30_000, performance.now() - since)
        since = undefined
      }
    }
    function activity(event: Event) {
      pause()
      if (
        document.visibilityState === 'visible' &&
        document.hasFocus() &&
        event.target instanceof Element &&
        event.target.closest('.ix-work, .ix-ask') &&
        !event.target.closest('dialog')
      ) {
        since = performance.now()
      }
    }
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove']
    for (const type of events)
      document.addEventListener(type, activity, { capture: true, passive: true })
    document.addEventListener('visibilitychange', pause)
    window.addEventListener('blur', pause)
    window.addEventListener('pagehide', pause)
    return () => {
      pause()
      for (const type of events) document.removeEventListener(type, activity, true)
      document.removeEventListener('visibilitychange', pause)
      window.removeEventListener('blur', pause)
      window.removeEventListener('pagehide', pause)
    }
  }, [busy])
  return totalMs
}

const measuredMs = (ms?: number) =>
  ms !== undefined && Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : null

export function ReviewLog({
  liveLabel,
  original,
  result,
  edits,
  source,
  reviewed,
  busy,
  ocrMs,
  aiMs,
}: Props) {
  const totalMs = useReviewTime(busy)
  const correctedFields = Object.keys(edits).filter((key) => {
    const field = result.fields.find((f) => f.key === key)
    const baseline = original.fields.find((f) => f.key === key)?.value ?? ''
    return field && field.value.trim() !== baseline.trim()
  }).length
  const resolvedChecks = result.checks.filter((c) => c.status !== 'unknown').length
  const status = verdict(result)

  function download() {
    // This export is independent of the report's setting for identifying details.
    const metrics = {
      schema: 'mirage-review-v1',
      source,
      ...(source === 'model' ? { reader: liveLabel } : {}),
      documentType: result.kind,
      resolution: status.tone,
      reviewed,
      correctedFields,
      resolvedChecks,
      totalChecks: result.checks.length,
      activeReviewSeconds: Math.round(totalMs.current / 100) / 10,
      ocrMs: measuredMs(ocrMs),
      aiMs: measuredMs(aiMs),
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(metrics, null, 2)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'mirage-review-metrics.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <details className="ix-guide">
      <summary>
        Review metrics · A only <ChevronDown aria-hidden="true" />
      </summary>
      <p>
        {source === 'model' ? liveLabel : sources[source]} · {correctedFields}{' '}
        {correctedFields === 1 ? 'field changed' : 'fields changed'}
        {' · '}
        {resolvedChecks} of {result.checks.length} checks resolved. Restoring a field to its
        original value removes it from the count.
      </p>
      <p>
        Save counts, document type, reader, outcome, confirmation and timing for screenshot A.
        Review time is an estimate. It pauses during processing, when the tab is hidden or after 30
        seconds without interaction. Reading times are included when available.
      </p>
      <p>The JSON stays on your device. It excludes images, names, amounts and questions.</p>
      <button type="button" className="ix-link" disabled={busy} onClick={download}>
        <Download aria-hidden="true" /> Save review metrics JSON
      </button>
    </details>
  )
}

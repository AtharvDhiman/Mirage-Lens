import { extractReading } from './currency'
import { evaluate } from './evaluate'
import { bound, plan } from './routing'
import { LocalCase, type Evidence } from './session'

declare const __REVISION__: string | null
export const build = __REVISION__ ?? 'working'
export const studyURL = 'https://atharvdhiman.github.io/Mirage-Lens/#/refund/study'
const fixtures = import.meta.glob(
  '../../../../../tools/vision/investigate/refunds/pilot/[123][ab].png',
  {
    query: '?url',
    eager: true,
    import: 'default',
  },
) as Record<string, string>

export type Trial = { packet: number; arm: 'ocr' | 'targeted' }
export type Status = 'ready' | 'stopped' | 'scan-failed' | 'model-failed' | 'no-target'
export type Scan = {
  status: Status
  docs: Evidence[]
  ms: number
  visualMs: number[]
}
export const duration = (from: number) => Math.round(performance.now() - from)
export function randomOrder(): Trial[] {
  // Two independent random bits assign all four permutations with equal probability.
  const [n] = crypto.getRandomValues(new Uint8Array(1))
  const first = (n & 1) + 1
  return [
    { packet: first, arm: n & 2 ? 'targeted' : 'ocr' },
    { packet: 3 - first, arm: n & 2 ? 'ocr' : 'targeted' },
  ]
}

export const engine = (work: LocalCase) => (work.mobile ? 'wasm-490m' : 'webgpu-850m')

// A study participant explicitly requests one visual check. It must never feed
// back into production routing or swap in a saved answer if the worker fails.
export function requestedRow(doc: Evidence) {
  const rows = extractReading(doc.id, doc.read)
  const routes = plan(rows, doc.read)
  const candidate = routes
    .filter((r) => r.priority > 0 && r.region)
    .sort((a, b) => b.priority - a.priority)[0]
  if (candidate) return [candidate]
  if (rows.length !== 1 || !rows[0].identity) return []
  const row = rows[0]
  const region = routes.find((r) => r.identity === row.identity)?.region ?? row.box
  if (!region || !bound(row, rows, region)) return []
  return [
    {
      identity: rows[0].identity,
      region,
      kind: 'status' as const,
      priority: 1,
      reason: 'Requested practice check',
    },
  ]
}

export async function readPacket(
  work: LocalCase,
  trial: Trial,
  update: (m: string) => void,
  repeat = false,
): Promise<Scan> {
  const start = performance.now()
  const docs: Evidence[] = []
  const visualMs: number[] = []
  const signal = work.start()
  let status: Status = 'scan-failed'
  const record = (): Scan => ({ docs, status, ms: duration(start), visualMs })
  try {
    for (const suffix of ['a', 'b']) {
      const path = Object.entries(fixtures).find(([k]) =>
        k.endsWith('/' + trial.packet + suffix + '.png'),
      )?.[1]
      if (!path) return record()
      const response = await fetch(path, { signal })
      if (!response.ok) return record()
      const raw = new File([await response.blob()], 'page.png', { type: 'image/png' })
      signal.throwIfAborted()
      const doc = await work.incoming(raw, docs, signal)
      docs.push(doc)
      const read = await work.read(doc, { mode: 'ocr' }, signal, update, () => {})
      signal.throwIfAborted()
      docs[docs.length - 1] = read
      if (read.error || !read.read.raw.trim()) return record()
    }
    if (trial.arm === 'targeted') {
      const doc = docs[1]
      const routes = requestedRow(doc)
      if (!routes.length) {
        status = 'no-target'
        return record()
      }
      status = 'model-failed'
      for (let round = 0; round < (repeat ? 2 : 1); round++) {
        update(round ? 'Repeating the same visual check…' : 'Checking one row on this device…')
        // A warm diagnostic must invoke the model, not the output cache.
        const checked = await work.read(
          doc,
          { mode: 'assisted', routes, force: round > 0 },
          signal,
          update,
          () => {},
        )
        signal.throwIfAborted()
        const observation = checked.read.visual?.find(
          (v) => v.identity === routes[0].identity && v.raw.trim(),
        )
        if (checked.error || checked.read.incomplete || !observation || observation.cached)
          return record()
        visualMs.push(observation.elapsedMs)
        docs[1] = checked
      }
    }
    status = 'ready'
  } catch {
    if (signal.aborted) status = 'stopped'
  }
  return record()
}

export async function checkDevice(work: LocalCase, vision: boolean, update: (m: string) => void) {
  const checks: {
    packet: number
    status: Status
    loadMs: number
    passed: boolean
    visualMs: number[]
  }[] = []
  for (const packet of [1, 3, 2]) {
    const trial: Trial = { packet, arm: vision && packet === 2 ? 'targeted' : 'ocr' }
    const scan = await readPacket(work, trial, update, true)
    try {
      if (scan.status === 'stopped') break
      const { groups } = evaluate(scan.docs).result
      const group = groups[0]
      // Diagnostic expectations belong only to these fictional cards. The
      // reader sees the uploaded pixels and never receives these values.
      const passed =
        groups.length === 1 &&
        (packet === 1
          ? group.state === 'review' &&
            group.approved === 49000 &&
            group.credited === 0 &&
            group.gap === null
          : packet === 2
            ? group.state === 'gap' &&
              group.approved === 61000 &&
              group.credited === 0 &&
              group.gap === 61000 &&
              group.initiated === 61000
            : group.state === 'exact' &&
              group.approved === 72000 &&
              group.credited === 72000 &&
              group.gap === 0)
      checks.push({
        packet,
        status: scan.status,
        loadMs: scan.ms,
        passed: passed && scan.status !== 'scan-failed',
        visualMs: scan.visualMs,
      })
    } finally {
      scan.docs.forEach((doc) => work.forget(doc))
    }
  }
  return checks
}

import { useEffect, useRef, useState } from 'react'
import { extractReading } from './currency'
import { example } from './examples'
import { plan } from './routing'
import { download, LocalCase, manual, offline, type Evidence } from './session'
import './exercise.css'

type Arm = 'ocr' | 'targeted'
type Packet = { arm: Arm; packet: number }
type Status = 'ready' | 'stopped' | 'scan-failed' | 'no-target' | 'model-failed'
const choices = {
  gap: 'Short',
  exact: 'Equal',
  excess: 'Higher',
  review: 'Unclear',
}
type Answer = keyof typeof choices
type Result = Packet & {
  status: Status
  answer: Answer | null
  corrections: number
  loadSeconds: number
  seconds: number
}
type Review = {
  status: Status
  documents: Evidence[]
  started: number
  loadSeconds: number
}

const descriptions = {
  ready: '',
  stopped: 'Reading stopped. This attempt stays separate from finished checks.',
  'scan-failed': 'The text scan failed. Check the fictional screenshots directly.',
  'no-target': 'No single row could be isolated. This packet has no visual answer.',
  'model-failed': 'The model could not complete this check. Only the plain scan is available.',
}
const seconds = (start: number) => Math.round((performance.now() - start) / 1000)
const name = (arm: Arm) => (arm === 'ocr' ? 'Plain text scan' : 'Text scan + visual check')

function randomOrder(): Packet[] {
  const arms: Arm[] = Math.random() < 0.5 ? ['ocr', 'targeted'] : ['targeted', 'ocr']
  const available = [1, 2, 3]
  return arms.map((arm) => ({
    arm,
    packet: available.splice(Math.floor(Math.random() * available.length), 1)[0],
  }))
}

function fresh(packet: number, side: string, work: LocalCase): Evidence {
  // Only take the fictional pixels and their digest. Never replay saved OCR or model answers.
  const { id, url, digest, size } = example('packet-' + packet + side, work.next())
  return { id, url, digest, size, read: manual }
}

export function Exercise({ disabled = false }: { disabled?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const active = useRef<LocalCase | null>(null)
  const [order, setOrder] = useState<Packet[]>([])
  const [started, setStarted] = useState(0)
  const [progress, setProgress] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [view, setView] = useState<Review>()
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [corrections, setCorrections] = useState(0)
  const [prior, setPrior] = useState('')
  const [independent, setIndependent] = useState(false)
  const [consent, setConsent] = useState(false)
  const [exportable, setExportable] = useState(false)
  const current = order[results.length]
  const finished = results.length === 2
  useEffect(() => () => active.current?.clear(), [])
  useEffect(() => {
    if (dialog.current?.open) {
      dialog.current.scrollTop = 0
      title.current?.focus({ preventScroll: true })
    }
  }, [current, view, finished])

  function clear() {
    active.current?.clear()
    active.current = null
    setOrder([])
    setResults([])
    setView(undefined)
    setProgress('')
    setAnswer(null)
    setCorrections(0)
    setPrior('')
    setConsent(false)
    setIndependent(false)
    setExportable(false)
  }

  async function begin(trial: Packet) {
    const work = new LocalCase()
    active.current = work
    const signal = work.start()
    const start = performance.now()
    setStarted(start)
    const documents = [fresh(trial.packet, 'a', work), fresh(trial.packet, 'b', work)]
    const update = (message: string) => {
      if (!signal.aborted) setProgress(message)
    }
    let status: Status = 'scan-failed'
    update('Starting the text scan…')
    try {
      for (const [index, doc] of documents.entries()) {
        const scanned = await work.read(doc, { mode: 'ocr' }, signal, update, () => {})
        signal.throwIfAborted()
        documents[index] = scanned
        if (scanned.error || !scanned.read.raw.trim()) return
      }
      if (trial.arm === 'targeted') {
        const doc = documents[1]
        const routes = plan(extractReading(doc.id, doc.read), doc.read)
          .filter((route) => route.priority > 0 && route.region)
          .sort((a, b) => b.priority - a.priority)
          .slice(0, 1)
        if (!routes.length) {
          status = 'no-target'
          return
        }
        status = 'model-failed'
        update('Checking a single statement row on this device…')
        const checked = await work.read(doc, { mode: 'assisted', routes }, signal, update, () => {})
        signal.throwIfAborted()
        if (
          checked.error ||
          checked.read.incomplete ||
          !checked.read.visual?.some((v) => v.identity === routes[0].identity && v.raw.trim())
        )
          return
        documents[1] = checked
      }
      status = 'ready'
    } catch {
      // A lost read is an attempted packet. Do not silently substitute saved answers.
    } finally {
      if (active.current === work && !signal.aborted) {
        active.current = null
        setView({ status, documents, started: performance.now(), loadSeconds: seconds(start) })
        work.clear()
      }
    }
  }

  function stop() {
    active.current?.clear()
    active.current = null
    setView({
      status: 'stopped',
      documents: [],
      started: performance.now(),
      loadSeconds: seconds(started),
    })
  }

  function next() {
    if (!view || !current || (!answer && view.status === 'ready')) return
    setResults([
      ...results,
      {
        ...current,
        status: view.status,
        loadSeconds: view.loadSeconds,
        seconds: seconds(view.started),
        corrections,
        answer,
      },
    ])
    setView(undefined)
    setAnswer(null)
    setCorrections(0)
    if (order[1] && !results.length) void begin(order[1])
  }

  function exportResult() {
    if (!exportable || !finished) return
    const data = {
      schema: 'mirage-refund-comparison-v1',
      source: independent ? 'independent' : 'practice',
      prior,
      results,
    }
    download(JSON.stringify(data, null, 2), 'json', 'mirage-comparison')
  }

  return (
    <>
      <button className="rf-flat" disabled={disabled} onClick={() => dialog.current?.showModal()}>
        Compare two scans ↗
      </button>
      <dialog className="rf-exercise" ref={dialog} aria-labelledby="exercise-title" onClose={clear}>
        <div className="rf-between">
          <span className="rf-eyebrow">Fictional receipts · Local exercise</span>
          <button onClick={() => dialog.current?.close()}>Close and clear</button>
        </div>
        <h2 id="exercise-title" ref={title} tabIndex={-1}>
          {finished
            ? 'Your two attempts'
            : current
              ? 'Packet ' + (results.length + 1) + ' of 2 · ' + name(current.arm)
              : 'Compare two scans'}
        </h2>
        {!order.length &&
          (offline ? (
            <p>
              Open the hosted or local web app for a fresh scan. The offline file offers saved
              examples.
            </p>
          ) : (
            <>
              <p>
                Read two different fictional refunds. For each, decide whether the posted bank
                credit is lower than, equal to or higher than the approval. Choose Unclear if you
                cannot tell.
              </p>
              <p>
                One packet uses a fresh plain text scan. The other adds one VisionPsy2 check of a
                statement row. Order is random. Reading time, answer time and changes of choice are
                counted separately. You can stop at any time.
              </p>
              <label>
                Have you seen these fictional packets before?
                <select value={prior} onChange={(e) => setPrior(e.target.value)}>
                  <option value="">Choose one</option>
                  <option value="first">First time</option>
                  <option value="seen">Seen before</option>
                  <option value="unsure">Unsure</option>
                </select>
              </label>
              <label className="rx-check">
                <input
                  type="checkbox"
                  checked={independent}
                  onChange={(e) => setIndependent(e.target.checked)}
                />
                I am doing this independently. Leave unchecked for practice or automated tests.
              </label>
              <label className="rx-check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                Allow one local visual check. First use may download about 375 MB on mobile or 838
                MB on desktop from Hugging Face. Use unmetered Wi-Fi. No pictures or results are
                uploaded.
              </label>
              <button
                className="rf-primary"
                disabled={!prior || !consent}
                onClick={() => {
                  const trials = randomOrder()
                  setOrder(trials)
                  void begin(trials[0])
                }}
              >
                Start comparison
              </button>
            </>
          ))}
        {current && !view && (
          <>
            <p role="status">{progress}</p>
            <button onClick={stop}>Stop reading</button>
          </>
        )}
        {current && view && (
          <>
            {view.status !== 'ready' && (
              <p className="rx-warning" role="status">
                {descriptions[view.status]}
              </p>
            )}
            <div className="rx-pair">
              {view.documents.map((doc, i) => (
                <section key={doc.id}>
                  <h3>{i === 0 ? 'Approval' : 'Bank entry'}</h3>
                  <img
                    alt={i === 0 ? 'Fictional refund approval' : 'Fictional bank statement'}
                    src={doc.url}
                  />
                  {doc.read.raw && (
                    <>
                      <strong>Text scan</strong>
                      <pre>{doc.read.raw}</pre>
                    </>
                  )}
                  {doc.read.visual?.map((v) => (
                    <div key={v.identity} className="rx-answer">
                      <strong>VisionPsy2 · {v.kind} check</strong>
                      <pre>{v.raw}</pre>
                    </div>
                  ))}
                </section>
              ))}
            </div>
            {view.documents.length > 0 && (
              <>
                <p>How does the posted bank credit compare with the approval?</p>
                <div className="rf-actions">
                  {(Object.keys(choices) as Answer[]).map((key) => (
                    <button
                      key={key}
                      aria-pressed={answer === key}
                      onClick={() => {
                        if (answer && answer !== key) setCorrections((c) => c + 1)
                        setAnswer(key)
                      }}
                    >
                      {choices[key]}
                    </button>
                  ))}
                </div>
              </>
            )}
            <button
              className="rf-primary"
              disabled={!answer && view.status === 'ready'}
              onClick={next}
            >
              {results.length ? 'Finish comparison' : 'Next packet'}
            </button>
          </>
        )}
        {finished && (
          <>
            <p>
              {results.filter((r) => r.status === 'ready' && r.answer).length} of 2 usable attempts.
              A full comparison requires both scans to finish and both questions to be answered.
            </p>
            {results.map((r, i) => (
              <section key={r.arm}>
                <h3>
                  {i + 1}. {name(r.arm)}
                </h3>
                <p>
                  {r.answer ? choices[r.answer] : 'No answer'} · {r.loadSeconds}s loading ·{' '}
                  {r.seconds}s answering · {r.corrections} answer changes
                </p>
                {r.status !== 'ready' && <p>{descriptions[r.status]}</p>}
              </section>
            ))}
            <p>
              Practice with the first packet may affect the second. The local file records packet
              numbers, order, prior exposure, practice or independent mode, answers, timings,
              changes and read status. No identity, original references or images.
            </p>
            <label className="rx-check">
              <input
                type="checkbox"
                checked={exportable}
                onChange={(e) => setExportable(e.target.checked)}
              />
              I want a local anonymous copy. Nothing is sent.
            </label>
            <button className="rf-primary" disabled={!exportable} onClick={exportResult}>
              Download comparison
            </button>
          </>
        )}
      </dialog>
    </>
  )
}

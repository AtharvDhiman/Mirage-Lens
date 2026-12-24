import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  FileDown,
  FileImage,
  Layers,
  Plus,
  ScanLine,
  ShieldCheck,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react'
import { DeviceAdvice } from '../ReaderBar'
import type { Region } from '../ocr'
import { example, packet, startExamples } from './examples'
import { type Changes, type Correction, type FieldKey, type Row, type Source } from './types'
import { extractReading } from './currency'
import { orderConflict, reconcile } from './reconcile'
import { evaluate } from './evaluate'
import { LocalCase, download, maxDocs, modes, offline, type Evidence } from './session'
import { Viewer, amountLabel, statusName } from './Viewer'
import { Exercise } from './Exercise'
import { practicePages } from './practice'
import { plan, callLimit } from './routing'
import './refund.css'
type Frame = { docs: Evidence[]; changes: Changes }
const blank = (): Frame => ({ docs: [], changes: {} })
const focus = (id: string) =>
  requestAnimationFrame(() => {
    const el = document.getElementById(id)
    if (el) {
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: 'start' })
    }
  })
type Study = { started: number; answer?: string; seconds?: number; corrections: number }
export function Refund() {
  const [work] = useState(() => new LocalCase())
  const [phone] = useState(() => work.mobile)
  const [cpu, setCpu] = useState(phone)
  const [frame, setFrame] = useState(blank)
  const frames = useRef<Frame[]>([])
  const now = useRef(frame)
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState('')
  const [field, chooseField] = useState<FieldKey>('amount')
  const [mode, selectMode] = useState<Source>(offline ? 'manual' : 'ocr')
  const [consent, agree] = useState(false)
  const [extraCheck, requestExtra] = useState(false)
  const [notice, tell] = useState('')
  const [busy, reading] = useState('')
  const [study, trial] = useState<Study>()
  const [feedback, rate] = useState('skip')
  const picker = useRef<HTMLInputElement>(null)
  const replacement = useRef<HTMLInputElement>(null)
  const { docs, changes } = frame
  const ai = mode === 'assisted' || mode === 'vision'
  const allowed = !ai || consent
  const viewed = useMemo(() => evaluate(docs, changes), [docs, changes])
  const { rows, result, summary } = viewed
  const baseline = useMemo(() => {
    if (!docs.length || docs.some((d) => !d.read.raw) || !docs.some((d) => d.read.visual?.length))
      return
    return reconcile(
      docs.flatMap((d, i) =>
        extractReading(
          d.id,
          {
            ...d.read,
            vision: undefined,
            visual: undefined,
            focus: undefined,
            incomplete: undefined,
            source: 'ocr',
          },
          {},
          i,
        ).map((r) => r.event),
      ),
    )
  }, [docs])
  const compare = (ledger: typeof result) =>
    ledger.groups
      .map(
        (g) =>
          amountLabel(g.credited) +
          ' counted · ' +
          (g.gap === null
            ? 'needs review'
            : g.gap === 0
              ? 'approval matched'
              : g.gap < 0
                ? amountLabel(-g.gap) + ' above approval'
                : amountLabel(g.gap) + ' still to trace'),
      )
      .join(' / ') || 'Approval needed'
  const row = rows.find((r) => r.event.id === chosen) ?? rows[0]
  const doc = docs.find((d) => d.id === row?.event.docId)
  const pos = doc ? docs.indexOf(doc) : -1
  const sample = docs.length > 0 && docs.every((d) => !!d.sample)
  const guided = sample && docs.every((d) => d.sample === 'practice')
  const isExample = sample && !study && !guided
  const callCount = docs.reduce((n, d) => n + (d.stats?.calls ?? 0), 0)
  const statusReading =
    guided && docs.flatMap((d) => d.read.visual ?? []).find((v) => v.kind === 'status')
  const show = (next: Frame) => {
    now.current = next
    setFrame(next)
  }
  function save(next: Frame, undoable = true) {
    work.invalidate()
    reading('')
    if (undoable) frames.current = [...frames.current.slice(-19), now.current]
    else frames.current = []
    show(next)
    tell('')
  }
  function reset(next: string[] = [], volunteer = false) {
    work.clear()
    chooseEngine(phone)
    const items = next.map((n) => example(n, work.next()))
    save({ docs: items, changes: {} }, false)
    trial(volunteer ? { started: performance.now(), corrections: 0 } : undefined)
    rate('skip')
    selectMode(offline ? 'manual' : 'ocr')
    requestExtra(false)
    agree(false)
    setChosen((items.at(-1)?.id ?? '') + '-0')
    chooseField('amount')
    setOpen(true)
    focus('rf-top')
  }
  function undo() {
    const prev = frames.current.pop()
    if (!prev) return
    for (const d of docs) if (!prev.docs.some((old) => old.url === d.url)) work.forget(d)
    work.invalidate()
    reading('')
    show(prev)
    tell('Previous evidence restored.')
    if (study) trial({ ...study, answer: undefined, seconds: undefined })
    setChosen((prev.docs.at(-1)?.id ?? '') + '-0')
    chooseField('amount')
  }
  function cancel() {
    work.cancel()
    reading('')
    tell('Reading cancelled. Review the pages or retry.')
  }
  function update(id: string, c: Correction) {
    save({ ...frame, changes: { ...changes, [id]: c } })
    if (study) trial({ ...study, corrections: study.corrections + 1, answer: undefined })
    tell('Updated the evidence and recalculated the case.')
  }
  function remove() {
    if (!doc) return
    work.forget(doc)
    const remaining = docs.filter((d) => d.id !== doc.id)
    save({ docs: remaining, changes: without([doc.id]) }, false)
    setChosen('')
    chooseField('amount')
    trial(undefined)
    focus('rf-top')
  }
  function without(ids: string[]) {
    const out: Changes = {}
    for (const [k, c] of Object.entries(now.current.changes)) {
      const gone = (s?: string) => s && ids.some((id) => s.startsWith(id + '-'))
      if (!gone(k))
        out[k] = {
          ...c,
          manualGroup: gone(c.manualGroup) ? undefined : c.manualGroup,
          duplicateOf: gone(c.duplicateOf) ? undefined : c.duplicateOf,
        }
    }
    return out
  }
  function shift(by: number) {
    if (!doc) return
    const next = [...docs]
    next.splice(pos, 1)
    next.splice(pos + by, 0, doc)
    save({ docs: next, changes })
  }
  function addExample(name: string) {
    const d = example(name, work.next())
    save({ ...frame, docs: [...docs, d] })
    setChosen(d.id + '-0')
    chooseField(name === 'unrelated' ? 'order' : name === 'cropped' ? 'amount' : 'status')
    focus('rf-top')
  }
  function inspect(r?: Row, k: FieldKey = 'amount') {
    if (!r) return
    chooseField(k)
    setChosen(r.event.id)
    focus('rf-detail')
  }
  function replaceDoc(d: Evidence) {
    show({ ...now.current, docs: now.current.docs.map((x) => (x.id === d.id ? d : x)) })
  }
  // Only re-use corrections when the same image still yields the same rows.
  // Retain the complete previous frame for Undo, including its original reads.
  function commitRead(next: Evidence, base: Evidence) {
    const prior = extractReading(base.id, base.read)
    const after = extractReading(next.id, next.read)
    const same =
      base.digest === next.digest &&
      after.length === prior.length &&
      after.every(
        (r, i) =>
          !!r.identity &&
          r.identity === prior[i].identity &&
          JSON.stringify(r.fields) === JSON.stringify(prior[i].fields) &&
          JSON.stringify(r.disputed) === JSON.stringify(prior[i].disputed),
      )
    const affected = Object.entries(now.current.changes).some(([key, c]) =>
      [key, c.manualGroup, c.duplicateOf].some((v) => v?.startsWith(base.id + '-')),
    )
    if (!same && affected) {
      const warning =
        'The source rows changed. Review your edits again or use Undo to restore them.'
      next = {
        ...next,
        previous: base.read,
        error: next.error ?? warning,
        read: { ...next.read, incomplete: warning },
      }
      show({
        docs: now.current.docs.map((d) => (d.id === next.id ? next : d)),
        changes: without([next.id]),
      })
      tell(warning)
    } else replaceDoc(next)
  }
  async function scan(
    items: Evidence[],
    signal: AbortSignal,
    force = false,
    focusOnly = false,
    region?: Region,
  ) {
    if (!allowed) return
    const assisted = mode === 'assisted' && !focusOnly
    const waiting = 'Check interrupted. Retry this page before matching.'
    const pending = (d: Evidence) => ({ ...d, read: { ...d.read, incomplete: waiting } })
    let failed = false
    const scans: Evidence[] = []
    show({
      ...now.current,
      docs: now.current.docs.map((d) => (items.includes(d) ? pending(d) : d)),
    })
    const progress = (item: Evidence) => (m: string) => {
      if (!signal.aborted)
        reading(
          'Page ' +
            (now.current.docs.findIndex((d) => d.id === item.id) + 1) +
            ' of ' +
            now.current.docs.length +
            ' · ' +
            m,
        )
    }
    const failure = (item: Evidence) => {
      failed = true
      replaceDoc({
        ...pending(item),
        error: 'Reader unavailable or interrupted. Retry or use OCR only.',
      })
    }
    for (const item of items) {
      if (signal.aborted) return
      progress(item)('Preparing local reader')
      try {
        const next = await work.read(
          item,
          { mode: assisted ? 'ocr' : mode, force, region, focusOnly, identity: row?.identity },
          signal,
          progress(item),
          () => {},
        )
        if (signal.aborted) return
        if (assisted && !next.error) {
          scans.push(next)
          // While waiting, do not apply corrections to a different extraction.
          if (!force) replaceDoc(pending(next))
        } else {
          if (next.error) failed = true
          commitRead(next, item)
        }
      } catch {
        if (signal.aborted) return
        failure(item)
      }
    }
    if (assisted && !signal.aborted) {
      const pages = scans.map((d) => ({
        d,
        routes: plan(extractReading(d.id, d.read), d.read, extraCheck),
      }))
      const checks = pages.flatMap((p) => p.routes).sort((a, b) => b.priority - a.priority)
      const prior = now.current.docs.filter((d) => !items.some((i) => i.id === d.id))
      let remaining = callLimit - prior.reduce((n, d) => n + (d.stats?.calls ?? 0), 0)
      let sampled = false
      for (const r of checks) {
        if (!r.priority) continue
        const skip =
          remaining <= 0
            ? 'Case limit reached. Use a manual close-up.'
            : r.priority === 1 && sampled
              ? 'Your extra check is on another transfer.'
              : ''
        if (skip) {
          r.reason = skip
          r.priority = 0
        } else {
          remaining--
          if (r.priority === 1) sampled = true
        }
      }
      for (const { d, routes } of pages.sort(
        (a, b) =>
          Math.max(0, ...b.routes.map((r) => r.priority)) -
          Math.max(0, ...a.routes.map((r) => r.priority)),
      )) {
        if (signal.aborted) return
        const original = items.find((i) => i.id === d.id)!
        try {
          const next = await work.read(
            d,
            { mode: 'assisted', routes, force },
            signal,
            progress(d),
            (part) => {
              if (!signal.aborted && !force) replaceDoc(pending(part))
            },
          )
          if (signal.aborted) return
          if (next.error) {
            failed = true
            next.previous = original.read
          }
          commitRead(next, original)
        } catch {
          if (signal.aborted) return
          failure({ ...d, previous: original.read })
        }
      }
    }
    if (!signal.aborted) {
      reading('')
      if (failed) tell('Some pages need review. Retry the reader or check them manually.')
      else if (assisted && guided && items.length === 2) focus('rf-comparison')
    }
  }
  function reread(items: Evidence[], focusOnly = false, region?: Region) {
    if (!allowed || !items.length || busy) return
    frames.current = [...frames.current.slice(-19), now.current]
    tell('')
    void scan(items, work.start(), true, focusOnly, region)
  }
  async function tryPractice(second: boolean) {
    if (busy || docs.length || offline) return
    const signal = work.start()
    reading('Opening fictional pages')
    setOpen(true)
    let files: File[]
    try {
      files = await practicePages(second, signal)
    } catch {
      if (!signal.aborted) {
        reading('')
        tell('Could not load both practice images. Check your connection and try again.')
      }
      return
    }
    if (!signal.aborted) await incoming(files, false, true)
  }
  async function incoming(files: File[], replace = false, practice = false) {
    if (!files.length) return
    setOpen(true)
    const signal = work.start()
    reading('Checking screenshot files')
    tell('')
    if (study) trial(undefined)
    const keep = replace ? docs.filter((d) => d.id !== doc?.id) : docs
    const added: Evidence[] = []
    let rejected = 0
    for (const file of files.slice(0, maxDocs)) {
      if (signal.aborted) break
      try {
        added.push(await work.incoming(file, [...keep, ...added], signal))
      } catch {
        rejected++
      }
    }
    if (signal.aborted) {
      added.forEach((d) => work.forget(d))
      return
    }
    if (practice) {
      if (added.length !== 2) {
        added.forEach((d) => work.forget(d))
        reading('')
        tell('Could not open both fictional files. Please retry.')
        return
      }
      for (const item of added) item.sample = 'practice'
    }
    if (rejected || files.length > maxDocs)
      tell('Use a valid PNG or JPEG up to 4 MiB and 8 MP. The case can hold 12 images and 32 MiB.')
    if (!added.length) {
      reading('')
      return
    }
    frames.current = []
    if (replace && doc) {
      work.forget(doc)
      work.release()
      reading('')
    }
    const next = [...keep]
    next.splice(replace ? pos : keep.length, 0, ...added)
    show({ docs: next, changes: replace && doc ? without([doc.id]) : changes })
    setChosen(added[practice ? 1 : 0].id + '-0')
    chooseField(practice ? 'status' : 'amount')
    if (added.some((d) => d.identical))
      tell('Identical image found. Review both views of this posting.')
    if (!allowed || offline || mode === 'manual') {
      reading('')
      return
    }
    await scan(added, replace ? work.start() : signal)
  }
  const paste = useRef(incoming)
  paste.current = incoming
  useEffect(() => {
    const listener = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length) {
        e.preventDefault()
        void paste.current(files)
      }
    }
    document.getElementById('rf-top')?.focus({ preventScroll: true })
    window.addEventListener('paste', listener)
    return () => {
      window.removeEventListener('paste', listener)
      work.clear()
      frames.current = []
    }
  }, [work])
  function setMode(m: Source) {
    work.release()
    selectMode(m)
    requestExtra(false)
    agree(false)
    reading('')
    tell('')
  }
  function chooseEngine(useCpu: boolean) {
    work.useEngine(useCpu)
    setCpu(useCpu)
    agree(false)
    requestExtra(false)
    tell('')
  }
  const note = async () => {
    try {
      await navigator.clipboard.writeText(summary.note)
      tell('Note copied locally.')
    } catch {
      tell('Select the note below and copy it manually.')
    }
  }
  const reportStudy = () =>
    download(
      JSON.stringify(
        {
          schema: 'mirage-task-v1',
          task: 'refund',
          completion: !!study?.answer,
          seconds: study?.seconds,
          corrections: study?.corrections,
          result: study?.answer,
          observed: result.groups[0]?.state ?? 'review',
          feedback,
        },
        null,
        2,
      ),
      'json',
      'anonymous-refund-task',
    )
  return (
    <main
      className="rf"
      data-experience=""
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void incoming(Array.from(e.dataTransfer.files))
      }}
    >
      <div className="rf-wrap">
        <header className="rf-between rf-brand">
          <a href="#/investigate">
            <img alt="" src="./mirage.svg" /> Mirage Lens
          </a>
          <div className="rf-actions">
            <a href="#/investigate">All checks</a>
            {open && (
              <button onClick={() => reset()} className="rf-flat">
                Clear case
              </button>
            )}
          </div>
        </header>
        <input
          hidden
          ref={picker}
          aria-label="Add screenshots"
          type="file"
          multiple
          accept="image/png,image/jpeg"
          onChange={(e) => {
            void incoming(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <input
          hidden
          ref={replacement}
          aria-label="Replace screenshot"
          type="file"
          accept="image/png,image/jpeg"
          onChange={(e) => {
            void incoming(Array.from(e.target.files ?? []), true)
            e.target.value = ''
          }}
        />
        {!open ? (
          <section className="rf-intro">
            <div>
              <div className="rf-eyebrow">
                <Layers /> Refund Investigator
              </div>
              <h1 id="rf-top" tabIndex={-1}>
                Trace your <em>refund.</em>
              </h1>
              <p>
                Match an approval to the credits in your screenshots. See what’s pending, what’s
                repeated and what still needs proof.
              </p>
              <div className="rf-actions">
                <button className="rf-primary" onClick={() => reset(startExamples)}>
                  Try example <ArrowUpRight />
                </button>
                <button onClick={() => reset()}>
                  <Upload />
                  Use my screenshots
                </button>
              </div>
              <small>
                <ShieldCheck /> Your images stay on this device. No sign-in.
              </small>
              {!offline && (
                <button
                  className="rf-flat rf-practice-link"
                  onClick={() => void tryPractice(false)}
                >
                  <ScanLine /> Investigate a faint status
                </button>
              )}
            </div>
            <div className="rf-paper" aria-hidden="true">
              <div className="rf-stub">
                <span>KITE &amp; LOOM</span>
                <span>RETURN</span>
              </div>
              <div className="rf-stub">
                Approved <b>₹400</b>
              </div>
              <div className="rf-stub">
                Credited <b>₹250</b>
              </div>
              <div className="rf-stub">
                Initiated <b>₹150</b>
              </div>
              <div className="rf-cut" />
              <div className="rf-stub">
                Still to trace <b>₹150</b>
              </div>
              <small>Fictional example · INR</small>
            </div>
          </section>
        ) : (
          <>
            <div className="rf-between rf-tool">
              <h1 className="rf-eyebrow" tabIndex={-1} id="rf-top">
                <Layers />
                Refund Investigator
              </h1>
              <div className="rf-actions">
                {frames.current.length > 0 && (
                  <button disabled={!!busy} onClick={undo}>
                    <Undo2 /> Undo
                  </button>
                )}
                {sample && <button onClick={() => reset()}>Use my screenshots</button>}
                {!sample && <button onClick={() => reset(startExamples)}>Try example</button>}
                <button disabled={docs.length >= maxDocs} onClick={() => picker.current?.click()}>
                  <Plus />
                  Add screenshots
                </button>
              </div>
            </div>
            {guided && !busy && docs.length === 2 && (
              <section
                id="rf-comparison"
                tabIndex={-1}
                className="rf-lesson"
                aria-label="Reader comparison"
              >
                <div>
                  <div className="rf-eyebrow">
                    <ScanLine /> Faint status · live practice
                  </div>
                  {baseline ? (
                    <>
                      <h2>What changed?</h2>
                      {statusReading && (
                        <p>
                          VisionPsy2 read <q>{statusReading.raw}</q> in the status area.
                        </p>
                      )}
                      <p>
                        <b>OCR only</b> · {compare(baseline)}
                      </p>
                      <p>
                        <b>
                          {Object.keys(changes).length
                            ? 'Current review with edits'
                            : 'Assisted review'}
                        </b>{' '}
                        · {compare(result)}
                      </p>
                    </>
                  ) : (
                    <>
                      <h2>Did the money arrive?</h2>
                      <p>
                        Look at the bank entry. A matching amount alone cannot tell you whether the
                        credit is complete.
                      </p>
                    </>
                  )}
                </div>
                <div className="rf-actions">
                  <button
                    onClick={() =>
                      inspect(
                        rows.find((r) => r.event.status !== 'approved') ?? rows.at(-1),
                        'status',
                      )
                    }
                  >
                    Inspect status
                  </button>
                  {!baseline && (
                    <button
                      className="rf-primary"
                      onClick={() => {
                        setMode('assisted')
                        chooseEngine(true)
                        focus('rf-reader')
                      }}
                    >
                      Compare with VisionPsy2 <ArrowDown />
                    </button>
                  )}
                </div>
              </section>
            )}
            {study && (
              <section className="rf-study">
                <h2>Independent practice · Fictional packet</h2>
                <p>
                  Inspect both sources. Is the credit short, exact, higher or unclear? Check one
                  amount against the screenshot, then record your answer below.
                </p>
              </section>
            )}
            {sample && (
              <p className="rf-saved">
                {docs.some((d) => d.saved)
                  ? 'Saved model response · VisionPsy2 490M + OCR'
                  : 'New reading'}{' '}
                · Fictional screenshots
              </p>
            )}
            {!sample && docs.some((d) => d.sample) && (
              <p className="rf-warn">
                This case mixes fictional and uploaded pages. Clear the case before checking your
                own refund.
              </p>
            )}
            {!docs.length && (
              <div className="rf-drop">
                <FileImage />
                <h2>Add your screenshots</h2>
                <p>
                  Start with the approval and a statement. A matching payment can show which account
                  the approval refers to.
                </p>
                <button className="rf-primary" onClick={() => picker.current?.click()}>
                  <Upload />
                  Choose files
                </button>
                <p>Or drop or paste PNG or JPEG images here.</p>
                {!busy && !offline && mode === 'ocr' && (
                  <div className="rf-practice-pair">
                    <small>Two fictional cases · read the original pixels</small>
                    <div className="rf-actions">
                      <button onClick={() => void tryPractice(false)}>Faint status A</button>
                      <button onClick={() => void tryPractice(true)}>Faint status B</button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="rf-message" role="status">
              {busy || notice}
            </div>
            {busy && docs.some((d) => d.ready && d.read.raw) && (
              <p className="rf-provisional">
                Preliminary · {docs.filter((d) => d.ready).length} of {docs.length} pages read.{' '}
                {rows
                  .filter((r) => r.event.status === 'approved' && r.event.amount !== null)
                  .map((r) => amountLabel(r.event.amount) + ' approval found. ')
                  .join('')}{' '}
                Checking the evidence before calculating a final gap.
              </p>
            )}
            {busy && (
              <button className="rf-cancel" onClick={cancel}>
                Cancel reading
              </button>
            )}
            {docs.length > 0 && !busy && (
              <section className="rf-results" aria-label="Refund breakdown" aria-live="polite">
                {!result.groups.length && (
                  <div className="rf-result">
                    <h2>Approval needed</h2>
                    <p>{result.questions[0]}</p>
                  </div>
                )}
                {result.groups.map((g, i) => {
                  const select = (kind: string) =>
                    rows.find((r) =>
                      result.rows.some(
                        (d) => d.id === r.event.id && d.groupId === g.id && d.disposition === kind,
                      ),
                    )
                  const approval = rows.find((r) => r.event.id === g.id)
                  const otherOrder =
                    approval &&
                    rows.find(
                      ({ event }) =>
                        event.group &&
                        event.group === approval.event.group &&
                        event.order &&
                        approval.event.order &&
                        event.order !== approval.event.order &&
                        result.rows.some(
                          (r) =>
                            r.id === event.id &&
                            (g.state === 'review'
                              ? r.reason === orderConflict && g.questions.includes(orderConflict)
                              : r.disposition === 'excluded'),
                        ),
                    )
                  const target =
                    select('review') ?? select('pending') ?? select('counted') ?? approval
                  const end =
                    g.state === 'exact'
                      ? 'gap in these screenshots'
                      : g.state === 'gap'
                        ? 'still unaccounted for in these screenshots'
                        : 'in excess of the approval'
                  return (
                    <div className="rf-result" key={g.id}>
                      {result.groups.length > 1 && (
                        <small>
                          Refund {i + 1} · {g.destination}
                        </small>
                      )}
                      <div className="rf-between">
                        <h2>
                          {g.gap === null ? (
                            'Review needed before a final amount'
                          ) : (
                            <>
                              <button className="rf-sum" onClick={() => inspect(target)}>
                                {amountLabel(Math.abs(g.gap))}
                              </button>{' '}
                              {end}
                            </>
                          )}
                        </h2>
                        {isExample &&
                          !docs.some((d) => d.sample === 'posted') &&
                          docs.length < maxDocs && (
                            <button className="rf-primary" onClick={() => addExample('posted')}>
                              <Plus />
                              Add posted ₹150
                            </button>
                          )}
                      </div>
                      <div className="rf-totals">
                        <button onClick={() => inspect(approval)}>
                          <b>{amountLabel(g.approved)}</b> approved
                        </button>
                        <button onClick={() => inspect(select('counted') ?? target)}>
                          <b>{amountLabel(g.credited)}</b> shown credited
                        </button>
                        <button
                          onClick={() =>
                            inspect(select('pending') ?? select('superseded') ?? target, 'status')
                          }
                        >
                          <b>{amountLabel(g.initiated)}</b>{' '}
                          {select('pending')?.event.status === 'pending' ? 'pending' : 'initiated'}
                        </button>
                      </div>
                      <p>
                        {otherOrder ? (
                          <>
                            {g.state === 'review'
                              ? orderConflict
                              : 'Another order shows this refund ID. Its row was excluded. Check both order IDs before using the amount.'}{' '}
                            <button className="rf-link" onClick={() => inspect(approval, 'order')}>
                              Inspect approved order
                            </button>{' '}
                            <button
                              className="rf-link"
                              onClick={() => inspect(otherOrder, 'order')}
                            >
                              Inspect other order
                            </button>
                          </>
                        ) : (
                          (((g.state === 'review' && select('review')?.event.issues[0]) ||
                            g.questions[0]) ??
                          (g.state === 'excess'
                            ? 'Compare the extra credit with the approval and check the references.'
                            : g.initiated
                              ? 'Initiated means the transfer has started. Only a posted credit counts toward the refund.'
                              : g.state === 'exact'
                                ? 'Distinct credits match the approval. Check the source rows below.'
                                : 'Ask for the remaining posting reference or add the next statement.'))
                        )}
                      </p>
                      {g.state === 'review' &&
                        rows.some(
                          ({ event: a }) =>
                            a.posting &&
                            a.status === 'posted' &&
                            rows.some(
                              ({ event: b }) =>
                                a.posting === b.posting &&
                                b.status === 'posted' &&
                                a.order &&
                                b.order &&
                                a.order !== b.order,
                            ),
                        ) && (
                          <p className="rf-warn">
                            Two orders show the same posting ID. Check the order on each screenshot
                            and remove the unrelated page before continuing.
                          </p>
                        )}
                      {g.state === 'review' && (
                        <div className="rf-actions">
                          <button
                            className="rf-flat"
                            onClick={() =>
                              otherOrder
                                ? inspect(otherOrder, 'order')
                                : inspect(target, target?.disputed[0] ?? 'amount')
                            }
                          >
                            Check disputed evidence
                          </button>
                          <button className="rf-flat" onClick={() => picker.current?.click()}>
                            Attach clearer image
                          </button>
                        </div>
                      )}
                      {result.rows.filter((d) => d.groupId === g.id && d.disposition === 'counted')
                        .length > 1 && (
                        <div className="rf-actions rf-parts">
                          <small>Credits counted</small>
                          {rows
                            .filter((r) =>
                              result.rows.some(
                                (d) =>
                                  d.id === r.event.id &&
                                  d.groupId === g.id &&
                                  d.disposition === 'counted',
                              ),
                            )
                            .map((r) => (
                              <button key={r.event.id} onClick={() => inspect(r)}>
                                Page {(r.event.page ?? 0) + 1} · {amountLabel(r.event.amount)}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )
                })}
                {isExample && (
                  <div className="rf-actions rf-variants">
                    {(
                      [
                        ['copy', 'Add resized copy'],
                        ['unrelated', 'Try different order'],
                        ['cropped', 'Try cropped amount'],
                      ] as const
                    ).map(([k, name]) => (
                      <button
                        key={k}
                        disabled={docs.some((d) => d.sample === k) || docs.length >= maxDocs}
                        onClick={() => addExample(k)}
                      >
                        {name}
                      </button>
                    ))}
                    <button className="rf-flat" onClick={() => reset(startExamples)}>
                      Reset example
                    </button>
                  </div>
                )}
              </section>
            )}
            {!busy && docs.some((d) => d.stats?.routes.length) && (
              <details className="rf-mode">
                <summary>
                  Compare reads · {callCount} model {callCount === 1 ? 'call' : 'calls'} ·{' '}
                  {docs.reduce((n, d) => n + (d.stats?.hits ?? 0), 0)} cached
                </summary>
                {baseline && (
                  <>
                    <p>OCR only, before edits · {compare(baseline)}</p>
                    <p>
                      Current review{Object.keys(changes).length ? ' including edits' : ''} ·{' '}
                      {compare(result)}
                    </p>
                  </>
                )}
                {docs.flatMap(
                  (d, i) =>
                    d.stats?.routes.map((r, j) => (
                      <p key={i + '-' + j}>
                        Page {i + 1} · {r.kind} · {r.state} · {r.reason}
                      </p>
                    )) ?? [],
                )}
              </details>
            )}
            <details
              className="rf-mode"
              id="rf-reader"
              tabIndex={-1}
              open={!sample || guided || ai || undefined}
            >
              <summary>
                <ScanLine />
                {offline ? 'Offline · Manual entry' : modes[mode] + ' · Reader settings'}
              </summary>
              {offline ? (
                <p>
                  Saved examples and manual entry work from disk. Use a local server for OCR and
                  live AI.
                </p>
              ) : (
                <>
                  <label>
                    Reader mode
                    <select
                      disabled={!!busy}
                      value={mode}
                      onChange={(e) => setMode(e.target.value as Source)}
                    >
                      {Object.entries(modes).map(([k, name]) => (
                        <option value={k} key={k}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {ai && (
                    <>
                      {!phone && (
                        <label>
                          VisionPsy2 engine
                          <select
                            disabled={!!busy}
                            value={cpu ? 'cpu' : 'gpu'}
                            onChange={(e) => chooseEngine(e.target.value === 'cpu')}
                          >
                            <option value="cpu">490M · CPU · no WebGPU needed</option>
                            <option value="gpu">850M · WebGPU · converted</option>
                          </select>
                        </label>
                      )}
                      <p>
                        {cpu
                          ? (phone ? 'Mobile uses' : 'This browser uses') +
                            ' VisionPsy2 490M on CPU. Allow about 358 MB for the model and up to 17 MB for the runtime.'
                          : 'Desktop uses a converted VisionPsy2 850M model. Allow about 810 MB for the model and 28 MB for the runtime. WebGPU with shader-f16 is required.'}{' '}
                        Your browser requests the model from Hugging Face. Use Wi-Fi. Downloads can
                        repeat.
                      </p>
                      <p>
                        {mode === 'assisted'
                          ? 'OCR reads all pages first. VisionPsy2 checks unclear fields only, up to four close-ups per case. If the model is unavailable, retry or switch to OCR only.'
                          : 'Evaluation mode. Reads the whole image without OCR or automatic crops.'}
                      </p>
                      {!cpu && <DeviceAdvice />}
                      {guided && mode === 'assisted' && (
                        <p className="rf-guide-note">
                          To compare these images, allow the local reader and choose{' '}
                          <b>Read all pages</b>. When OCR finds every field the model can skip the
                          check.
                        </p>
                      )}
                      <label className="rf-check">
                        <input
                          type="checkbox"
                          checked={consent}
                          aria-label="Allow local VisionPsy2"
                          onChange={(e) => {
                            agree(e.target.checked)
                            if (!e.target.checked) {
                              work.release()
                              requestExtra(false)
                              reading('')
                            }
                          }}
                        />
                        Allow local VisionPsy2 for this case
                      </label>
                      {mode === 'assisted' && consent && (
                        <label className="rf-check">
                          <input
                            type="checkbox"
                            checked={extraCheck}
                            disabled={!!busy}
                            onChange={(e) => requestExtra(e.target.checked)}
                          />
                          Also check the first clear transfer
                        </label>
                      )}
                    </>
                  )}
                  {!!docs.length && mode !== 'manual' && (
                    <>
                      <p>
                        Re-reading keeps edits on unchanged rows. If the source changes, review it
                        again or use Undo.
                      </p>
                      <button disabled={!!busy || !allowed} onClick={() => reread(docs)}>
                        Read all pages
                      </button>
                    </>
                  )}
                </>
              )}
              <p>
                English · INR · 12 images up to 32 MiB total · 4 MiB and 8 MP per image. Hide
                unrelated details first. The app cannot verify bank activity.
              </p>
            </details>
            {doc && row && (
              <>
                <div className="rf-pages" role="group" aria-label="Page thumbnails">
                  {docs.map((d, i) => (
                    <button
                      aria-label={'Page ' + (i + 1)}
                      key={d.id}
                      aria-pressed={d.id === doc.id}
                      onClick={() => {
                        setChosen(d.id + '-0')
                        chooseField('amount')
                      }}
                    >
                      <img alt="" src={d.url} loading="lazy" />
                      {i + 1}
                    </button>
                  ))}
                </div>
                <div className="rf-actions rf-tools">
                  <button
                    disabled={pos === 0 || !!busy}
                    aria-label="Move page earlier"
                    onClick={() => shift(-1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    disabled={pos === docs.length - 1 || !!busy}
                    aria-label="Move page later"
                    onClick={() => shift(1)}
                  >
                    <ArrowDown />
                  </button>
                  <button onClick={() => replacement.current?.click()}>Replace page</button>
                  <button onClick={remove}>
                    <Trash2 />
                    Remove page
                  </button>
                </div>
                <div className="rf-columns">
                  <div>
                    <h2 tabIndex={-1} id="rf-evidence">
                      Evidence <small>· {rows.length} records</small>
                    </h2>
                    <div className="rf-chain">
                      {rows.map((r) => {
                        const e = r.event,
                          dec = result.rows.find((d) => d.id === e.id)!
                        return (
                          <button
                            key={e.id}
                            aria-pressed={row.event.id === e.id}
                            onClick={() => inspect(r)}
                          >
                            <span>
                              <small>
                                Page {(e.page ?? 0) + 1} · {statusName(dec.disposition)}
                                {changes[e.id] ? ' · Reviewed' : ''}
                              </small>
                              <b>
                                {statusName(e.status)}
                                {e.posting ? ' · ' + e.posting : ''}
                              </b>
                            </span>
                            <strong>{amountLabel(e.amount)}</strong>
                            <ChevronRight />
                            <span>
                              {changes[e.id]?.manualGroup ? 'Manual link · ' : ''}
                              {dec.reason}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <Viewer
                    key={
                      row.event.id +
                      field +
                      JSON.stringify(changes[row.event.id]) +
                      doc.read.source +
                      String(doc.saved)
                    }
                    row={row}
                    rows={rows}
                    doc={doc}
                    decision={result.rows.find((d) => d.id === row.event.id)!}
                    field={field}
                    chooseField={chooseField}
                    correction={changes[row.event.id]}
                    update={(c) => update(row.event.id, c)}
                    close={() => focus('rf-evidence')}
                    scan={(only, region) => reread([doc], only, region)}
                    busy={!!busy}
                    canRead={allowed && mode !== 'manual'}
                    ai={ai}
                    useAi={() => {
                      setMode('assisted')
                      focus('rf-reader')
                    }}
                  />
                </div>
                {!busy && (
                  <section className="rf-report">
                    <h2>Follow up with the merchant</h2>
                    <p>{summary.note}</p>
                    <div className="rf-actions">
                      <button onClick={note}>
                        <Check />
                        Copy note
                      </button>
                      <button onClick={() => download(summary.html, 'html')}>
                        <FileDown />
                        Download HTML
                      </button>
                      <button onClick={() => download(summary.json, 'json')}>Download JSON</button>
                    </div>
                    <small>
                      Reports contain amounts and decisions with local aliases. No screenshots,
                      original IDs or raw answers. Open the HTML offline to print.
                    </small>
                  </section>
                )}
                {study && (
                  <section className="rf-study">
                    <h2>Record your answer</h2>
                    <div className="rf-actions">
                      {['gap', 'exact', 'excess', 'review'].map((v, i) => (
                        <button
                          key={v}
                          aria-pressed={study.answer === v}
                          onClick={() =>
                            trial({
                              ...study,
                              answer: v,
                              seconds: Math.round((performance.now() - study.started) / 1000),
                            })
                          }
                        >
                          {['Short', 'Exact', 'Higher', 'Unclear'][i]}
                        </button>
                      ))}
                    </div>
                    <label>
                      Optional feedback
                      <select value={feedback} onChange={(e) => rate(e.target.value)}>
                        <option value="skip">Skip</option>
                        <option value="clear">Clear</option>
                        <option value="source">Could not find a source</option>
                        <option value="math">Calculation unclear</option>
                        <option value="editing">Editing was difficult</option>
                      </select>
                    </label>
                    <p>
                      Local only. The download contains your answer, outcome, seconds, corrections
                      and feedback category. No identity or upload.
                    </p>
                    <button onClick={reportStudy}>Download anonymous task</button>
                  </section>
                )}
              </>
            )}
          </>
        )}
        <footer className="rf-between">
          <small>Mirage Lens · On-device review</small>
          <Exercise disabled={!!busy} />
          <button className="rf-flat" onClick={() => reset(packet(), true)}>
            Try volunteer exercise ↗
          </button>
        </footer>
      </div>
    </main>
  )
}

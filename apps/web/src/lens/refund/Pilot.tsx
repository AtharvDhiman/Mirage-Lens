import { useEffect, useRef, useState } from 'react'
import { download, LocalCase, offline } from './session'
import {
  build,
  checkDevice,
  duration,
  engine,
  randomOrder,
  readPacket,
  studyURL,
  type Scan,
  type Trial,
} from './pilotReader'
import studyQR from '../../../../../tools/vision/investigate/refunds/pilot/study.png'
import './pilot.css'

const choices = {
  match: 'Credited to the approved account',
  wrong: 'Different account',
  pending: 'Not yet posted',
  unclear: 'Cannot tell',
}
const needs = {
  statement: 'A completed entry for the approved account',
  posted: 'A posted status for this pending entry',
  amount: 'A matching amount alone',
  none: 'No more evidence',
}
const issues = {
  stopped: 'Reading stopped. This attempt will stay in the results.',
  'scan-failed': 'The text scan could not finish.',
  'model-failed': 'The visual check failed. The original text scan remains available.',
  'no-target': 'The reader could not isolate one row. No visual answer was used.',
  ready: '',
}
type Answer = keyof typeof choices
type Need = keyof typeof needs
type RecordRow = Trial & {
  status: Scan['status']
  first: Answer | null
  answer: Answer | null
  changes: number
  need: Need | null
  loadMs: number
  answerMs: number
  difficulty: string
}
type Review = Scan & { started: number }
const labels = ['Account mismatch', 'Pending entry', 'Matching credit']
const time = (ms: number) => (ms / 1000).toFixed(1) + ' s'

function reportBrowser() {
  const agent = navigator.userAgent
  if (/Edg[AiOS]*\//.test(agent)) return 'edge'
  if (/Firefox|FxiOS/.test(agent)) return 'firefox'
  if (/Chrome|CriOS/.test(agent)) return 'chrome'
  return /Safari/.test(agent) ? 'safari' : 'other'
}

function Export({ data, device }: { data: object; device: boolean }) {
  const [agree, setAgree] = useState(false)
  const text = JSON.stringify(data, null, 2)
  return (
    <section className="rp-panel">
      <h2>Your anonymous copy</h2>
      <p>
        Review the file first. It contains a random session code and the build version. No account
        numbers, pictures or names are included.
      </p>
      <details>
        <summary>Preview anonymous JSON</summary>
        <pre>{text}</pre>
      </details>
      <label className="rp-check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I want
        to save this anonymous result on this device.
      </label>
      <button
        className="rf-primary"
        disabled={!agree}
        onClick={() => download(text, 'json', device ? 'mirage-device-v1' : 'mirage-pilot-v2')}
      >
        Download anonymous result
      </button>
      <p>
        Nothing is sent. To opt in to analysis, hand the file privately to the project owner or use
        a private channel you already share. Keep it off public issues. If you have no private way
        to return it, keep or delete it. A reset clears this page only.
      </p>
    </section>
  )
}

export function Pilot({ device }: { device: boolean }) {
  const active = useRef<LocalCase | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const started = useRef(0)
  const [source, setSource] = useState('')
  const [prior, setPrior] = useState('')
  const [consent, setConsent] = useState(false)
  const [vision, setVision] = useState(false)
  const [session, setSession] = useState('')
  const [runtime, setRuntime] = useState('')
  const [order, setOrder] = useState<Trial[]>([])
  const [rows, setRows] = useState<RecordRow[]>([])
  const [progress, setProgress] = useState('')
  const [review, setReview] = useState<Review>()
  const [answers, setAnswers] = useState<{
    first: Answer | null
    answer: Answer | null
    changes: number
  }>({ first: null, answer: null, changes: 0 })
  const [need, setNeed] = useState<Need | null>(null)
  const [difficulty, setDifficulty] = useState('skip')
  const [diagnostics, setDiagnostics] = useState<Awaited<ReturnType<typeof checkDevice>>>()
  const [diagnosticError, setDiagnosticError] = useState(false)
  const current = order[rows.length]
  const finished = !!diagnostics || rows.length === 2
  const busy = !!session && !finished && !review && !diagnosticError

  function release() {
    active.current?.clear()
    active.current = null
  }
  useEffect(() => release, [])
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [current, finished, review, session, diagnosticError])
  function reset() {
    release()
    setSource('')
    setPrior('')
    setConsent(false)
    setVision(false)
    setSession('')
    setRuntime('')
    setOrder([])
    setRows([])
    setProgress('')
    setReview(undefined)
    setAnswers({ first: null, answer: null, changes: 0 })
    setNeed(null)
    setDifficulty('skip')
    setDiagnostics(undefined)
    setDiagnosticError(false)
  }
  async function begin(trial?: Trial) {
    const work = new LocalCase()
    active.current = work
    started.current = performance.now()
    setRuntime(vision ? engine(work) : 'ocr')
    setProgress('Reading fictional examples…')
    const update = (message: string) => {
      if (active.current === work) setProgress(message)
    }
    if (device) {
      try {
        const data = await checkDevice(work, vision, update)
        if (active.current === work) setDiagnostics(data)
      } catch {
        if (active.current === work) setDiagnosticError(true)
      } finally {
        if (active.current === work) release()
      }
    } else if (trial) {
      const scan = await readPacket(work, trial, update)
      if (active.current === work) setReview({ ...scan, started: performance.now() })
    }
  }
  function start() {
    const plan = device ? [] : randomOrder()
    setOrder(plan)
    setSession(crypto.randomUUID())
    void begin(plan[0])
  }
  function stop() {
    release()
    if (device) {
      setDiagnosticError(true)
      return
    }
    setReview({
      docs: [],
      status: 'stopped',
      ms: duration(started.current),
      visualMs: [],
      started: performance.now(),
    })
  }
  function submit() {
    if (!review || !current) return
    release()
    setRows([
      ...rows,
      {
        ...current,
        ...answers,
        need,
        difficulty,
        status: review.status,
        loadMs: review.ms,
        answerMs: duration(review.started),
      },
    ])
    setAnswers({ first: null, answer: null, changes: 0 })
    setDifficulty('skip')
    setNeed(null)
    setReview(undefined)
    if (rows.length === 0) void begin(order[1])
  }
  const title = finished
    ? 'Your results'
    : device
      ? 'Check this device'
      : current
        ? 'Case ' + (rows.length + 1) + ' of 2'
        : 'Where did the refund go?'
  const header = { build, session, runtime, source: navigator.webdriver ? 'automation' : source }
  const canAnswer = !!review && review.docs.length === 2
  return (
    <main className="rf rp" data-experience="">
      <div className="rf-wrap">
        <header className="rf-between rf-brand">
          <a href="#/refund">
            <img alt="" src="./mirage.svg" />
            Mirage Lens
          </a>
          {session ? (
            <button type="button" onClick={reset}>
              {finished ? 'Clear results' : 'Withdraw and clear'}
            </button>
          ) : (
            <a href={device ? '#/refund/study' : '#/refund/device'}>
              {device ? 'Volunteer study' : 'Device check'} ↗
            </a>
          )}
        </header>
        <span className="rf-eyebrow">
          {device ? 'Device check · Fictional data' : 'Compare two scans · Voluntary study 02'}
        </span>
        <h1 tabIndex={-1} ref={heading}>
          {title}
        </h1>
        {offline ? (
          <p>
            For fresh scans, open{' '}
            <a href={device ? studyURL.replace('/study', '/device') : studyURL}>the hosted study</a>
            . The offline file provides saved examples.
          </p>
        ) : !session ? (
          <div className="rp-grid">
            <section className="rp-panel">
              <h2>{device ? 'Three local checks' : 'Take part or practise'}</h2>
              <p>
                {device
                  ? 'Read three pairs of fictional screenshots on this browser. Check an account mismatch, a pending credit and an exact match. Optionally run the same visual question twice to compare first and warm times.'
                  : 'Read two fictional refund cases in random order. Compare the approval with the bank entry. Choose what happened and which record you still need. One scan adds a visual check. Allow a few minutes.'}
              </p>
              <p>
                {device
                  ? 'The result records only your test category, browser family, day, runtime and check results. A browser check cannot certify a physical phone.'
                  : 'We measure scan time, answer time, changes of choice and failed attempts. No personal records are needed. You can withdraw at any point. Going back clears this session.'}
              </p>
              {navigator.webdriver && (
                <p className="rp-note">Automation detected. This session counts as a dry run.</p>
              )}
              <label>
                {device ? 'Test setup' : 'Participation'}
                <select value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="">Choose one</option>
                  {device ? (
                    <>
                      <option value="android">Physical Android phone</option>
                      <option value="iphone">Physical iPhone</option>
                      <option value="desktop">Desktop browser</option>
                      <option value="emulated">Emulated phone</option>
                    </>
                  ) : (
                    <>
                      <option value="practice">Practice or project team</option>
                      <option value="independent">I am an independent volunteer</option>
                    </>
                  )}
                </select>
              </label>
              {!device && (
                <label>
                  Have you seen these cases before?
                  <select value={prior} onChange={(e) => setPrior(e.target.value)}>
                    <option value="">Choose one</option>
                    <option value="first">First time</option>
                    <option value="seen">Seen before</option>
                    <option value="unsure">Unsure</option>
                  </select>
                </label>
              )}
              <label className="rp-check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I agree to this local {device ? 'diagnostic' : 'exercise'}. Saving or returning my
                result is optional.
              </label>
              <label className="rp-check">
                <input
                  type="checkbox"
                  checked={vision}
                  onChange={(e) => setVision(e.target.checked)}
                />
                {device ? 'Optional · ' : ''}Allow VisionPsy2 on this device. The first download
                from Hugging Face can be about 375 MB on mobile or 838 MB on desktop. Use unmetered
                Wi-Fi.
              </label>
              <button
                className="rf-primary"
                disabled={!source || !consent || (!device && (!vision || !prior))}
                onClick={start}
              >
                {device ? 'Run device checks' : 'Start two cases'}
              </button>
            </section>
            <aside className="rp-aside">
              <a href={studyURL}>
                <img
                  src={studyQR}
                  alt="Open the public volunteer study on another device"
                  width="152"
                  height="152"
                />
              </a>
              <h2>Try it on your phone</h2>
              <p>
                Scan to open a new volunteer session. The code contains the public study link only.
              </p>
              <p>
                No upload or sign-in. Reading runs on your device. The site and model host may see
                network requests for their files. Model files can stay cached.
              </p>
              <a href="#/refund">Back to Refund Investigator</a>
            </aside>
          </div>
        ) : busy ? (
          <section className="rp-panel">
            <p role="status">{progress}</p>
            <button onClick={stop}>Stop reading</button>
          </section>
        ) : diagnosticError ? (
          <section className="rp-panel">
            <p role="alert">Checks stopped or unavailable. No completed result was recorded.</p>
            <button onClick={reset}>Start over</button>
          </section>
        ) : current && review ? (
          <>
            <p className="rp-note" role="status">
              {current.arm === 'ocr' ? 'Plain text scan' : 'Text scan + visual check'} ·{' '}
              {time(review.ms)} loading. {issues[review.status]}
            </p>
            {canAnswer && (
              <>
                <div className="rp-pages">
                  {review.docs.map((doc, i) => (
                    <section className="rp-panel" key={doc.id}>
                      <h2>{i === 0 ? 'Approval' : 'Bank entry'}</h2>
                      <a href={doc.url} target="_blank" rel="noreferrer">
                        <img
                          src={doc.url}
                          alt={
                            'Open fictional ' +
                            (i === 0 ? 'approval' : 'bank entry') +
                            ' at full size in a new tab'
                          }
                        />
                      </a>
                      <details open>
                        <summary>Text scan</summary>
                        <pre>{doc.read.raw || 'Unreadable'}</pre>
                      </details>
                      {doc.read.visual?.map((v) => (
                        <div key={v.identity}>
                          <h3>VisionPsy2 · {v.kind}</h3>
                          <pre>{v.raw}</pre>
                        </div>
                      ))}
                    </section>
                  ))}
                </div>
                <section className="rp-panel">
                  <fieldset>
                    <legend>What does the bank entry show?</legend>
                    {(Object.keys(choices) as Answer[]).map((value) => (
                      <label key={value} className="rp-check">
                        <input
                          type="radio"
                          name="answer"
                          value={value}
                          checked={answers.answer === value}
                          onChange={() =>
                            setAnswers((p) => ({
                              answer: value,
                              first: p.first ?? value,
                              changes: p.changes + Number(!!p.answer && p.answer !== value),
                            }))
                          }
                        />
                        {choices[value]}
                      </label>
                    ))}
                  </fieldset>
                  <fieldset>
                    <legend>What would you ask for next?</legend>
                    {(Object.keys(needs) as Need[]).map((value) => (
                      <label key={value} className="rp-check">
                        <input
                          type="radio"
                          name="need"
                          value={value}
                          checked={need === value}
                          onChange={() => setNeed(value)}
                        />
                        {needs[value]}
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    What was difficult? Optional
                    <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                      <option value="skip">Skip</option>
                      <option value="clear">Nothing</option>
                      <option value="account">Comparing accounts</option>
                      <option value="status">Reading the status</option>
                      <option value="loading">Waiting for a scan</option>
                      <option value="action">Deciding what to ask for</option>
                    </select>
                  </label>
                </section>
              </>
            )}
            <button
              className="rf-primary"
              onClick={submit}
              disabled={canAnswer && (!answers.answer || !need)}
            >
              {rows.length ? 'Finish study' : 'Next case'}
            </button>
          </>
        ) : (
          finished && (
            <>
              {diagnostics ? (
                <section className="rp-panel">
                  <h2>Device results</h2>
                  <p>
                    Build <code>{build.slice(0, 8)}</code> ·{' '}
                    {diagnostics.filter((d) => d.passed).length}/3 checks passed
                  </p>
                  <p>
                    Reader selected · {runtime}. A completed scan is not proof of a real bank
                    payment.
                  </p>
                  {diagnostics.map((d) => (
                    <div key={d.packet} className="rp-test">
                      <b>
                        {labels[d.packet - 1]} · {d.passed ? 'Passed' : 'Review needed'}
                      </b>
                      <p>
                        {time(d.loadMs)} load time. {issues[d.status]}
                      </p>
                      {d.visualMs.length > 0 && (
                        <p>Fresh visual calls · {d.visualMs.map(time).join(' then ')}</p>
                      )}
                    </div>
                  ))}
                  {diagnostics.every((d) => d.visualMs.length === 0) && (
                    <p>No live model answer. Only the text scan was checked.</p>
                  )}
                  <a href="./check/">Run general browser checks ↗</a>
                </section>
              ) : (
                <section className="rp-panel">
                  <h2>Two attempts · {header.source}</h2>
                  {rows.map((r, index) => (
                    <div className="rp-test" key={r.packet}>
                      <b>
                        {index + 1}. {r.arm === 'ocr' ? 'Plain text' : 'Visual check'} ·{' '}
                        {r.answer ? choices[r.answer] : 'No response'}
                      </b>
                      <p>
                        {r.need ? needs[r.need] + ' · ' : ''}
                        {time(r.loadMs)} loading · {time(r.answerMs)} answering · {r.changes} answer
                        changes
                      </p>
                      {r.status !== 'ready' && <p>{issues[r.status]}</p>}
                    </div>
                  ))}
                  <p>
                    The second case may be easier after practice. Failed scans stay in the result
                    even if you answered from the picture.
                  </p>
                </section>
              )}
              <Export
                device={device}
                data={
                  diagnostics
                    ? {
                        ...header,
                        schema: 'mirage-device-v1',
                        browser: reportBrowser(),
                        day: new Date().toISOString().slice(0, 10),
                        checks: diagnostics,
                      }
                    : { ...header, schema: 'mirage-refund-comparison-v2', prior, results: rows }
                }
              />
            </>
          )
        )}
      </div>
    </main>
  )
}

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Crop,
  Download,
  FileSearch,
  Focus,
  Github,
  ImageUp,
  LockKeyhole,
  Maximize2,
  MessageCircle,
  Play,
  RotateCcw,
  ScanLine,
  Send,
  TriangleAlert,
  X,
  ZoomIn,
} from 'lucide-react'
import receipt from '../../../../tools/vision/investigate/receipt.png'
import transfer from '../../../../tools/vision/investigate/transfer.png'
import trade from '../../../../tools/vision/investigate/trade.png'
import cropped from '../../../../tools/vision/investigate/cropped.png'
import saved from '../../../../tools/vision/investigate/answers.json'
import locations from './locations.json'
import runData from '../../../../tools/vision/investigate/run.json'
import { reviewCase, checkResponse, layoutSuggestion } from './safety'
import { compareFieldValues, answer, type Kind } from './audit'
import {
  evidence,
  expand,
  exportReport,
  regionStyle,
  verdict,
  sources as baseSources,
  kinds,
  cropPrompt,
  askPrompt,
  fullPrompt,
  type Scan,
  type Note,
  type Source,
} from './investigation'
import { VisionSession, scanText, type Region } from './ocr'
import { checkPreview, qualityNotes } from './review'
import { validateScreenshot } from './file'
import { PairPanel } from './PairPanel'
import { Benchmark } from './Benchmark'
import { ReviewLog } from './ReviewLog'
import { ReaderBar, DeviceAdvice, ScanProgress } from './ReaderBar'
import { Feedback } from './Feedback'
import { LayoutEvidence } from './LayoutEvidence'
import { Optics } from './Optics'
import './investigator.css'

const gallery = { receipt, transfer, trade, cropped }
type Id = keyof typeof gallery
const names: Record<Id, string> = {
  receipt: 'Receipt',
  transfer: 'Transfer',
  trade: 'Trade',
  cropped: 'Cropped total',
}
const repo = 'https://github.com/AtharvDhiman/Mirage-Lens'
const examples = repo + '/tree/codex/visionpsy/tools/vision/investigate'
const offline = location.protocol === 'file:'
const first = { x: 0.04, y: 0.72, width: 0.92, height: 0.18 }
const eventPoint = (e: PointerEvent<HTMLElement>) => {
  const b = e.currentTarget.getBoundingClientRect()
  return {
    x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)),
    y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)),
  }
}
const lookup = (key: string) => (key === 'trade' ? 'return' : 'total')

export function Investigator() {
  const [id, setId] = useState<Id>('receipt')
  const [file, setFile] = useState<File>()
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [pair, setPair] = useState<'choose' | 'example' | null>(null)
  const [serial, update] = useState(0)
  const [automatic, setAutomatic] = useState(false)
  const [session] = useState(() => new VisionSession())
  useEffect(() => () => session.dispose(), [session])
  const picker = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  function show(value: Id, release = false) {
    if (release || !session.ready) setAutomatic(false)
    if (release) session.dispose()
    request.current++
    setPair(null)
    setId(value)
    setError('')
    setFile(undefined)
    update((n) => n + 1)
  }
  async function take(f: File) {
    const current = ++request.current
    setError('')
    try {
      await validateScreenshot(f)
      if (current === request.current) {
        if (!session.ready) setAutomatic(false)
        setPair(null)
        setFile(f)
        update((n) => n + 1)
      }
    } catch {
      if (current === request.current)
        setError(
          'Could not open this image. Use a PNG or JPEG up to 4 MiB and 8 megapixels. Your previous case is still open.',
        )
    }
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files[0]
      if (f?.type.startsWith('image/')) {
        e.preventDefault()
        void take(f)
      }
    }
    window.addEventListener('paste', paste)
    return () => {
      request.current++
      window.removeEventListener('paste', paste)
    }
  }, [])
  return (
    <main
      className={'mirage-lens ix' + (drag ? ' ix-hover' : '')}
      data-experience=""
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDrag(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget || !e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false)
      }}
      onDrop={(e) => {
        setDrag(false)
        if (e.defaultPrevented) return
        e.preventDefault()
        if (e.dataTransfer.files[0]) void take(e.dataTransfer.files[0])
      }}
    >
      <div className="ml-wrap">
        <div className="ml-top">
          <a className="ml-brand" href="#/investigate" aria-label="Mirage Lens home">
            <img alt="" src="./mirage.svg" /> Mirage
          </a>
          <nav aria-label="Mirage">
            <a href="#/investigate" aria-current="page">
              Lens
            </a>
            <a href="#/lens">Scorecards</a>
            <a href="#/mirage">Story</a>
            <a href={repo} aria-label="GitHub source">
              <Github />
            </a>
          </nav>
        </div>
        <div className="ml-intro">
          <div>
            <div className="ml-eyebrow">
              <ScanLine />
              Screenshot review <i /> QVAC VisionPsy2
            </div>
            <h1>
              Mirage <em>Lens</em>
            </h1>
            <p>
              Do the numbers add up? Check a receipt, transfer or trade. Trace each figure back to
              the image and ask about anything that looks off.
            </p>
            <a className="refund-home" href="#/refund">Check a refund <span aria-hidden="true">↗</span></a>
          </div>
          <Optics />
        </div>
        <div className="ix-tray">
          <div role="group" aria-label="Fictional examples" className="ix-samples">
            {(Object.keys(gallery) as Id[]).map((k) => (
              <button key={k} aria-pressed={!file && id === k} onClick={() => show(k)}>
                {names[k]}
              </button>
            ))}
          </div>
          {!offline && (
            <div className="ix-action">
              <a className="ix-play" href="https://atharvdhiman.github.io/Mirage-Lens/demo/">
                <Play /> Watch demo
              </a>
              {!pair && (
                <button className="ix-open-pair" onClick={() => setPair('choose')}>
                  Compare screenshots
                </button>
              )}
              <input
                ref={picker}
                type="file"
                accept="image/png,image/jpeg"
                hidden
                aria-label="Screenshot file"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void take(f)
                  e.target.value = ''
                }}
              />
              <button className="ix-primary" onClick={() => picker.current?.click()}>
                <ImageUp /> Upload screenshot
              </button>
            </div>
          )}
        </div>
        {error && (
          <p className="ix-warning" role="alert">
            {error}
          </p>
        )}
        <Investigation
          key={serial}
          file={file}
          openSample={take}
          id={id}
          session={session}
          automatic={automatic}
          setAutomatic={setAutomatic}
          pair={pair}
          closePair={() => setPair(null)}
          examplePair={() => {
            show('transfer')
            setPair('example')
          }}
          clear={() => show('receipt', true)}
        />
        <div className="ix-foot">
          <span>
            <LockKeyhole /> Your image stays on this device. Upload only images you have permission
            to use.
          </span>
          {!offline && (
            <a href="./check/">
              Check this device <ArrowUpRight />
            </a>
          )}
          <a href={examples}>
            Examples &amp; model runs <ArrowUpRight />
          </a>
          <a href="#/lens">
            Try scorecard replay <ArrowUpRight />
          </a>
        </div>
        <details className="ix-guide">
          <summary>
            How Lens checks the numbers <ChevronDown />
          </summary>
          <p>
            New images start with an English text scan from Tesseract. VisionPsy2 can read the whole
            image, a selected area or a question. It may miss a sign, invent a digit or follow
            misleading text. Verify its answer against the image before using it. The saved examples
            are fictional and use recorded QVAC desktop outputs.
          </p>
          <p>
            Colored boxes come from OCR line locations and guide your review. They cannot prove
            tampering. The calculator works on the selected reading and your edits. It checks
            labeled receipt totals, fees added to a transfer, and simple long trades. Confirm which
            charges apply, use decimal points and keep incomplete fields blank.
          </p>
          <p>
            Agreement cannot prove that a transfer happened, a trade was real or a screenshot is
            authentic. No bank or trading account is connected. Clearing an upload discards the
            in-page case. Closing this page releases the model. Browser caches may retain downloaded
            model files.
          </p>
          <a href={repo}>Source code and setup ↗</a>
        </details>
        <Feedback />
      </div>
    </main>
  )
}

type Job = 'scan' | 'full' | 'crop' | 'ask' | 'scanB' | 'fullB'
function Investigation({
  openSample,
  file,
  id,
  clear,
  session,
  automatic,
  setAutomatic,
  pair,
  closePair,
  examplePair,
}: {
  pair: 'choose' | 'example' | null
  closePair: () => void
  examplePair: () => void
  file?: File
  openSample: (file: File) => Promise<void>
  id: Id
  clear: () => void
  session: VisionSession
  automatic: boolean
  setAutomatic: (on: boolean) => void
}) {
  const sources = { ...baseSources, model: session.label }
  const [src, setSrc] = useState(file ? '' : gallery[id])
  const [source, select] = useState<Source>(file ? 'ocr' : 'saved')
  const [scan, setScan] = useState<Scan>(file ? { text: '', lines: [] } : locations[id])
  const [model, setModel] = useState('')
  const [busy, setBusy] = useState<Job | null>(null)
  const [progress, tell] = useState('')
  const [alert, warn] = useState('')
  const [quality, flag] = useState<string[]>([])
  const [active, pick] = useState(file ? '' : lookup(id))
  const [manual, setManual] = useState<Region>()
  const [custom, draw] = useState(false)
  const [mode, choose] = useState<Kind>()
  const [edits, edit] = useState<Record<string, string>>({})
  const [query, write] = useState('')
  const [notes, record] = useState<Note[]>([])
  const [include, share] = useState(false)
  const [warm, setWarm] = useState(session.ready)
  const [compact, setCompact] = useState(session.compact)
  const [reviewed, confirmRead] = useState(false)
  // Reverting to an earlier value is a new review. It must not restore an
  // earlier same-record confirmation or label old answers as current.
  const [revision, revise] = useState(0)
  function changeReview(next: boolean) {
    confirmRead(next)
    revise((n) => n + 1)
  }
  const history = notes.map((note) =>
    note.reviewRevision !== undefined && note.reviewRevision !== revision
      ? { ...note, author: 'Earlier answer · Reviewed fields have changed' }
      : note,
  )
  const [elapsed, setElapsed] = useState(0)
  const [ocrMs, setOcrMs] = useState<number>()
  const [aiMs, setAiMs] = useState<number>()
  const responses = useRef(new Map<string, string>())
  useEffect(() => {
    if (!busy) return
    const start = Date.now()
    const clock = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - start) / 1000)),
      1000,
    )
    return () => clearInterval(clock)
  }, [busy])
  const [loaded, ready] = useState(false)
  const [recheck, setRecheck] = useState<Note>()
  const [consent, setConsent] = useState<Job | 'auto'>()
  const [compare, showCompare] = useState(false)
  const reader = useRef<AbortController | null>(null)
  const imageB = useRef<HTMLImageElement>(null)
  const [scanB, setScanB] = useState<Scan>({ text: '', lines: [] })
  const [modelB, setModelB] = useState('')
  const [noticeB, warnB] = useState('')
  function resetB() {
    warnB('')
    setScanB({ text: '', lines: [] })
    setModelB('')
  }
  const image = useRef<HTMLImageElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const gate = useRef<HTMLDialogElement>(null)
  const startPoint = useRef<{ x: number; y: number } | null>(null)
  const oneScan = useRef(false)
  const focusPanel = useRef<HTMLDivElement>(null)
  const fieldInputs = useRef(new Map<string, HTMLInputElement>())
  const firstRead = source === 'saved' && !file ? saved[id] : source === 'model' ? model : scan.text
  const otherModel = source === 'ocr' ? model || (!file ? saved[id] : '') : scan.text
  const {
    original,
    result,
    ocr: scanResult,
    rows: compareRows,
    differences: different,
    hold,
    issues,
    required,
    canConfirm,
    corroborated,
    warnings: flags,
  } = reviewCase(
    firstRead,
    otherModel,
    edits,
    mode,
    scan,
    reviewed,
    quality.includes(qualityNotes.edge) || (!file && id === 'cropped'),
    source === 'model' && !scan.text,
  )
  const warnings = [
    ...quality,
    ...flags,
    ...(issues && reviewed && !hold
      ? [
          'Reviewer confirmed the selected fields against the image. Original reader differences are retained.',
        ]
      : []),
  ]
  const suggestion =
    Object.keys(edits).length || required.length ? undefined : layoutSuggestion(firstRead, original)
  const status = verdict(result)
  const findKey = (name: string) => result.fields.find((f) => f.key === name)
  const field = findKey(active) ?? findKey(lookup(result.kind)) ?? result.fields[0]
  const chosen = field?.key ?? ''
  const selectedLabel = field?.label ?? 'selected area'
  const { line, box } = evidence(scanResult, scan.lines, chosen)
  const rect = manual ?? (box ? expand(box) : undefined)
  const zoomRatio =
    image.current && rect && rect.height
      ? (image.current.naturalWidth * rect.width) / (image.current.naturalHeight * rect.height)
      : 6
  const conflicts = result.checks.filter((c) => c.status === 'different')
  const hasEdits = Object.keys(edits).length > 0
  useEffect(() => {
    const url = file ? URL.createObjectURL(file) : ''
    if (url) setSrc(url)
    return () => {
      reader.current?.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [file])
  function selectField(key: string) {
    pick(key)
    setManual(undefined)
    draw(false)
    setRecheck(undefined)
  }
  function changeReader(s: Source) {
    changeReview(false)
    select(s)
    selectField('')
    edit({})
    warn('')
    showCompare(false)
  }
  function stop() {
    setAutomatic(false)
    reader.current?.abort()
    reader.current = null
    setBusy(null)
    tell('')
    setWarm(false)
    session.dispose()
    responses.current.clear()
  }
  function begin(job: Job, followWithAI = false) {
    if (reader.current || (!loaded && job !== 'scanB') || offline) return
    if (job !== 'scan' && job !== 'scanB' && (!session.ready || (job === 'full' && hasEdits))) {
      setConsent(job)
      gate.current?.showModal()
      return
    }
    void run(job, followWithAI)
  }
  // Enabling the mode starts a real read of the visible image. Only a
  // successful read can arm future uploads. No preference survives reload.
  async function run(job: Job, followWithAI = false, enable = false) {
    const forB = job === 'scanB' || job === 'fullB'
    const img = forB ? imageB.current : image.current
    const notify = forB ? warnB : warn
    if (!img || reader.current || offline) return
    if (job === 'crop' && !rect) return
    const control = new AbortController()
    reader.current = control
    setElapsed(0)
    setBusy(job)
    notify('')
    tell(job === 'scan' || job === 'scanB' ? 'Reading text…' : 'Checking this device…')
    const signal = control.signal
    try {
      if (job === 'scan' || job === 'scanB') {
        const scanStart = performance.now()
        const text = await scanText(img, signal, tell)
        if (signal.aborted) return
        if (job === 'scanB') {
          setScanB(text)
          if (!text.text.trim()) warnB('No readable text in B. Try a clearer screenshot.')
          return
        }
        setOcrMs(Math.round(performance.now() - scanStart))
        changeReview(false)
        setScan(text)
        if (!text.text.trim())
          warn('No readable text found. Try VisionPsy2 or crop to a clearer area.')
        return
      }
      const question = query.trim()
      const prompt =
        job === 'full' || job === 'fullB'
          ? fullPrompt
          : job === 'crop'
            ? cropPrompt(selectedLabel)
            : askPrompt(question)
      const area = job === 'crop' ? rect : undefined
      const cacheKey = JSON.stringify([prompt, area])
      const cached = job === 'full' || job === 'fullB' ? undefined : responses.current.get(cacheKey)
      const clock = performance.now()
      const output = cached ?? (await session.run(img, prompt, signal, tell, area))
      if (signal.aborted) return
      if (job === 'fullB') {
        setModelB(output)
        setWarm(true)
        return
      }
      const duration = cached
        ? 'Reused in this case'
        : ((performance.now() - clock) / 1000).toFixed(1) + ' s'
      if (job === 'full') {
        setAiMs(Math.round(performance.now() - clock))
        if (enable) setAutomatic(true)
      } else if (!cached) {
        if (responses.current.size >= 12)
          responses.current.delete(responses.current.keys().next().value!)
        responses.current.set(cacheKey, output)
      }
      setWarm(true)
      if (job === 'full') {
        setModel(output)
        changeReader('model')
        showCompare(true)
      } else {
        const note: Note =
          job === 'crop'
            ? {
                title: 'Focused read · ' + selectedLabel,
                text: output,
                author: sources.model,
                original: field?.value || 'Unknown',
                region: rect,
              }
            : { title: question, text: output, author: sources.model }
        note.caution = duration + ' · ' + checkResponse(output, result, hold)
        record((n) => [note, ...n])
        if (job === 'crop') setRecheck(note)
        if (job === 'ask') write('')
      }
    } catch (e) {
      if (signal.aborted) return
      if (job !== 'scan' && job !== 'scanB') {
        setWarm(false)
        setAutomatic(false)
      }
      notify(
        (e instanceof Error ? e.message : 'Reader unavailable.') +
          ' You can still review the figures or ask using the extracted text.',
      )
    } finally {
      if (reader.current === control) {
        reader.current = null
        if (
          followWithAI &&
          automatic &&
          !signal.aborted &&
          session.ready &&
          (job === 'scan' || job === 'scanB')
        ) {
          // Finish OCR first so failed or cancelled GPU reads leave an independent result.
          void run(job === 'scanB' ? 'fullB' : 'full')
        } else {
          setBusy(null)
          tell('')
        }
      }
    }
  }
  function quick(question: string) {
    const response = hold
      ? 'Needs review. Confirm missing or disputed figures against the image first.'
      : answer(result, question)
    record((n) => [
      {
        title: question,
        author: 'Reviewed fields · Local lookup',
        reviewRevision: revision,
        text:
          response ??
          'I could not find this in the reviewed fields. Check the original output or ask VisionPsy2 about the image.',
      },
      ...n,
    ])
    write('')
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!startPoint.current || !custom) return
    const { x, y } = eventPoint(e),
      p = startPoint.current
    setManual({
      x: Math.min(x, p.x),
      y: Math.min(y, p.y),
      width: Math.abs(x - p.x),
      height: Math.abs(y - p.y),
    })
  }
  const validRect = rect && rect.width > 0.018 && rect.height > 0.012
  const quickQuery = result.kind === 'trade' ? 'What return is shown?' : 'What is the total?'
  const current = source === 'ocr' ? 'Text scan' : 'VisionPsy2'
  // The file appears before its image load event starts OCR. Keep the live region
  // pending in that interval so it cannot announce a review of a blank document.
  const pending = !firstRead && (busy === 'scan' || (!!file && !loaded && !alert && !offline))
  const issue = alert && (
    <p role="alert" className="ix-warning">
      {alert}
    </p>
  )
  return (
    <>
      {!offline && (
        <ReaderBar
          onScan={openSample}
          replace={!!file || !!pair || hasEdits || notes.length > 0}
          enabled={automatic}
          warm={warm}
          busy={!!busy || !loaded}
          onToggle={() => {
            if (automatic) stop()
            else {
              setConsent('auto')
              gate.current?.showModal()
            }
          }}
        />
      )}
      {pair && (
        <PairPanel
          liveLabel={session.label}
          a={{ result, source: sources[source], original, example: !file, edits }}
          src={src}
          example={pair === 'example'}
          busy={!!busy || !loaded}
          revision={revision}
          notice={noticeB}
          scan={scanB}
          model={modelB}
          image={imageB}
          close={() => {
            resetB()
            closePair()
          }}
          tryPair={examplePair}
          replace={resetB}
          read={(useModel, fresh) => begin(useModel ? 'fullB' : 'scanB', fresh)}
        />
      )}
      {session.mobile && issue}
      <button
        className={'ix-summary ' + status.tone}
        disabled={pending}
        onClick={() => {
          const target = document.getElementById('ix-findings')
          target?.focus({ preventScroll: true })
          target?.scrollIntoView({ block: 'start' })
        }}
      >
        <span>{pending ? 'Scanning…' : sources[source]}</span>
        {pending ? 'Please wait' : status.title} <ChevronDown />
      </button>
      <div className="ix-work">
        <section className="ix-left" aria-label="Source image">
          <div className="ix-bar">
            <span className="ix-kicker">
              <Focus /> {file ? 'Your screenshot' : 'Fictional example'}
            </span>
            {file && (
              <button className="ix-link" onClick={clear}>
                <X /> Clear image
              </button>
            )}
            {!file && (
              <a href={src} download={'lens-' + id + '.png'}>
                Save image <Download />
              </a>
            )}
          </div>
          <div className="ix-mat">
            {src && (
              <div
                className={'ix-image' + (custom ? ' marking' : '')}
                onPointerDown={(e) => {
                  if (!custom || busy) return
                  startPoint.current = eventPoint(e)
                  e.currentTarget.setPointerCapture(e.pointerId)
                  setRecheck(undefined)
                }}
                onPointerMove={move}
                onPointerUp={(e) => {
                  move(e)
                  startPoint.current = null
                }}
                onPointerCancel={() => {
                  startPoint.current = null
                }}
              >
                <img
                  alt={file ? 'Your uploaded screenshot' : names[id] + ' example'}
                  draggable={false}
                  ref={image}
                  src={src}
                  onLoad={(e) => {
                    ready(true)
                    flag(checkPreview(e.currentTarget).map((v) => qualityNotes[v]))
                    if (file && !oneScan.current && !offline) {
                      oneScan.current = true
                      void run('scan', true)
                    }
                  }}
                  onError={() => warn('Unable to open this image.')}
                />
                {!custom &&
                  scanResult.fields.map((f) => {
                    const { box: hitBox } = evidence(scanResult, scan.lines, f.key)
                    if (!hitBox || !findKey(f.key)) return null
                    const target = conflicts.some((c) => c.keys.at(-1) === f.key)
                    return (
                      <button
                        key={f.key}
                        className={
                          'ix-hit' +
                          (f.key === chosen ? ' selected' : '') +
                          (target ? ' problem' : '')
                        }
                        aria-label={'Locate ' + f.label}
                        aria-pressed={f.key === chosen}
                        disabled={!!busy}
                        onClick={() => selectField(f.key)}
                        style={regionStyle(expand(hitBox, 0.016, 0.014))}
                      />
                    )
                  })}
                {custom && rect && <span className="ix-drawn" style={regionStyle(rect)} />}
                {busy && <i className="ix-beam" />}
              </div>
            )}
          </div>
          <div className="ix-tools">
            <button
              className="ix-link"
              disabled={!loaded}
              onClick={() => dialog.current?.showModal()}
            >
              <Maximize2 /> Enlarge
            </button>
            <button
              className="ix-link"
              aria-pressed={custom}
              disabled={!!busy || !loaded}
              onClick={() => {
                setManual(custom ? undefined : (rect ?? first))
                draw(!custom)
                setRecheck(undefined)
              }}
            >
              <Crop /> {custom ? 'Reset selection' : 'Select area'}
            </button>
          </div>
          <div ref={focusPanel} className="ix-focus">
            <div className="ix-bar">
              <h3>Double-check a field</h3>
              {result.fields.length > 0 && (
                <select
                  aria-label="Field to inspect"
                  value={chosen}
                  disabled={!!busy}
                  onChange={(e) => selectField(e.target.value)}
                >
                  {result.fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {custom && (
              <div className="ix-adjust">
                <p>Drag on the image or adjust the selected area here.</p>
                {(['x', 'y', 'width', 'height'] as const).map((k, i) => (
                  <label key={k}>
                    {['Left', 'Top', 'Width', 'Height'][i]}
                    <input
                      aria-label={'Crop ' + k}
                      disabled={!!busy}
                      type="range"
                      min={i > 1 ? 2 : 0}
                      max={i > 1 ? 100 : 98}
                      value={Math.round((rect ?? first)[k] * 100)}
                      onChange={(e) => {
                        const next = { ...(rect ?? first), [k]: Number(e.target.value) / 100 }
                        next.width = Math.min(next.width, 1 - next.x)
                        next.height = Math.min(next.height, 1 - next.y)
                        setManual(next)
                        setRecheck(undefined)
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            {rect && validRect ? (
              <>
                <div
                  className="ix-zoom"
                  style={{
                    aspectRatio: String(zoomRatio),
                    width: 'min(100%, ' + 235 * zoomRatio + 'px)',
                  }}
                >
                  <img
                    alt={'Enlarged area for ' + selectedLabel}
                    src={src}
                    style={{
                      width: 100 / rect.width + '%',
                      left: (-100 * rect.x) / rect.width + '%',
                      top: (-100 * rect.y) / rect.height + '%',
                    }}
                  />
                </div>
                <p className="ix-caption">
                  {manual
                    ? 'Custom selection'
                    : line
                      ? 'OCR row ' + (scan.lines.indexOf(line) + 1) + ' · ' + line.text
                      : 'Selected area'}
                </p>
              </>
            ) : (
              <p className="ix-caption">
                Choose a field with an OCR location, or select an area on the image.
              </p>
            )}
            {!offline && (
              <button
                className="ix-outline"
                disabled={!!busy || !validRect || !loaded}
                onClick={() => begin('crop')}
              >
                <ZoomIn /> Recheck with VisionPsy2
              </button>
            )}
            {recheck && (
              <div className="ix-recheck" role="status">
                <b>First read</b> {recheck.original}
                <br />
                <b>Focused read</b> {recheck.text}
                <p>
                  {compareFieldValues(chosen, recheck.original ?? '', recheck.text) === 'Same'
                    ? 'Both readings agree.'
                    : 'Review this difference in the original image.'}{' '}
                  No fields were changed. {recheck.caution}
                </p>
              </div>
            )}
          </div>
          <p className="ix-caption">
            {offline
              ? 'Offline examples · Saved readings only.'
              : 'Drop or paste an English PNG or JPEG. Up to 4 MiB and 8 megapixels.'}
          </p>
        </section>
        <section className="ix-right" id="ix-findings" tabIndex={-1} aria-label="Investigation">
          <div className="ix-bar">
            <span className="ix-kicker">
              <FileSearch /> {pending ? 'Scanning' : sources[source]}
            </span>
            <select
              aria-label="Document type"
              value={mode ?? ''}
              disabled={!!busy}
              onChange={(e) => {
                changeReview(false)
                edit({})
                choose((e.target.value as Kind) || undefined)
                selectField('')
              }}
            >
              <option value="">Auto · {kinds[result.kind]}</option>
              {(Object.keys(kinds) as Kind[]).map((k) => (
                <option value={k} key={k}>
                  {kinds[k]}
                </option>
              ))}
            </select>
          </div>
          <div className={'ix-verdict ' + status.tone} aria-live="polite">
            <h2>
              {status.tone === 'match' ? (
                <Check />
              ) : status.tone === 'different' ? (
                <TriangleAlert />
              ) : (
                <Focus />
              )}
              {pending ? 'Reading your image…' : status.title}
            </h2>
            {source === 'model' && aiMs !== undefined && (
              <small>
                {session.mobile ? 'VisionPsy2-490M · CPU' : 'VisionPsy2-850M · GPU'} ·{' '}
                {(aiMs / 1000).toFixed(1)} s on this device
              </small>
            )}
            {file && ocrMs !== undefined && (
              <small>
                Text scan · {(ocrMs / 1000).toFixed(1)} s
                {busy === 'full' ? ' · Waiting for AI' : ''}
              </small>
            )}
            {hasEdits && <small>Includes your edits</small>}
            {corroborated && !hasEdits && !pending && (
              <small>Both readers agree on the labeled figures.</small>
            )}
            {!pending &&
              (result.checks.length ? (
                result.checks.map((c) => (
                  <div key={c.title} className="ix-check">
                    <strong>
                      {c.title} ·{' '}
                      {c.status === 'match'
                        ? 'Matches'
                        : c.status === 'different'
                          ? 'Check this'
                          : hold
                            ? 'Review required'
                            : 'Incomplete'}
                    </strong>
                    <p>{c.detail}</p>
                  </div>
                ))
              ) : (
                <p>
                  Choose a document type to review the fields or ask about the image. For a Mirage
                  scorecard, <a href="#/lens">open Scorecards</a>.
                </p>
              ))}
            {!file && id === 'cropped' && (
              <p className="ix-warning">
                The right edge is missing. A second read can invent digits. Leave the total blank.
                Recording a visual review cannot resolve the missing digits.
              </p>
            )}
            {!pending &&
              required.map((key) => (
                <button
                  key={key}
                  className="ix-outline"
                  disabled={!!busy}
                  onClick={() => {
                    selectField(key)
                    const input = fieldInputs.current.get(key)
                    input?.focus({ preventScroll: true })
                    input?.scrollIntoView({ block: 'center' })
                  }}
                >
                  Review {findKey(key)?.label} in the image
                </button>
              ))}
            {/* The incomplete gallery example can record a visual inspection. The
                calculator still withholds the total independently of this flag. */}
            {(canConfirm || (!file && id === 'cropped' && hold)) && !pending && (
              <button
                disabled={!!busy}
                className="ix-outline"
                aria-pressed={reviewed}
                onClick={() => changeReview(!reviewed)}
              >
                {reviewed
                  ? 'Undo visual confirmation'
                  : 'I checked the selected figures against the image'}
              </button>
            )}
            {warnings.map((w, i) => (
              <p className="ix-warning" key={i}>
                {w}
              </p>
            ))}
          </div>
          <div className="ix-reading">
            {!offline && (
              <div className="ix-action">
                <button
                  className="ix-ai"
                  disabled={!!busy || !loaded}
                  onClick={() => begin('full')}
                >
                  <ScanLine />
                  {model ? 'Read again with VisionPsy2' : 'Read with VisionPsy2'}
                </button>
                <LayoutEvidence />
                <Benchmark />
                {warm && (
                  <button className="ix-link" onClick={stop} disabled={!!busy}>
                    Release model
                  </button>
                )}
                {file && !scan.text && (
                  <button
                    className="ix-link"
                    onClick={() => begin('scan')}
                    disabled={!!busy || !loaded}
                  >
                    Retry text scan
                  </button>
                )}
              </div>
            )}
            <div className="ix-tabs">
              {(Object.keys(sources) as Source[])
                .filter((k) => (k === 'saved' ? !file : k === 'model' ? model : scan.text))
                .map((k) => (
                  <button
                    key={k}
                    aria-pressed={source === k}
                    disabled={!!busy}
                    onClick={() => {
                      if (k !== source) changeReader(k)
                    }}
                  >
                    {k === 'saved' ? 'Saved AI' : k === 'ocr' ? 'OCR' : 'Live AI'}
                  </button>
                ))}
              {otherModel && (
                <button
                  className="ix-link"
                  aria-expanded={compare}
                  onClick={() => showCompare((v) => !v)}
                >
                  Compare readers <ChevronDown />
                </button>
              )}
            </div>
            {otherModel && compare && (
              <div className="ix-compare">
                <table aria-label="Unedited readings">
                  <thead>
                    <tr>
                      <th>Field</th>
                      <th>{current}</th>
                      <th>{source === 'ocr' ? 'VisionPsy2' : 'OCR'}</th>
                      <th>Check</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compareRows.map((row) => (
                      <tr key={row.key} data-u={row.diff !== 'Same'}>
                        <th>{row.label}</th>
                        <td data-reader={current}>{row.value || '—'}</td>
                        <td data-reader={source === 'ocr' ? 'VisionPsy2' : 'OCR'}>
                          {row.second || '—'}
                        </td>
                        <td>{row.diff}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>
                  Original readings before edits. The OCR column uses line text{' '}
                  {file ? 'from this upload.' : 'saved for the example.'}
                </p>
              </div>
            )}
            {hasEdits && (
              <p className="ix-warning">
                Switching readers or running a full read resets your edits.
              </p>
            )}
            {!session.mobile && issue}
          </div>
          {suggestion && (
            <div className="ix-recheck">
              <b>Check the layout</b>
              <p>{suggestion.reason} Compare this possible reading with the screenshot.</p>
              <p>{suggestion.summary}</p>
              <button
                disabled={!!busy}
                onClick={() => {
                  changeReview(false)
                  edit(suggestion.edits)
                }}
              >
                Apply as my edits
              </button>
            </div>
          )}
          {result.fields.length > 0 && (
            <div className="ix-fields">
              <div className="ix-bar">
                <h3>Review the figures</h3>
                {hasEdits && (
                  <button
                    disabled={!!busy}
                    className="ix-link"
                    onClick={() => {
                      changeReview(false)
                      edit({})
                    }}
                  >
                    <RotateCcw /> Undo edits
                  </button>
                )}
              </div>
              <p>Pick a label to locate it. Edit only what you can see.</p>
              {result.fields.map((f) => {
                const l = evidence(scanResult, scan.lines, f.key).line
                const needsEntry = required.includes(f.key)
                const flagged =
                  needsEntry ||
                  conflicts.some((c) => c.keys.at(-1) === f.key) ||
                  different.some((d) => d.key === f.key)
                return (
                  <div
                    key={f.key}
                    className={
                      'ix-row' + (f.key === chosen ? ' active' : '') + (flagged ? ' flagged' : '')
                    }
                  >
                    <button
                      type="button"
                      disabled={!!busy}
                      aria-label={'Inspect ' + f.label}
                      aria-pressed={chosen === f.key}
                      onClick={() => {
                        selectField(f.key)
                        if (innerWidth < 860)
                          focusPanel.current?.scrollIntoView({ block: 'center' })
                      }}
                    >
                      <Focus />
                      {f.label}
                    </button>
                    <input
                      ref={(input) => {
                        if (input) fieldInputs.current.set(f.key, input)
                        else fieldInputs.current.delete(f.key)
                      }}
                      aria-label={f.label}
                      aria-invalid={needsEntry || undefined}
                      aria-describedby={needsEntry ? 'ix-incomplete-' + f.key : undefined}
                      autoComplete="off"
                      spellCheck={false}
                      disabled={!!busy}
                      maxLength={128}
                      value={edits[f.key] ?? f.value}
                      placeholder="Unknown"
                      onFocus={() => {
                        if (!custom) selectField(f.key)
                      }}
                      onChange={(e) => {
                        changeReview(false)
                        edit((prev) => ({ ...prev, [f.key]: e.target.value }))
                      }}
                    />
                    <small id={'ix-incomplete-' + f.key}>
                      {needsEntry
                        ? 'Unclear'
                        : f.key in edits
                          ? 'Edited'
                          : !f.value
                            ? 'Blank'
                            : flagged
                              ? 'Check'
                              : l && l.confidence < 65
                                ? 'Unclear'
                                : l
                                  ? 'Row ' + (scan.lines.indexOf(l) + 1)
                                  : 'Unlocated'}
                    </small>
                  </div>
                )
              })}
            </div>
          )}
          {!!firstRead && (
            <details className="ix-raw">
              <summary>
                Original reader output <ChevronDown />
              </summary>
              <pre>{firstRead}</pre>
            </details>
          )}
          {!file && (id === 'receipt' || id === 'cropped') && (
            <details className="ix-raw ix-probes" open={id === 'cropped'}>
              <summary>
                {id === 'cropped' ? 'Where the model went wrong' : 'See the saved second read'}{' '}
                <ChevronDown />
              </summary>
              <p>Saved desktop run · What total is printed on this receipt?</p>
              {runData.probes
                .filter((p) => p.image === id)
                .map((p) => (
                  <div key={p.mode}>
                    <b>{p.mode === 'ask' ? 'Full image' : 'Total row only'}</b>
                    <pre>{p.raw}</pre>
                  </div>
                ))}
              <p>
                {id === 'cropped'
                  ? 'Neither answer establishes the missing digits. Lens keeps the field unresolved.'
                  : 'Both readings copied the printed total. Arithmetic exposes the discrepancy.'}
              </p>
            </details>
          )}
        </section>
      </div>
      {busy && <ScanProgress message={progress} elapsed={elapsed} onStop={stop} />}
      <div className="ix-bottom">
        <section className="ix-ask" aria-label="Ask your screenshot">
          <div className="ix-kicker">
            <MessageCircle /> Questions
          </div>
          <h2>Ask your screenshot</h2>
          <p>Ask VisionPsy2 about the image. Quick questions below use the reviewed fields.</p>
          <div className="ix-suggestions">
            {[quickQuery, 'Does the math add up?'].map((q) => (
              <button key={q} disabled={!!busy} onClick={() => quick(q)}>
                {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (query.trim() && !busy) {
                if (offline) quick(query.trim())
                else begin('ask')
              }
            }}
          >
            <textarea
              aria-label="Question about the screenshot"
              maxLength={400}
              autoComplete="off"
              value={query}
              disabled={!!busy}
              placeholder="What does the fee line say?"
              rows={2}
              onChange={(e) => write(e.target.value)}
            />
            <div className="ix-action">
              {!offline && (
                <button className="ix-ai" disabled={!query.trim() || !!busy || !loaded}>
                  Ask VisionPsy2 <Send />
                </button>
              )}
              <button
                type={offline ? 'submit' : 'button'}
                className="ix-outline"
                disabled={!query.trim() || !!busy}
                onClick={offline ? undefined : () => quick(query.trim())}
              >
                Use reviewed fields
              </button>
            </div>
          </form>
          <div className="ix-notes" aria-live="polite">
            {history.map((n, i) => (
              <article key={notes.length - i}>
                <small>{n.author}</small>
                <h3>{n.title}</h3>
                <p>{n.text}</p>
                {n.author === sources.model && <small>{n.caution}</small>}
              </article>
            ))}
          </div>
        </section>
        <section className="ix-report">
          <span className="ix-kicker">
            <Download /> Investigation report
          </span>
          <h2>Keep the evidence</h2>
          <p>
            Save your readings, corrections and calculations in a printable HTML report. The image
            and filename stay out.
          </p>
          <label>
            <input type="checkbox" checked={include} onChange={(e) => share(e.target.checked)} />{' '}
            Include original text, identifying fields, questions and focused reads
          </label>
          {include && (
            <p className="ix-warning">May include private details. Review before sharing.</p>
          )}
          <button
            className="ix-primary"
            disabled={!!busy || (!firstRead && !hasEdits && !notes.length)}
            onClick={() =>
              exportReport({
                source: sources[source],
                result,
                original,
                raw: firstRead,
                peer: otherModel,
                rows: compareRows,
                notes: history,
                warnings,
                include,
                lines: scan.lines,
                scan: scanResult,
                example: !file,
                edited: edits,
              })
            }
          >
            Download report <Download />
          </button>
          <p className="ix-caption">A math check cannot prove authenticity or confirm a payment.</p>
          <ReviewLog
            liveLabel={session.label}
            original={original}
            result={result}
            edits={edits}
            source={source}
            reviewed={reviewed}
            busy={!!busy}
            ocrMs={ocrMs}
            aiMs={aiMs}
          />
        </section>
      </div>
      <dialog className="ix-gate" ref={gate} aria-labelledby="ix-ask-first">
        <button
          aria-label="Close model prompt"
          className="ix-x"
          onClick={() => gate.current?.close()}
        >
          <X />
        </button>
        <div className="ix-kicker">
          <ScanLine /> {session.mobile ? 'VisionPsy2-490M · CPU' : 'VisionPsy2 · WebGPU'}
        </div>
        <h2 id="ix-ask-first">
          {consent === 'auto' ? 'Read uploads automatically?' : 'Run on this device?'}
        </h2>
        {consent === 'auto' && (
          <p className="ix-auto-note">
            This reads the current image now. Then each new upload, including a second image, gets a
            text scan followed by VisionPsy2. Stop, release the model, clear the image or leave Lens
            to switch it off.
          </p>
        )}
        <p>
          {warm
            ? 'The model is already loaded in this tab.'
            : session.mobile
              ? 'First use downloads about 358 MB of model files from Hugging Face and up to 17 MB of runtime files. Use Wi-Fi. Your browser can reuse the model files if storage allows.'
              : 'First use downloads about 810 MB of weights from Hugging Face and 28 MB of runtime files. Use Wi-Fi. Loading can take several minutes and downloads may repeat if storage is limited.'}
        </p>
        <p>
          {session.mobile
            ? 'The QVAC model runs on this phone using WebAssembly. Images and questions stay here. Lens tries to keep the screen awake during each read. Stay on this tab.'
            : 'Images and questions stay here. The independent ONNX model runs on your GPU. Text scans and saved examples also work without it.'}
        </p>
        {session.mobile && !warm && (
          <p className="ix-auto-note">
            Lens uses a smaller copy for AI. Check fine print against the original. Cancel to keep
            using text scan only.
          </p>
        )}
        {!session.mobile && !warm && (
          <>
            <label className="ix-compact">
              <input
                type="checkbox"
                checked={compact}
                onChange={(e) => setCompact(e.target.checked)}
              />
              <span>
                Compact AI input{' '}
                <small>
                  Uses a smaller copy to reduce GPU memory on phones. Small print may be harder to
                  read. OCR and the original stay full size.
                </small>
              </span>
            </label>
            <p className="ix-auto-note">
              Low memory can reload a phone tab and clear your work. If this happens, use the text
              scan or try VisionPsy2 on a computer.
            </p>
            <DeviceAdvice />
          </>
        )}
        {hasEdits && (consent === 'full' || consent === 'auto') && (
          <p className="ix-warning">A new reading resets your edits.</p>
        )}
        <div className="ix-action">
          <button
            className="ix-ai"
            onClick={() => {
              gate.current?.close()
              session.compact = compact
              if (consent === 'auto') void run('full', false, true)
              else if (consent) void run(consent)
            }}
          >
            {consent === 'auto' ? 'Read and enable' : warm ? 'Run again' : 'Load and run'}
          </button>
          <button onClick={() => gate.current?.close()}>Cancel</button>
        </div>
      </dialog>
      <dialog ref={dialog} className="ml-modal" aria-label="Screenshot detail">
        <button aria-label="Close image" onClick={() => dialog.current?.close()}>
          <X />
        </button>
        <img src={src || undefined} alt="Full screenshot" />
      </dialog>
    </>
  )
}

import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowLeftRight, Download, ImageUp, ScanLine, X } from 'lucide-react'
import statement from '../../../../tools/vision/investigate/statement.png'
import { validateScreenshot } from './file'
import { reviewCase } from './safety'
import { pairReport, reconcile, type PairInfo } from './pair'
import { kinds, sources, verdict, type Scan } from './investigation'
import { checkPreview } from './review'
import type { Kind } from './audit'
import './pair.css'

type Props = {
  liveLabel: string
  a: PairInfo
  src: string
  example: boolean
  busy: boolean
  notice: string
  revision: number
  scan: Scan
  model: string
  image: RefObject<HTMLImageElement | null>
  close: () => void
  tryPair: () => void
  replace: () => void
  read: (model: boolean, fresh?: boolean) => void
}

export function PairPanel({
  liveLabel,
  a,
  src,
  example,
  busy: reading,
  notice,
  revision,
  scan,
  model,
  image,
  close,
  tryPair,
  replace,
  read,
}: Props) {
  const [file, setFile] = useState<File>()
  const [validating, setValidating] = useState(false)
  const busy = reading || validating
  const [right, setRight] = useState(example ? statement : '')
  const [error, setError] = useState('')
  const [queued, queueScan] = useState(false)
  const [clipped, clip] = useState(false)
  const [mode, choose] = useState<Kind>()
  const [edits, edit] = useState<Record<string, string>>({})
  const [ocr, preferText] = useState(false)
  const [approved, confirm] = useState('')
  const [checked, check] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const seq = useRef(0)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    // The opening button unmounts. Keep the next paste inside B.
    panel.current?.focus({ preventScroll: true })
    panel.current?.scrollIntoView({ block: 'start' })
    return () => {
      seq.current++
    }
  }, [])
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setRight(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  // If A is still decoding, wait for its scan to release the shared reader.
  useEffect(() => {
    if (!queued || busy || !image.current?.naturalWidth) return
    queueScan(false)
    read(false, !!file)
  }, [busy, queued, read, image, file])
  const ai = !!model && !ocr
  const raw = ai ? model : scan.text
  const snapshot = JSON.stringify([raw, model, scan.text, edits, mode])
  const report = reviewCase(
    raw,
    ai ? scan.text : model,
    edits,
    mode,
    scan,
    checked === snapshot,
    clipped,
    ai && !scan.text,
  )
  const b: PairInfo = {
    result: report.result,
    original: report.original,
    source: ai ? liveLabel : sources.ocr,
    edits,
    example: !file,
  }
  const key = JSON.stringify([revision, a, snapshot, checked])
  const same = key === approved
  const view = reconcile(a.result, b.result, same, edits)
  async function take(f: File) {
    const id = ++seq.current
    setValidating(true)
    setError('')
    try {
      await validateScreenshot(f)
      if (id !== seq.current) return
      queueScan(false)
      replace()
      choose(undefined)
      setRight('')
      setFile(f)
      confirm('')
      check('')
      edit({})
      preferText(false)
    } catch {
      if (id === seq.current)
        setError('B was not changed. Use a PNG or JPEG up to 4 MiB and 8 megapixels.')
    } finally {
      if (id === seq.current) setValidating(false)
    }
  }
  function save() {
    const url = URL.createObjectURL(
      new Blob([pairReport(a, b, same)], { type: 'text/plain;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'mirage-comparison.txt'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  function changeReader(text: boolean) {
    preferText(text)
    confirm('')
    check('')
    edit({})
  }
  const changes = Object.keys(edits).length > 0
  return (
    <section
      className="ix-pair"
      aria-label="Screenshot comparison"
      ref={panel}
      tabIndex={-1}
      onPaste={(e) => {
        const next = e.clipboardData.files[0]
        if (!next?.type.startsWith('image/')) return
        e.preventDefault()
        e.stopPropagation()
        if (!busy) void take(next)
      }}
      onDrop={(e) => {
        const next = e.dataTransfer.files[0]
        if (!next) return
        // Let the outer drop handler clear its drag highlight without replacing A.
        e.preventDefault()
        if (!busy) void take(next)
      }}
    >
      <div className="ix-bar">
        <span className="ix-kicker">
          <ArrowLeftRight /> Screenshot comparison
        </span>
        <button className="ix-link" disabled={busy} onClick={close}>
          <X /> Close comparison &amp; clear B
        </button>
      </div>
      <div className="ix-pair-head">
        <div>
          <h2>{right ? 'One record, two views' : 'Compare screenshots'}</h2>
          <p>
            {right
              ? 'Review A below and B here. Replacing A starts a new case.'
              : 'The current image is A. Add the other view of the same record, or open two fictional transfers.'}
          </p>
        </div>
        <div className="ix-action">
          {!right && (
            <button disabled={busy} onClick={tryPair}>
              Try example pair
            </button>
          )}
          <input
            ref={picker}
            type="file"
            hidden
            accept="image/png,image/jpeg"
            aria-label="Screenshot B"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void take(f)
              e.target.value = ''
            }}
          />
          <button disabled={busy} className="ix-ai" onClick={() => picker.current?.click()}>
            <ImageUp />
            {right ? 'Replace B' : 'Upload screenshot B'}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="ix-warning">
          {error}
        </p>
      )}
      {notice && (
        <p role="alert" className="ix-warning">
          {notice}
        </p>
      )}
      {right && (
        <>
          <div className="ix-pair-images">
            <figure>
              <figcaption>
                A · {a.source} · {a.example ? 'Example' : 'Upload'}
              </figcaption>
              <img src={src || undefined} alt="Document A" />
            </figure>
            <figure>
              <figcaption>
                B · {raw ? b.source : busy ? 'Scanning…' : 'Awaiting scan'} ·{' '}
                {file ? 'Upload' : 'Example'}
              </figcaption>
              <img
                key={right}
                ref={image}
                src={right}
                alt="Document B"
                onLoad={(e) => {
                  clip(checkPreview(e.currentTarget).includes('edge'))
                  queueScan(true)
                }}
                onError={() => setError('Could not display screenshot B.')}
              />
            </figure>
          </div>
          <div className="ix-bar">
            <select
              aria-label="B document type"
              value={mode ?? ''}
              disabled={busy}
              onChange={(e) => {
                choose((e.target.value as Kind) || undefined)
                edit({})
                confirm('')
                check('')
              }}
            >
              <option value="">B · Auto · {kinds[b.result.kind]}</option>
              {Object.entries(kinds).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <div className="ix-action">
              {model && scan.text && (
                <button disabled={busy} onClick={() => changeReader(!ocr)}>
                  {ai ? 'Use B text scan' : 'Use B model read'}
                </button>
              )}
              {!scan.text && (
                <button disabled={busy} onClick={() => read(false)}>
                  Retry B scan
                </button>
              )}
              {!model && (
                <button
                  className="ix-outline"
                  disabled={busy || changes}
                  onClick={() => read(true)}
                >
                  <ScanLine /> Read B with VisionPsy2
                </button>
              )}
              {changes && (
                <button disabled={busy} onClick={() => changeReader(ocr)}>
                  Undo B edits
                </button>
              )}
            </div>
          </div>
          {raw && (
            <>
              <div className="ix-pair-summary" aria-live="polite">
                <div>
                  <h3>{view.title}</h3>
                  <p>{view.reason}</p>
                </div>
                <p>
                  A · {verdict(a.result).title}
                  <br />B · {verdict(b.result).title}
                </p>
              </div>
              {!view.blocked && (
                <label className="ix-pair-confirm">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={same}
                    onChange={(e) => confirm(e.target.checked ? key : '')}
                  />
                  {!file && a.example
                    ? 'Compare as the same fictional transfer'
                    : 'I checked that A and B refer to the same record'}
                </label>
              )}
              <table aria-label="Side-by-side figures">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th>A</th>
                    <th>B · edit</th>
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {view.rows.map((r) => (
                    <tr key={r.key} data-state={same && !view.blocked ? r.diff : undefined}>
                      <th>
                        {r.label}
                        {r.key in edits ? ' *' : ''}
                      </th>
                      <td>{r.value || '—'}</td>
                      <td>
                        <input
                          aria-label={'B ' + r.label}
                          aria-invalid={report.required.includes(r.key) || undefined}
                          spellCheck={false}
                          autoComplete="off"
                          disabled={busy}
                          maxLength={128}
                          placeholder="Unknown"
                          value={edits[r.key] ?? r.second}
                          onChange={(e) => {
                            check('')
                            confirm('')
                            edit({ ...edits, [r.key]: e.target.value })
                          }}
                        />
                      </td>
                      <td>{view.blocked || !same ? '—' : (r.delta ?? r.diff)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {changes && <p>* Edited in B. Undo edits before changing readers.</p>}
              {report.warnings.map((text) => (
                <p key={text} className="ix-warning">
                  B · {text}
                </p>
              ))}
              {report.canConfirm && (
                <button
                  disabled={busy}
                  onClick={() => {
                    confirm('')
                    check(checked === snapshot ? '' : snapshot)
                  }}
                >
                  {checked === snapshot ? 'Undo B confirmation' : 'I checked the figures in B'}
                </button>
              )}
              <details>
                <summary>Original readings for B</summary>
                <pre>{scan.text || 'No text scan'}</pre>
                {model && <pre>{model}</pre>}
              </details>
              <div className="ix-bar">
                <p>
                  Names, IDs, images and raw text stay out of the comparison file. Neither image
                  proves payment.
                </p>
                <button className="ix-primary" onClick={save} disabled={busy}>
                  <Download /> Save comparison
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}

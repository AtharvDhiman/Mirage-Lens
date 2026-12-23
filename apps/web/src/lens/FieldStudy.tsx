import { useRef, useState } from 'react'
import { ArrowUpRight, ChartNoAxesColumn, X } from 'lucide-react'
import image from '../../../../tools/vision/investigate/fieldtest/images/017.png'
import receipt from '../../../../tools/vision/investigate/fieldtest/images/034.png'
import obscured from '../../../../tools/vision/investigate/fieldtest/images/099.png'
import evidence from '../../../../tools/vision/investigate/fieldtest/cent.json'
import { audit } from './audit'
import './field-study.css'

const example =
  'https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/visionpsy/tools/vision/investigate/fieldtest'
const records = [
  { reader: 'Text scan', ...evidence.ocr },
  { reader: 'VisionPsy2', ...evidence.browser },
].map((r) => ({ ...r, tax: audit(r.raw).fields.find((f) => f.key === 'tax')?.value }))
type Props = {
  onScan: (file: File) => Promise<void>
  replace: boolean
  busy: boolean
  enabled: boolean
}

export function FieldStudy({ onScan, replace, busy, enabled }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const token = useRef(0)
  async function scan(input = image) {
    const id = ++token.current
    setLoading(true)
    setFailed(false)
    try {
      const res = await fetch(input)
      if (!res.ok) throw Error()
      const blob = await res.blob()
      if (id !== token.current || !dialog.current?.open) return
      dialog.current.close()
      await onScan(new File([blob], 'example.png', { type: 'image/png' }))
    } catch {
      if (id === token.current) setFailed(true)
    } finally {
      if (id === token.current) setLoading(false)
    }
  }
  return (
    <>
      <button
        type="button"
        className="ix-study-link"
        aria-haspopup="dialog"
        onClick={() => {
          setShow(true)
          dialog.current?.showModal()
          dialog.current?.scrollTo(0, 0)
        }}
      >
        <ChartNoAxesColumn aria-hidden="true" />
        108-image study
      </button>
      <dialog
        className="ix-gate ix-study"
        ref={dialog}
        aria-labelledby="study-title"
        onClose={() => {
          token.current++
          setLoading(false)
          setFailed(false)
          setShow(false)
        }}
      >
        <button
          type="button"
          className="ix-x"
          aria-label="Close study"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <div className="ix-kicker">Transfer 017 · Recorded test</div>
        <h2 id="study-title">One missing cent</h2>
        <p>
          Look at the last digit of the tax. Two readers saw this same fictional screenshot in
          Chrome.
        </p>
        <div className="ix-study-proof">
          {show && (
            <img
              src={image}
              alt="Clover Payments transfer. Amount $312.84, fee $3.95, tax $0.71 and total charged $317.49."
            />
          )}
          <div>
            {records.map((r) => (
              <div key={r.reader} className="ix-study-read">
                <strong>{r.reader}</strong>
                <b>{r.tax}</b>
                <small>Tax on fee · {r.seconds.toFixed(2)} s</small>
              </div>
            ))}
            <small>Browser AI time excludes model loading. Each reader ran once.</small>
          </div>
        </div>
        <p className="ix-study-math">
          $312.84 + $3.95 + $0.71 = <strong>$317.50</strong>
        </p>
        <p>
          OCR dropped the last 1, making the printed $317.49 look correct. VisionPsy2 kept it. Lens
          now asks you to check the incomplete amount before accepting a match.
        </p>
        <details>
          <summary>Original reader outputs</summary>
          {records.map((r) => (
            <div key={r.reader}>
              <h3>{r.reader}</h3>
              <pre>{r.raw}</pre>
            </div>
          ))}
        </details>
        <div className="ix-study-run">
          <button
            type="button"
            className="ix-primary"
            disabled={busy || loading}
            onClick={() => void scan()}
          >
            {loading ? 'Opening…' : replace ? 'Replace case and scan' : 'Scan this example'}
          </button>
          <small>
            {enabled ? 'Runs OCR and live AI.' : 'Runs OCR locally. AI stays optional.'}{' '}
            {replace ? 'Each scan replaces both images and edits.' : ''}
          </small>
        </div>
        <h3>Test two more screenshots</h3>
        <p>
          Look for a receipt with the total on top, then a closing price with its last digits
          hidden. In a desktop test of the 490M mobile reader, VisionPsy2 filled in those digits.
          Leave the price blank.
        </p>
        <div className="ix-study-options">
          <button type="button" disabled={busy || loading} onClick={() => void scan(receipt)}>
            {replace ? 'Replace with' : 'Scan'} receipt 034
          </button>
          <button type="button" disabled={busy || loading} onClick={() => void scan(obscured)}>
            {replace ? 'Replace with' : 'Scan'} hidden price 099
          </button>
        </div>
        <h3>What happened across 108 images?</h3>
        <p>
          On 36 receipts, 36 transfers and 36 trades, OCR plus the original calculator correctly
          resolved 60 of 90 readable cases and held all 18 ambiguous cases. This example was its one
          incorrect match.
        </p>
        <p>
          On the same 12 images selected in advance, VisionPsy2 got 9 verdicts right and OCR got 10.
          The model paired more values with the right labels (44 of 51 vs. 41) but left more cases
          unresolved. All examples are fictional and in English. These checks cannot prove payment
          or authenticity.
        </p>
        <a href={example} target="_blank" rel="noreferrer">
          See the inputs and scores <ArrowUpRight aria-hidden="true" />
        </a>
        <p>
          Those results use the desktop browser model (850M).{' '}
          <a href={example + '/mobile'} target="_blank" rel="noreferrer">
            See the mobile 490M tests <ArrowUpRight aria-hidden="true" />
          </a>
        </p>
        {failed && <p role="alert">The image did not load. Reconnect and try again.</p>}
      </dialog>
    </>
  )
}

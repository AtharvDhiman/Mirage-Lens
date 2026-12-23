import { useState } from 'react'
import { Check, ScanLine, ZoomIn, ZoomOut, RefreshCw } from 'lucide-react'
import type { Region } from '../ocr'
import {
  destinations,
  statuses,
  type Correction,
  type DecisionRow,
  type FieldKey,
  type Row,
} from './types'
import { keys, labels, cropFor } from './parse'
import { modes, offline, type Evidence } from './session'
import { formatMoney } from './money'
import { promptVersion } from './prompts'

export function statusName(value: string) {
  return (
    (
      {
        posted: 'Posted credit',
        payment: 'Payment',
        pending: 'Pending',
        initiated: 'Initiated',
        invoice: 'Invoice',
        order: 'Order',
        approved: 'Approved',
        estimate: 'Estimate',
        unrelated: 'Unrelated',
        unknown: 'Needs review',
      } as Record<string, string>
    )[value] ?? value.charAt(0).toUpperCase() + value.slice(1)
  )
}
export const amountLabel = (n: number | null) => (n === null ? 'Unknown' : formatMoney(n))
type Props = {
  doc: Evidence
  row: Row
  rows: Row[]
  decision: DecisionRow
  field: FieldKey
  chooseField: (key: FieldKey) => void
  correction?: Correction
  update: (c: Correction) => void
  close: () => void
  scan: (focus?: boolean, box?: Region) => void
  busy: boolean
  canRead: boolean
  ai: boolean
  useAi: () => void
}
function percent(v: number) {
  return v * 100 + '%'
}
export function Viewer({
  doc,
  row,
  rows,
  decision,
  field,
  chooseField,
  correction,
  update,
  close,
  scan,
  busy,
  canRead,
  ai,
  useAi,
}: Props) {
  const [zoom, setZoom] = useState(false)
  const [crop, setCrop] = useState<Region>()
  const { event: e } = row
  const c = correction ?? { edits: {} }
  const item = row.trace.find((t) => t.key === field)
  const region = crop ?? item?.box ?? row.box
  const guided = cropFor(row)
  const original = doc.read
  const current =
    field === 'status'
      ? e.status
      : field === 'destination'
        ? e.destination
        : (row.fields[field] ?? '')
  const [value, setValue] = useState(current)
  const change = (v: string) => {
    update({
      ...c,
      edits: { ...c.edits, [field]: v },
      confirmed: c.confirmed?.filter((k) => k !== field),
    })
  }
  const supported =
    item &&
    item.normalized !== null &&
    item.normalized !== 'unknown' &&
    item.raw &&
    item.state !== 'unknown' &&
    (!item.reason ||
      item.reason.startsWith('Only VisionPsy2') ||
      item.reason.startsWith('The readers disagree') ||
      item.reason.startsWith('Check the exact characters')) &&
    item.state !== 'edited' &&
    item.state !== 'confirmed'
  const showing = keys.filter(
    (k) => row.fields[k] || ['amount', 'status', 'destination'].includes(k),
  )
  const shortlist = rows.filter((r) => r.event.id !== e.id)
  const covers = shortlist.filter(
    (r) =>
      r.event.posting &&
      r.event.posting === e.posting &&
      r.event.status === 'posted' &&
      r.event.amount !== null &&
      !r.event.issues.length,
  )
  const approvals = shortlist.filter((r) => r.event.status === 'approved')
  const sourceName = doc.saved ? 'Saved model response' : modes[original.source]
  const checked =
    field === 'amount' && item && original.rupeeLines?.find((c) => c.line === item.line)
  const line = checked ? original.lines?.[item.line]?.text : item?.snippet
  const ocrValue = checked ? line?.match(/[¥￥]\s*[\d,.]+/)?.[0] : row.ocr[field]
  const inquiry = crop ?? guided
  return (
    <section className="rf-view" aria-label="Source viewer">
      <div className="rf-between">
        <h2 id="rf-detail" tabIndex={-1}>
          Page {(e.page ?? 0) + 1} · Row {(e.row ?? 0) + 1}
        </h2>
        <button onClick={close} className="rf-flat">
          Back to evidence ↑
        </button>
      </div>
      <div className="rf-between">
        <p className="rf-small">
          {sourceName} · {region ? 'Approximate region' : 'Full page'}
        </p>
        <button aria-label={zoom ? 'Fit image' : 'Enlarge image'} onClick={() => setZoom(!zoom)}>
          {zoom ? <ZoomOut /> : <ZoomIn />}
        </button>
      </div>
      <div className="rf-pin">
        <div className={'rf-frame' + (zoom ? ' rf-zoom' : '')}>
          <div className="rf-sheet">
            <img src={doc.url} alt={'Original screenshot, page ' + ((e.page ?? 0) + 1)} />
            {region && (
              <i
                aria-hidden="true"
                style={{
                  left: percent(region.x),
                  top: percent(region.y),
                  width: percent(region.width),
                  height: percent(region.height),
                }}
              />
            )}
          </div>
        </div>
      </div>
      <div className="rf-fields" aria-label="Visible fields" role="group">
        {showing.map((k) => (
          <button key={k} aria-pressed={field === k} onClick={() => chooseField(k)}>
            {labels[k]} {row.disputed.includes(k) ? '· Check' : ''}
          </button>
        ))}
      </div>
      <p className="rf-reason">
        <b>{statusName(decision.disposition)}</b> · {decision.reason}{' '}
        {e.manualGroup && 'You linked this row manually.'}
      </p>
      {doc.error && <p className="rf-warn">{doc.error}</p>}
      <div className="rf-reading">
        <div className="rf-between">
          <strong>{labels[field]}</strong>
          <small>{item?.state ?? 'Missing'}</small>
        </div>
        {line && <blockquote>{line}</blockquote>}
        {original.source !== 'vision' && original.source !== 'manual' && (
          <div>
            OCR saw <b>{ocrValue || 'no clear value'}</b>
          </div>
        )}
        {checked && (
          <div>
            Currency checked against the image · <b>{row.ocr.amount}</b>
            {checked.repeat && (
              <div>
                <small>Second OCR reading · {checked.repeat.text}</small>
              </div>
            )}
          </div>
        )}
        {original.vision && (
          <div>
            VisionPsy2 saw <b>{row.vision[field] || 'no clear value'}</b>
          </div>
        )}
        {item?.state === 'edited' && (
          <p className="rf-edited">
            Your edit · {item.raw || 'Blank'} → {current || 'Removed'}
          </p>
        )}
        {original.vision && row.ocr[field] && row.vision[field] && (
          <small>
            {item?.reason
              ? 'Check the source before counting this field.'
              : ocrValue === row.vision[field]
                ? 'Both readers give the same text.'
                : 'The original wording differs. Inspect both readings.'}
          </small>
        )}
        {item?.reason && <p className="rf-warn">{item.reason}</p>}
        {supported && (
          <button
            className="rf-flat"
            disabled={busy}
            onClick={() => update({ ...c, confirmed: [...(c.confirmed ?? []), field] })}
          >
            <Check />
            Confirm visible {labels[field].toLowerCase()}
          </button>
        )}
      </div>
      <details>
        <summary>Original reader answers</summary>
        <div className="rf-small">
          {sourceName} · {original.version}
          {original.vision ? ' · ' + promptVersion : ''}
        </div>
        {original.raw && (
          <>
            <h3>OCR transcript</h3>
            <pre>{original.raw}</pre>
          </>
        )}
        {original.vision && (
          <>
            <h3>VisionPsy2 transcript</h3>
            <pre>{original.vision}</pre>
          </>
        )}
        {!original.raw && !original.vision && (
          <p>No reader text. Review the visible original manually.</p>
        )}
      </details>
      {original.focus && (
        <div className="rf-reading">
          <strong>Live VisionPsy2 · {original.region ? 'Close-up' : 'Evidence read'}</strong>
          <pre>{original.focus}</pre>
          <p>This second read is a clue. Check the original before editing.</p>
        </div>
      )}
      <form
        className="rf-edit"
        onSubmit={(ev) => {
          ev.preventDefault()
          if (value.trim() !== current) change(value.trim())
        }}
      >
        <label>
          Field to review
          <select value={field} onChange={(ev) => chooseField(ev.target.value as FieldKey)}>
            {keys.map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Corrected {labels[field].toLowerCase()}
          {field === 'status' || field === 'destination' ? (
            <select value={value} onChange={(ev) => setValue(ev.target.value)}>
              {(field === 'status' ? statuses : destinations).map((s) => (
                <option key={s} value={s}>
                  {s === 'original' ? 'Original payment method' : statusName(s)}
                </option>
              ))}
            </select>
          ) : (
            <input
              maxLength={96}
              autoComplete="off"
              value={value}
              placeholder={
                field === 'amount'
                  ? 'INR including all digits'
                  : field === 'date'
                    ? 'YYYY-MM-DD'
                    : 'Copy the exact reference'
              }
              onChange={(ev) => setValue(ev.target.value)}
            />
          )}
        </label>
        <button disabled={busy || value.trim() === current} type="submit">
          Apply correction
        </button>
      </form>
      {(!!approvals.length || !!covers.length) && (
        <details>
          <summary>Review links and clearer copies</summary>
          <p>
            Only link records after checking the original references. Contradictions still need
            review.
          </p>
          {!!approvals.length && e.status !== 'approved' && (
            <label>
              Manually link to approval
              <select
                disabled={busy}
                value={c.manualGroup ?? ''}
                onChange={(ev) => update({ ...c, manualGroup: ev.target.value || undefined })}
              >
                <option value="">Use matching references</option>
                {approvals.map((r) => (
                  <option key={r.event.id} value={r.event.id}>
                    Page {(r.event.page ?? 0) + 1} · {r.event.group || r.event.order} ·{' '}
                    {amountLabel(r.event.amount)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!!covers.length && (
            <label>
              Same posting verified in
              <select
                disabled={busy}
                value={c.duplicateOf ?? ''}
                onChange={(ev) => update({ ...c, duplicateOf: ev.target.value || undefined })}
              >
                <option value="">Keep separate</option>
                {covers.map((r) => (
                  <option key={r.event.id} value={r.event.id}>
                    Page {(r.event.page ?? 0) + 1} · {r.event.posting} ·{' '}
                    {amountLabel(r.event.amount)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </details>
      )}
      {!offline && (
        <div className="rf-reread">
          <button disabled={busy || !canRead} onClick={() => scan()}>
            <RefreshCw />
            Re-read page
          </button>
          {!ai ? (
            <button disabled={busy} onClick={useAi}>
              <ScanLine />
              Try local AI
            </button>
          ) : (
            <details>
              <summary>Inspect with VisionPsy2</summary>
              <p>
                Include the status and amount together. A new read never changes a figure by itself.
              </p>
              <button onClick={() => setCrop({ x: 0, y: 0, width: 1, height: 1 })}>
                Choose image region
              </button>
              {crop && (
                <>
                  <label>
                    Top edge
                    <input
                      type="range"
                      min="0"
                      max={Math.round((crop.height + crop.y) * 100) - 5}
                      value={Math.round(crop.y * 100)}
                      onChange={(ev) => {
                        const y = Number(ev.target.value) / 100
                        setCrop({ ...crop, y, height: crop.height + crop.y - y })
                      }}
                    />
                  </label>
                  <label>
                    Bottom edge
                    <input
                      type="range"
                      min={Math.round(crop.y * 100) + 5}
                      max="100"
                      value={Math.round((crop.height + crop.y) * 100)}
                      onChange={(ev) =>
                        setCrop({ ...crop, height: Number(ev.target.value) / 100 - crop.y })
                      }
                    />
                  </label>
                </>
              )}
              <button disabled={busy || !canRead} onClick={() => scan(true, inquiry)}>
                {inquiry ? 'Read status and amount' : 'Read transaction details'}
              </button>
            </details>
          )}
        </div>
      )}
    </section>
  )
}

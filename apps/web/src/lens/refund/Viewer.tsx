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
import { redactedRecipient, recipientIssue, destinationEdited } from './beneficiary'
import { plan } from './routing'
import { extractReading } from './currency'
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
  const approval = approvals.find((r) => r.event.id === decision.groupId)?.event
  const compared =
    approval?.destination === 'original'
      ? rows.filter(
          (r) =>
            r.event.status === 'payment' &&
            ((approval.payment && approval.payment === r.event.payment) ||
              (approval.order && approval.order === r.event.order)),
        )
      : []
  const reference = compared.length === 1 ? compared[0].event : approval
  const discrepancy =
    reference &&
    decision.disposition === 'review' &&
    (recipientIssue(reference, e) ||
      (e.issues.includes(destinationEdited) ? destinationEdited : ''))
  const sourceName = doc.saved ? 'Saved model response' : modes[original.source]
  const checked =
    field === 'amount' && item && original.rupeeLines?.find((c) => c.line === item.line)
  const cell = original.cells?.find((c) => c.line === item?.line && c.box.x === item?.box?.x)
  const firstWord = cell?.rowRepeat && original.lines?.[cell.line]?.words?.[cell.word]?.text
  const line = checked ? original.lines?.[item.line]?.text : item?.snippet
  const ocrValue = checked
    ? (checked.omitted ?? line?.match(/[¥￥]\s*[\d,.]+/)?.[0])
    : row.ocr[field]
  const siblings = rows.filter((r) => r.event.docId === doc.id)
  const planned = plan(siblings, original).find((a) => a.identity === row.identity)
  const checks = original.visual?.filter((a) => a.identity === row.identity) ?? []
  const route = doc.stats?.routes.find((a) => a.identity === row.identity)
  const inquiry = crop ?? planned?.region ?? guided
  const area = checks.at(-1)?.region ?? planned?.region ?? row.box
  const header = checks.length ? checks.at(-1)?.header : planned?.header
  const originalRows = checks.length
    ? extractReading(doc.id, {
        ...original,
        source: 'ocr',
        visual: undefined,
        incomplete: undefined,
      })
    : []
  const baseRow = originalRows.find((r) => r.identity === row.identity)
  const comparison = (v: (typeof checks)[number]) => {
    if (v.kind === 'beneficiary')
      return 'Recipient reading for inspection only. It cannot release a hold.'
    const k = v.kind === 'posting' ? 'posting' : v.kind === 'currency' ? 'amount' : 'status'
    const trace = row.trace.find((t) => t.key === k)
    if (v.raw.trim() === '?' || !row.vision[k])
      return 'No reliable answer. The original evidence stands.'
    if (row.disputed.includes(k))
      return 'Unresolved field. Compare both readings with the original.'
    if (trace?.state === 'edited') return 'Your edit is in use. Review the original answer below.'
    if (baseRow?.disputed.includes(k)) {
      return k === 'status'
        ? 'Resolved the status for this row. Check its wording below.'
        : 'Corroborated a weak ' + labels[k].toLowerCase() + ' reading.'
    }
    return 'Consistent with the printed ' + labels[k].toLowerCase() + '. No change to this field.'
  }
  const [ratio, setRatio] = useState(1)
  // Keep a single original image mounted until a close-up is requested.
  const [showCrop, setShowCrop] = useState(false)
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
      {e.needsVerification && (
        <div className="rf-reading">
          <strong>Check the original before clearing a match</strong>
          <p>
            VisionPsy2 may miss part of the recipient. Check each character in both images. If
            anything is missing, attach a clearer source.
          </p>
          {(['destination', 'amount', 'posting'] as FieldKey[])
            .filter((k) => k !== 'posting' || e.status === 'posted')
            .map((k) => (
              <button className="rf-flat" key={k} type="button" onClick={() => chooseField(k)}>
                {labels[k]} · {c.confirmed?.includes(k) || c.edits[k] ? 'checked' : 'check'}
              </button>
            ))}
        </div>
      )}
      {reference && discrepancy && (
        <div className="rf-reading" role="group" aria-label="Recipient comparison">
          <strong>Check the recipient</strong>
          <p>
            {reference.status === 'payment' ? 'Original payment' : 'Approval'} · Page{' '}
            {(reference.page ?? 0) + 1} · {redactedRecipient(reference)}
          </p>
          <p>
            Transaction · Page {(e.page ?? 0) + 1} · {redactedRecipient(e)}
          </p>
          <p>
            {discrepancy} Compare the full originals here. A matching ending alone cannot identify
            an account.
          </p>
          <button className="rf-flat" onClick={() => chooseField('destination')}>
            Inspect destination
          </button>
        </div>
      )}
      {(doc.error || original.incomplete) && (
        <p className="rf-warn">{doc.error ?? original.incomplete}</p>
      )}
      <details className="rf-why" onToggle={(ev) => setShowCrop(ev.currentTarget.open)}>
        <summary>Why this row?</summary>
        {showCrop && header && (
          <div
            role="img"
            aria-label={'Separate column heading · ' + row.layout?.header}
            style={{
              width: '100%',
              aspectRatio: String((ratio * header.width) / header.height),
              backgroundImage: 'url("' + doc.url + '")',
              backgroundSize: '100% auto',
              backgroundPosition: '0 ' + percent(header.y / (1 - header.height)),
              backgroundRepeat: 'no-repeat',
            }}
          />
        )}
        {showCrop && area && (
          <div
            className="rf-cut"
            style={{ aspectRatio: String((ratio * area.width) / area.height) }}
          >
            <img
              src={doc.url}
              alt={
                checks.length
                  ? 'Source area sent for the last visual check'
                  : 'Source area for this transaction'
              }
              onLoad={(ev) =>
                setRatio(ev.currentTarget.naturalWidth / ev.currentTarget.naturalHeight)
              }
              style={{
                width: percent(1 / area.width),
                left: percent(-area.x / area.width),
                top: percent(-area.y / area.height),
              }}
            />
          </div>
        )}
        <p>
          {row.layout?.header && (
            <>
              Header · {row.layout.header}
              <br />
            </>
          )}
          Posting · <b>{e.posting || 'Not visible'}</b> ·{' '}
          {row.layout?.direction ?? 'Unknown direction'}
          <br />
          {row.layout?.amountColumn || 'Transaction'} · {amountLabel(e.amount)} ·{' '}
          {statusName(e.status)}
        </p>
        {row.layout?.balance && <p>Excluded balance · {row.layout.balance}</p>}
        {row.layout?.excluded?.map((v, i) => (
          <p key={i}>{v}</p>
        ))}
        {e.issues.map((v) => (
          <p className="rf-warn" key={v}>
            {v}
          </p>
        ))}
        {decision.disposition === 'review' && (
          <p>
            Check the printed reference and status. Replace this page with a clearer original if any
            characters are hidden.
          </p>
        )}
        {original.raw && (
          <>
            <small>
              {doc.saved ? 'Recorded' : doc.ocrCached ? 'Cached' : 'Local'} OCR · selected row
            </small>
            <samp>
              {row.layout?.sourceLines
                .map((n) => original.lines?.[n]?.text)
                .filter(Boolean)
                .join('\n') ||
                row.lines.join('\n') ||
                original.raw}
            </samp>
          </>
        )}
        {route && (
          <p>
            Visual check · {route.state} · {route.reason}
          </p>
        )}
        {!checks.length && !original.vision && !route && <p>No visual answer for this row.</p>}
        {checks.map((v, i) => (
          <div key={i}>
            <small>
              VisionPsy2 · {v.cached ? 'Cached' : 'Fresh'} · {v.kind}
            </small>
            <p>{comparison(v)}</p>
            {v.header && (
              <p>
                The column header and selected line were read together. Other transactions were
                omitted.
              </p>
            )}
            <p>{v.prompt}</p>
            <samp>{v.raw}</samp>
            <small>{v.version}</small>
          </div>
        ))}
        {original.vision && (
          <>
            <small>
              VisionPsy2 · {doc.saved ? 'Recorded' : doc.fullCached ? 'Cached' : 'Fresh'} · full
              page
            </small>
            <samp>{original.vision}</samp>
          </>
        )}
        {Object.entries(c.edits).map(([k, v]) => (
          <p key={k}>
            Edited {k} · {row.ocr[k as FieldKey] ?? row.vision[k as FieldKey] ?? 'Unknown'} → {v}
          </p>
        ))}
        {doc.previous && (
          <>
            <small>Previous page reading</small>
            <samp>
              {[
                doc.previous.raw,
                doc.previous.vision,
                ...(doc.previous.visual ?? []).map((v) => v.raw),
              ]
                .filter(Boolean)
                .join('\n')}
            </samp>
          </>
        )}
      </details>
      <div className="rf-reading">
        <div className="rf-between">
          <strong>{labels[field]}</strong>
          <small>{item?.state ?? 'Missing'}</small>
        </div>
        {line && <blockquote>{line}</blockquote>}
        {original.source !== 'vision' && original.source !== 'manual' && (
          <div>
            {firstWord ? 'First OCR reading' : 'OCR saw'}{' '}
            <b>{firstWord || ocrValue || 'no clear value'}</b>
          </div>
        )}
        {cell && (
          <div>
            {firstWord ? 'Cell and full row agree' : 'Confirmed on the original cell'} ·{' '}
            <b>{cell.repeat.text}</b>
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
          <strong>VisionPsy2 · {original.region ? 'Close-up' : 'Evidence read'}</strong>
          <pre>{original.focus}</pre>
          <p>
            {checks.some((v) => v.raw === original.focus)
              ? 'Compared with the selected row. Verify the visible wording.'
              : 'Unbound selection. For inspection only.'}
          </p>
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

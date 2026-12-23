import type { DecisionRow, Destination, RefundEvent, RefundGroup, RefundResult } from './types'

const links = ['group', 'returnId', 'order', 'payment', 'invoice'] as const
const labels = {
  group: 'refund ID',
  returnId: 'return ID',
  order: 'order ID',
  payment: 'payment reference',
  invoice: 'invoice ID',
}
const conflicting = 'Check the conflicting references against a complete screenshot.'
const missingLink = 'Show a reference linking this row to the approval, or review the association.'
const overlap = 'Check the amount, status and references for this repeated posting or installment.'
const reversal = 'Show the full reversal amount and the ID of the original credit it reverses.'
const chronology = 'Check the dates and sequence of these changes in status.'
const missingApproval = 'Add the refund approval showing its amount, destination and reference.'
const amountIssue = 'Show the complete INR amount, including the right edge and all digits.'
const destinationIssue = 'Show the refund destination and the matching payment method.'
const context = (e: RefundEvent) => ['order', 'invoice', 'payment'].includes(e.status)
const pending = (e: RefundEvent) => e.status === 'initiated' || e.status === 'pending'
const inactive = (e: RefundEvent) => ['debit', 'failed', 'cancelled'].includes(e.status)
const different = (a?: string, b?: string) => !!a && !!b && a !== b
const shared = (a: RefundEvent, b: RefundEvent) => links.find((k) => a[k] && a[k] === b[k])
const conflicts = (a: RefundEvent, b: RefundEvent) => links.some((k) => different(a[k], b[k]))
const samePosting = (a: RefundEvent, b: RefundEvent) => !!a.posting && a.posting === b.posting
const sameLeg = (a: RefundEvent, b: RefundEvent) =>
  samePosting(a, b) || (!!a.installment && a.installment === b.installment)
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort()

function moneyIssue(e: RefundEvent): string {
  if (e.currency !== undefined && e.currency !== 'INR')
    return 'Verify the currency on this row. Only explicit INR amounts can be compared.'
  if (e.amount === null || !Number.isSafeInteger(e.amount)) return amountIssue
  if (e.amount <= 0 && !(e.status === 'reversed' && e.amount < 0))
    return 'Check the sign and direction of the amount on this row.'
  if (e.issues.length) return 'Check the disputed fields on this row against a clear original.'
  return ''
}

type Ledger = {
  refs: RefundEvent
  group: RefundGroup
  aliases: Set<string>
  method: Destination
  events: RefundEvent[]
}

// Close the chain only across explicit, same-namespace references. If two
// payments fit the same purchase, neither can supply its missing payment ID.
function bridge(approval: RefundEvent, purchases: RefundEvent[]) {
  const refs = { ...approval }
  const supporting = purchases.filter((e) => !e.issues.length && !e.duplicateOf)
  for (let depth = 0; depth <= links.length; depth++) {
    const matches = supporting.filter((e) => shared(refs, e) && !conflicts(refs, e))
    let changed = false
    for (const key of links) {
      if (refs[key]) continue
      const ids = unique(matches.map((e) => e[key]))
      if (ids.length === 1) {
        refs[key] = ids[0]
        changed = true
      }
    }
    if (!changed) break
  }
  const payments = supporting.filter(
    (e) =>
      e.status === 'payment' &&
      shared(refs, e) &&
      !conflicts(refs, e) &&
      e.destination !== 'unknown' &&
      !moneyIssue(e),
  )
  const onePayment =
    payments.length === 1 ||
    (payments.length > 1 &&
      !!payments[0].payment &&
      payments.every(
        (p) =>
          p.payment === payments[0].payment &&
          p.amount === payments[0].amount &&
          p.destination === payments[0].destination &&
          p.destinationId === payments[0].destinationId,
      ))
  const method = onePayment ? payments[0].destination : 'unknown'
  if (method !== 'unknown' && refs.destination === 'original')
    refs.destinationId ||= payments[0].destinationId
  return { refs, method }
}

function destination(e: RefundEvent, ledger: Ledger): 'same' | 'other' | 'check' {
  const { refs, method } = ledger
  if (e.destination === 'unknown' || refs.destination === 'unknown') return 'check'
  if (different(e.destinationId, refs.destinationId)) return 'other'
  if (e.destination === refs.destination) return 'same'
  const resolve = (d: Destination) => (d === 'original' ? method : d)
  if (resolve(e.destination) === resolve(refs.destination)) return 'same'
  if (e.destination === 'voucher' || refs.destination === 'voucher') return 'other'
  return 'check'
}

function dateConflict(earlier: RefundEvent, later: RefundEvent) {
  if (!earlier.date || !later.date) return false
  const iso = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  return !iso(earlier.date) || !iso(later.date) || earlier.date > later.date
}

// A reviewer can attach an unobscured copy only to the same identified
// posting. A known amount, reference, status or destination cannot be changed
// by declaring the contradictory screenshot to be a duplicate.
function supportedCopy(e: RefundEvent, source?: RefundEvent) {
  return (
    source &&
    !source.duplicateOf &&
    !moneyIssue(source) &&
    e.status === 'posted' &&
    source.status === e.status &&
    samePosting(e, source) &&
    !conflicts(e, source) &&
    (e.currency === undefined || e.currency === 'INR') &&
    (e.amount === null || e.amount === source.amount) &&
    (!e.issues.length ||
      (e.amount === null && e.issues.every((s) => /amount|right edge/i.test(s)))) &&
    !different(e.installment, source.installment) &&
    !different(e.date, source.date) &&
    !different(e.destinationId, source.destinationId) &&
    (e.destination === 'unknown' || e.destination === source.destination) &&
    (!e.manualGroup || e.manualGroup === source.manualGroup)
  )
}

/** Pure reconciliation. Only case-local IDs and fixed explanations leave this
 * module. Neither upload order nor the amount is ever a key for association. */
export function reconcile(events: RefundEvent[]): RefundResult {
  const byId = new Map(events.map((e) => [e.id, e]))
  const ordered = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const rows = new Map<string, DecisionRow>()
  const ledgers: Ledger[] = []
  const questions = new Set<string>()

  function mark(
    e: RefundEvent,
    disposition: DecisionRow['disposition'],
    reason: string,
    ledger?: Ledger,
  ) {
    rows.set(e.id, { id: e.id, groupId: ledger?.group.id ?? '', disposition, reason })
  }
  function hold(e: RefundEvent, reason: string, affected: Ledger[]) {
    mark(e, 'review', reason, affected.length === 1 ? affected[0] : undefined)
    questions.add(reason)
    for (const ledger of affected) ledger.group.questions.push(reason)
  }

  if (
    events.length !== ordered.length &&
    events.some((e) => JSON.stringify(e) !== JSON.stringify(byId.get(e.id)))
  ) {
    for (const e of ordered)
      hold(e, 'These records share a local ID. Reopen the affected images.', [])
    return { groups: [], rows: [...rows.values()], questions: [...questions] }
  }

  const purchases = ordered.filter(context)
  for (const e of ordered.filter((e) => e.status === 'approved')) {
    const issue = moneyIssue(e)
    const prior = ledgers.find(
      ({ refs: a }) =>
        (e.group ? e.group === a.group : !!e.returnId && e.returnId === a.returnId && !a.group) &&
        !different(e.order, a.order) &&
        e.destination === a.destination &&
        !different(e.destinationId, a.destinationId),
    )
    if (prior) {
      prior.aliases.add(e.id)
      if (!issue && prior.group.approved === e.amount && !conflicts(e, prior.refs)) {
        mark(e, 'duplicate', 'The same refund approval is already included.', prior)
      } else {
        prior.group.approved = null
        const reason = 'Check the conflicting amounts or references on these approvals.'
        for (const id of prior.aliases) hold(byId.get(id)!, reason, [prior])
      }
      continue
    }
    const group: RefundGroup = {
      id: e.id,
      approvalId: e.id,
      approved: issue ? null : e.amount,
      credited: 0,
      initiated: 0,
      gap: null,
      destination: e.destination,
      state: 'review',
      questions: [],
    }
    const ledger: Ledger = { ...bridge(e, purchases), group, aliases: new Set([e.id]), events: [] }
    const uncertain = ledgers.filter(
      (l) =>
        shared(e, l.refs) &&
        !conflicts(e, l.refs) &&
        (!e.group ||
          !l.refs.group ||
          e.destination === 'unknown' ||
          l.refs.destination === 'unknown') &&
        destination(e, l) !== 'other',
    )
    ledgers.push(ledger)
    if (uncertain.length) {
      const reason = 'Show a distinct refund ID and destination for each approval on this purchase.'
      for (const item of [...uncertain, ledger])
        hold(byId.get(item.group.approvalId)!, reason, [item])
    } else if (issue) hold(e, issue, [ledger])
    else if (e.destination === 'unknown') hold(e, destinationIssue, [ledger])
    else if (!shared(e, e))
      hold(e, 'Show an order, payment, invoice, return or refund ID on the approval.', [ledger])
    else
      mark(e, 'approval', 'The approval states the amount and destination of the refund.', ledger)
  }
  if (!ledgers.length) questions.add(missingApproval)

  const copies: RefundEvent[] = []
  const matches = new Map<RefundEvent, string>()
  for (const e of ordered) {
    if (e.status === 'approved') continue
    const target = e.duplicateOf && byId.get(e.duplicateOf)
    if (target && supportedCopy(e, target)) {
      copies.push(e)
      continue
    }
    if (['estimate', 'unrelated', 'cashback'].includes(e.status)) {
      mark(
        e,
        'excluded',
        e.status === 'cashback'
          ? 'Cashback is separate from this refund.'
          : e.status === 'estimate'
            ? 'An estimate cannot establish a refund approval.'
            : 'This row concerns a different transaction.',
      )
      continue
    }
    const possible = ledgers.filter(
      ({ refs }) => !different(e.order, refs.order) && !different(e.group, refs.group),
    )
    const direct = possible.filter(({ refs }) => shared(e, refs) && !conflicts(e, refs))
    if (context(e)) {
      mark(
        e,
        'context',
        direct.length
          ? 'A matching reference connects the purchase. It contributes no refund credit.'
          : 'Purchase evidence alone cannot establish a refund or credit.',
        direct.length === 1 ? direct[0] : undefined,
      )
      continue
    }
    if (e.duplicateOf) {
      const affected = ledgers.filter(
        (l) =>
          possible.includes(l) || (target && shared(target, l.refs) && !conflicts(target, l.refs)),
      )
      hold(e, 'Check that the clearer image shows the same posting and matching details.', affected)
      continue
    }
    if (!ledgers.length) {
      mark(e, 'review', missingApproval)
      continue
    }
    const original =
      e.status === 'reversed' &&
      e.reverses &&
      ordered.find((p) => p.status === 'posted' && p.posting === e.reverses)
    if (original && conflicts(e, original)) {
      const affected = ledgers.filter(
        (l) => possible.includes(l) || (shared(original, l.refs) && !conflicts(original, l.refs)),
      )
      hold(e, conflicting, affected)
      continue
    }
    if (!possible.length && !e.manualGroup) {
      const disputed = ledgers.filter((l) => e.issues.length && shared(e, l.refs))
      if (disputed.length) hold(e, conflicting, disputed)
      else
        mark(
          e,
          'excluded',
          ledgers.every((l) => different(e.order, l.refs.order))
            ? 'The order ID belongs to a different order.'
            : 'The refund ID belongs to a different refund.',
        )
      continue
    }
    // The posting identity can join two views of a row or a reversal to
    // the original row. Never carry a link across incompatible references.
    const posting = e.status === 'reversed' ? e.reverses : e.posting
    const peers = posting
      ? ordered.filter(
          (p) =>
            p !== e &&
            p.posting === posting &&
            (p.status === 'posted' || pending(p)) &&
            !p.issues.length &&
            !p.duplicateOf &&
            !conflicts(p, e),
        )
      : []
    let candidates = direct
    if (!candidates.length) {
      candidates = possible.filter(
        ({ refs }) =>
          !conflicts(e, refs) && peers.some((p) => shared(p, refs) && !conflicts(p, refs)),
      )
    }
    if (e.manualGroup) {
      candidates = possible.filter((l) => l.aliases.has(e.manualGroup!) && !conflicts(e, l.refs))
      if (candidates.length !== 1) {
        hold(
          e,
          'Check the manual association against the current approval and references.',
          ledgers,
        )
        continue
      }
    }
    if (candidates.length > 1) {
      const same = candidates.filter((l) => destination(e, l) === 'same')
      if (same.length) candidates = same
    }
    if (candidates.length !== 1) {
      if (inactive(e)) mark(e, 'excluded', 'This status shows no posted refund credit.')
      else if (candidates.length)
        hold(e, 'More than one approval fits. Show the specific refund ID.', candidates)
      else hold(e, possible.some((l) => conflicts(e, l.refs)) ? conflicting : missingLink, possible)
      continue
    }
    const ledger = candidates[0]
    const key = shared(e, ledger.refs)
    matches.set(
      e,
      e.manualGroup
        ? 'Linked by the reviewer.'
        : key
          ? 'Matches the ' + labels[key] + '.'
          : 'Matches the posting ID.',
    )
    ledger.events.push(e)
  }

  for (const ledger of ledgers) {
    const { events: linked, group } = ledger
    const review = (e: RefundEvent, reason: string) => hold(e, reason, [ledger])
    const credits: RefundEvent[] = []
    const waiting: RefundEvent[] = []
    const reversed = new Map<string, RefundEvent>()
    for (const e of linked) {
      if (e.status === 'reversed') continue
      if (inactive(e)) {
        mark(
          e,
          'excluded',
          'A debit, failed or cancelled transaction contributes no posted refund credit.',
          ledger,
        )
        continue
      }
      if (e.status === 'unknown') {
        review(
          e,
          'Show the status and direction beside the amount. Success alone cannot establish a credit.',
        )
        continue
      }
      const issue = moneyIssue(e)
      const to = destination(e, ledger)
      const related = linked.filter((p) => p !== e && p.status !== 'reversed' && sameLeg(e, p))
      if (issue) review(e, issue)
      else if (e.reverses) review(e, reversal)
      else if (to === 'other')
        mark(
          e,
          'excluded',
          'Destination mismatch. This credit goes to a different destination.',
          ledger,
        )
      else if (to !== 'same') review(e, destinationIssue)
      else if (e.status === 'posted' && !e.posting)
        review(e, 'Show the complete posting ID to rule out a duplicate credit.')
      else if (
        related.some(
          (p) =>
            inactive(p) ||
            p.status === 'unknown' ||
            p.amount !== e.amount ||
            !!moneyIssue(p) ||
            different(p.installment, e.installment) ||
            conflicts(p, e) ||
            different(p.destinationId, e.destinationId) ||
            destination(p, ledger) !== 'same' ||
            (p.status === e.status &&
              (different(p.date, e.date) || different(p.posting, e.posting))),
        ) ||
        ledgers.some(
          (l) => l !== ledger && l.events.some((p) => p.status === 'posted' && samePosting(p, e)),
        ) ||
        (e.status === 'posted' &&
          ordered.some((p) => p.status === 'posted' && samePosting(p, e) && conflicts(p, e)))
      ) {
        review(e, overlap)
      } else if (
        related.some(
          (p) =>
            (pending(p) && e.status === 'posted' && dateConflict(p, e)) ||
            (pending(e) && p.status === 'posted' && dateConflict(e, p)),
        )
      )
        review(e, chronology)
      else if (pending(e)) waiting.push(e)
      else if (credits.some((p) => samePosting(e, p)))
        mark(
          e,
          'duplicate',
          'Same posting ID and matching details. This repeated credit counts only once.',
          ledger,
        )
      else credits.push(e)
    }

    for (const e of linked.filter((e) => e.status === 'reversed')) {
      const original = credits.find((p) => p.posting === e.reverses)
      const prior = reversed.get(e.reverses)
      if (
        moneyIssue(e) ||
        !original ||
        Math.abs(e.amount!) !== original.amount ||
        ordered.some(
          (p) => p.status === 'reversed' && samePosting(p, e) && different(p.reverses, e.reverses),
        ) ||
        conflicts(original, e) ||
        different(e.installment, original.installment) ||
        different(e.destinationId, original.destinationId) ||
        (e.destination !== 'unknown' && destination(e, ledger) !== 'same')
      )
        review(e, reversal)
      else if (dateConflict(original, e)) review(e, chronology)
      else if (prior && (different(e.posting, prior.posting) || different(e.date, prior.date)))
        review(e, reversal)
      else if (prior) mark(e, 'duplicate', 'This full reversal has already been applied.', ledger)
      else {
        reversed.set(e.reverses, e)
        mark(
          e,
          'reversal',
          'The full reversal names the original posting. Its credit is removed once.',
          ledger,
        )
      }
    }
    for (const e of credits) {
      if (reversed.has(e.posting)) {
        mark(
          e,
          'superseded',
          'A linked full reversal removes this posting from the net credit.',
          ledger,
        )
      } else if (!Number.isSafeInteger(group.credited + e.amount!)) {
        review(e, 'The combined credits exceed the safe range for exact paise. Check the amounts.')
      } else {
        group.credited += e.amount!
        mark(
          e,
          'counted',
          matches.get(e) + ' A distinct posting shows the credit at the approved destination.',
          ledger,
        )
      }
    }
    const seen: RefundEvent[] = []
    for (const e of waiting) {
      if (credits.some((p) => sameLeg(e, p)))
        mark(e, 'superseded', 'A matching posting supersedes this earlier status.', ledger)
      else if (seen.some((p) => sameLeg(e, p)))
        mark(e, 'duplicate', 'The same pending installment is already shown.', ledger)
      else if (
        waiting.some(
          (p) =>
            p !== e &&
            p.amount === e.amount &&
            !sameLeg(e, p) &&
            !different(e.posting, p.posting) &&
            !different(e.installment, p.installment),
        )
      )
        review(
          e,
          'Show the posting or installment ID for each pending entry to rule out duplicates.',
        )
      else if (!Number.isSafeInteger(group.initiated + e.amount!))
        review(e, 'Check the combined pending amounts. They exceed the safe range.')
      else {
        seen.push(e)
        group.initiated += e.amount!
        mark(
          e,
          'pending',
          matches.get(e) + ' This transfer has started. A posted credit is still needed.',
          ledger,
        )
      }
    }
    group.questions = unique(group.questions)
    if (!group.questions.length && group.approved !== null) {
      group.gap = group.approved - group.credited
      group.state = group.gap === 0 ? 'exact' : group.gap > 0 ? 'gap' : 'excess'
    }
  }
  for (const e of copies) {
    const source = rows.get(e.duplicateOf!)!
    rows.set(e.id, {
      id: e.id,
      groupId: source.groupId,
      disposition: 'duplicate',
      reason: 'The reviewer linked a clearer image of this posting. Both views are retained.',
    })
  }
  return {
    groups: ledgers.map((l) => l.group),
    rows: ordered.map((e) => rows.get(e.id)!),
    questions: [...questions].sort(),
  }
}

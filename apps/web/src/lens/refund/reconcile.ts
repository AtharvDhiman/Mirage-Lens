import { futureDate, normalizeDate } from './safety'
import { destinationUnclear, destinationEdited, recipientIssue, visualReview } from './beneficiary'
import {
  ids,
  type DecisionRow,
  type RefundEvent,
  type RefundGroup,
  type RefundResult,
} from './types'

const links = ['group', 'returnId', 'order', 'payment', 'invoice'] as const
const labels = {
  group: 'refund ID',
  returnId: 'return ID',
  order: 'order ID',
  payment: 'payment reference',
  invoice: 'invoice ID',
}
const conflicting = 'Check the conflicting references against a complete screenshot.'
export const orderConflict =
  'This refund ID appears on a different order. Check both order IDs and add a posting for the approved order.'
export const orderUnknown =
  'Several orders share this refund ID. Show the approval with both the order ID and refund ID.'
const missingLink = 'Show a reference linking this row to the approval, or review the association.'
const overlap = 'Check the amount, status and references for this repeated posting or installment.'
const reversal = 'Show the full reversal amount and the ID of the original credit it reverses.'
const chronology = 'Check the dates and sequence of these changes in status.'
const missingApproval = 'Add the refund approval showing its amount, destination and reference.'
const amountIssue = 'Show the complete INR amount, including the right edge and all digits.'
const destinationIssue = 'Show the refund destination and the matching payment method.'
const maskedIssue = 'Show the complete, unmasked reference before linking this row.'
const disputedIssue =
  'The readings conflict. Check the status, amount and references against the original.'
const context = (e: RefundEvent) => ['order', 'invoice', 'payment'].includes(e.status)
const pending = (e: RefundEvent) => e.status === 'initiated' || e.status === 'pending'
const inactive = (e: RefundEvent) => ['debit', 'failed', 'cancelled'].includes(e.status)
const different = (a?: string, b?: string) => !!a && !!b && a !== b
const masked = (value?: string) =>
  !!value && /x{2,}|[•●…■]|\.\.\.|[*?]{2,}|[*?]\d|\d[*?]/i.test(value)
const shared = (a: RefundEvent, b: RefundEvent) =>
  links.find((k) => a[k] && !masked(a[k]) && a[k] === b[k])
const conflicts = (a: RefundEvent, b: RefundEvent) => links.some((k) => different(a[k], b[k]))
const samePosting = (a: RefundEvent, b: RefundEvent) => !!a.posting && a.posting === b.posting
const sameLeg = (a: RefundEvent, b: RefundEvent) =>
  samePosting(a, b) || (!!a.installment && a.installment === b.installment)
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort()

// Return an empty day for an optional or unrelated date, and null for a
// transaction date that was present but could not be interpreted safely.
function day(e: RefundEvent) {
  if (!e.date || ['promise', 'statement', 'order'].includes(e.dateKind ?? '')) return ''
  if (e.dateKind === 'unknown') return null
  if (e.dateKind === 'approval' && e.status !== 'approved') return ''
  if (e.dateKind === 'posting' && e.status !== 'posted') return ''
  if (e.dateKind === 'initiation' && !pending(e)) return ''
  if (e.dateKind === 'reversal' && e.status !== 'reversed') return ''
  const iso = normalizeDate(e.date)
  if (iso && !pending(e) && futureDate(iso)) return null
  return iso
}

function dateConflict(earlier: RefundEvent, later: RefundEvent) {
  const a = day(earlier)
  const b = day(later)
  return a === null || b === null || (!!a && !!b && a > b)
}

function differentDay(a: RefundEvent, b: RefundEvent) {
  const left = day(a)
  const right = day(b)
  return left === null || right === null || (!!left && !!right && left !== right)
}

function differentInstrument(a: RefundEvent, b: RefundEvent) {
  return (
    (a.destination === 'bank' && b.destination === 'bank' && !!recipientIssue(a, b)) ||
    different(a.instrumentHint, b.instrumentHint) ||
    (a.instrument !== 'unknown' &&
      b.instrument !== 'unknown' &&
      different(a.instrument, b.instrument))
  )
}

function evidenceIssue(e: RefundEvent): string {
  if (day(e) === null) return chronology
  if (ids.some((k) => masked(e[k]))) return maskedIssue
  if (e.issues.includes(destinationEdited)) return destinationEdited
  if (e.beneficiary?.kind === 'uncertain' || e.issues.includes(destinationUnclear))
    return destinationUnclear
  if (e.issues.some((s) => /date|chronology/i.test(s))) return chronology
  if (e.issues.some((s) => /conflict|disagree|contradict/i.test(s))) return disputedIssue
  return ''
}

function invalidAmount(e: RefundEvent): string {
  if (e.currency !== undefined && e.currency !== 'INR')
    return 'Verify the currency on this row. Only explicit INR amounts can be compared.'
  if (e.amount === null || !Number.isSafeInteger(e.amount)) return amountIssue
  if (e.amount <= 0 && !(e.status === 'reversed' && e.amount < 0))
    return 'Check the sign and direction of the amount on this row.'
  return ''
}

function moneyIssue(e: RefundEvent): string {
  return (
    invalidAmount(e) ||
    evidenceIssue(e) ||
    (e.issues.length ? 'Check the disputed fields on this row against a clear original.' : '')
  )
}

type Ledger = {
  refs: RefundEvent
  group: RefundGroup
  aliases: Set<string>
  method?: RefundEvent
  events: RefundEvent[]
}

// Close the chain only across explicit, same-namespace references. If two
// payments fit the same purchase, neither can supply its missing payment ID.
function bridge(approval: RefundEvent, purchases: RefundEvent[]) {
  const refs = { ...approval }
  const supporting = purchases.filter(
    (e) =>
      !e.issues.length &&
      !e.duplicateOf &&
      !evidenceIssue(e) &&
      (e.status !== 'payment' || !moneyIssue(e)),
  )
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
  // Also inspect disputed copies. Discarding an ambiguous payment first
  // would make the other payment appear unique.
  const payments = purchases.filter(
    (e) => e.status === 'payment' && shared(refs, e) && !conflicts(refs, e),
  )
  const onePayment =
    payments.length > 0 &&
    (payments.length === 1 || !!payments[0].payment) &&
    unique(payments.map((p) => day(p) ?? '')).length <= 1 &&
    payments.every(
      (p) =>
        !moneyIssue(p) &&
        !p.duplicateOf &&
        p.destination !== 'unknown' &&
        p.destination !== 'original' &&
        p.payment === payments[0].payment &&
        p.amount === payments[0].amount &&
        p.destination === payments[0].destination &&
        p.destinationId === payments[0].destinationId &&
        !differentInstrument(p, payments[0]) &&
        p.instrument === payments[0].instrument &&
        p.instrumentHint === payments[0].instrumentHint,
    )
  const method = onePayment ? payments[0] : undefined
  return { refs, method }
}

function recipientProblem(e: RefundEvent, { refs, method }: Ledger) {
  const a = refs.destination === 'original' ? method : refs
  const b = e.destination === 'original' ? method : e
  if (!a || !b || a.destination !== 'bank' || b.destination !== 'bank') return ''
  return recipientIssue(a, b)
}

function destination(e: RefundEvent, ledger: Ledger): 'same' | 'other' | 'check' {
  const { refs, method } = ledger
  if (e.destination === 'unknown' || refs.destination === 'unknown') return 'check'
  if (recipientProblem(e, ledger)) return 'check'
  if (different(e.destinationId, refs.destinationId)) return 'other'
  const original = e.destination === 'original' || refs.destination === 'original'
  if (original) {
    if (
      !method ||
      [e, refs].some(
        (p) => differentInstrument(p, method) || different(p.destinationId, method.destinationId),
      )
    )
      return 'check'
    if ([e, refs].some((p) => p.destination !== 'original' && p.destination !== method.destination))
      return 'other'
  } else if (e.destination !== refs.destination) return 'other'
  return differentInstrument(e, refs) ? 'check' : 'same'
}

// A reviewer can attach an unobscured copy only to the same identified
// posting. A known amount, reference, status or destination cannot be changed
// by declaring the contradictory screenshot to be a duplicate.
function supportedCopy(e: RefundEvent, source?: RefundEvent) {
  return (
    source &&
    !source.duplicateOf &&
    !moneyIssue(source) &&
    !evidenceIssue(e) &&
    e.status === 'posted' &&
    source.status === e.status &&
    samePosting(e, source) &&
    !conflicts(e, source) &&
    (e.currency === undefined || e.currency === 'INR') &&
    (e.amount === null || e.amount === source.amount) &&
    (!e.issues.length ||
      (e.amount === null && e.issues.every((s) => /amount|right edge/i.test(s)))) &&
    !different(e.installment, source.installment) &&
    !differentDay(e, source) &&
    (!day(e) || day(source)) &&
    !differentInstrument(e, source) &&
    (!e.instrument || e.instrument === 'unknown' || e.instrument === source.instrument) &&
    (!e.instrumentHint || source.instrumentHint) &&
    (!e.destinationId || e.destinationId === source.destinationId) &&
    links.every((key) => !e[key] || source[key]) &&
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
      if (
        !issue &&
        prior.group.approved === e.amount &&
        !conflicts(e, prior.refs) &&
        !differentInstrument(e, prior.refs) &&
        !differentDay(e, prior.refs)
      ) {
        // A clearer duplicate can fill a gap in its first copy, but cannot
        // override a known reference, calendar day or payment instrument.
        const merged = { ...prior.refs }
        if (!day(merged) && day(e)) {
          merged.date = e.date
          merged.dateKind = e.dateKind
        }
        if (!merged.instrument || merged.instrument === 'unknown') merged.instrument = e.instrument
        merged.instrumentHint ||= e.instrumentHint
        merged.destinationId ||= e.destinationId
        for (const k of links) merged[k] ||= e[k]
        Object.assign(prior, bridge(merged, purchases))
        mark(e, 'duplicate', 'The same refund approval is already included.', prior)
      } else {
        prior.group.approved = null
        const reason = differentDay(e, prior.refs)
          ? chronology
          : differentInstrument(e, prior.refs)
            ? destinationIssue
            : 'Check the conflicting amounts or references on these approvals.'
        for (const id of prior.aliases) hold(byId.get(id)!, reason, [prior])
      }
      continue
    }
    const group: RefundGroup = {
      id: e.id,
      approvalId: e.id,
      approved: invalidAmount(e) || e.issues.length ? null : e.amount,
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
  const disputedCopies = new Set<string>()
  const otherOrders: { event: RefundEvent; affected: Ledger[] }[] = []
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
    // Detect conflicting orders before duplicate, manual and posting links can
    // hide them. A separate approval can disambiguate this refund ID only when
    // it actually names both the order and refund on the posting.
    const collisions =
      e.order &&
      e.group &&
      !masked(e.group) &&
      !inactive(e) &&
      !possible.some(({ refs }) => refs.order === e.order && refs.group === e.group)
        ? ledgers.filter(({ refs }) => refs.group === e.group && different(refs.order, e.order))
        : []
    if (collisions.length) otherOrders.push({ event: e, affected: collisions })
    if (e.duplicateOf) {
      if (e.posting) disputedCopies.add(e.posting)
      const affected = ledgers.filter(
        (l) =>
          possible.includes(l) ||
          collisions.includes(l) ||
          (target && shared(target, l.refs) && !conflicts(target, l.refs)),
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
        (l) =>
          possible.includes(l) ||
          collisions.includes(l) ||
          (shared(original, l.refs) && !conflicts(original, l.refs)),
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
            !moneyIssue(p) &&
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
    if (collisions.length && candidates.length) {
      hold(e, orderConflict, candidates)
      continue
    }
    if (candidates.length > 1) {
      // A partial hint can flag a contradiction but cannot choose one of
      // several refunds for a shared purchase.
      const viable = candidates.filter((l) => destination(e, l) !== 'other')
      if (viable.length) candidates = viable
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
    const colliding = otherOrders.some(({ affected }) => affected.includes(ledger))
    const unanchored =
      !ledger.refs.order &&
      ledger.refs.group &&
      unique(
        linked.filter((e) => !inactive(e) && e.group === ledger.refs.group).map((e) => e.order),
      ).length > 1
    const review = (e: RefundEvent, reason: string) => hold(e, reason, [ledger])
    const credits: RefundEvent[] = []
    const waiting: RefundEvent[] = []
    const reversed = new Map<string, RefundEvent>()
    const approvalRow = rows.get(group.approvalId)!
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
          evidenceIssue(e) ||
            'Show the status and direction beside the amount. Success alone cannot establish a credit.',
        )
        continue
      }
      const issue = moneyIssue(e)
      const to = destination(e, ledger)
      const related = linked.filter((p) => p !== e && p.status !== 'reversed' && sameLeg(e, p))
      if (issue) review(e, issue)
      else if (approvalRow.disposition === 'review') review(e, approvalRow.reason)
      else if (disputedCopies.has(e.posting)) review(e, overlap)
      else if (e.reverses) review(e, reversal)
      else if (to === 'other')
        mark(
          e,
          'excluded',
          'Destination mismatch. This credit goes to a different destination.',
          ledger,
        )
      else if (to !== 'same') review(e, recipientProblem(e, ledger) || destinationIssue)
      else if (unanchored && e.group === ledger.refs.group) review(e, orderUnknown)
      else if (colliding && !e.order && e.group === ledger.refs.group) review(e, orderConflict)
      else if (e.status === 'posted' && !e.posting)
        review(e, 'Show the complete posting ID to rule out a duplicate credit.')
      else if (
        dateConflict(ledger.refs, e) ||
        related.some(
          (p) =>
            dateConflict(ledger.refs, p) ||
            (pending(p) && e.status === 'posted' && dateConflict(p, e)) ||
            (pending(e) && p.status === 'posted' && dateConflict(e, p)) ||
            (p.status === e.status && differentDay(p, e)),
        )
      )
        review(e, chronology)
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
            differentInstrument(p, e) ||
            destination(p, ledger) !== 'same' ||
            (p.status === e.status && different(p.posting, e.posting)),
        ) ||
        ledgers.some(
          (l) => l !== ledger && l.events.some((p) => p.status === 'posted' && samePosting(p, e)),
        ) ||
        (e.status === 'posted' &&
          ordered.some(
            (p) =>
              (p.status === 'posted' || inactive(p) || pending(p)) &&
              samePosting(p, e) &&
              conflicts(p, e),
          ))
      ) {
        review(e, overlap)
      } else if (pending(e)) waiting.push(e)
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
          (p) =>
            samePosting(p, e) &&
            (p.status === 'posted' ||
              (p.status === 'reversed' && different(p.reverses, e.reverses))),
        ) ||
        conflicts(original, e) ||
        differentInstrument(original, e) ||
        different(e.installment, original.installment) ||
        different(e.destinationId, original.destinationId) ||
        (e.destination !== 'unknown' && destination(e, ledger) !== 'same')
      )
        review(e, reversal)
      else if (
        dateConflict(ledger.refs, e) ||
        linked.some((p) => p.status !== 'reversed' && sameLeg(p, original) && dateConflict(p, e))
      )
        review(e, chronology)
      else if (
        prior &&
        (different(e.posting, prior.posting) ||
          differentDay(e, prior) ||
          differentInstrument(e, prior))
      )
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
          matches.get(e) +
            (e.destination === 'bank' && (!e.beneficiary || e.beneficiary.kind === 'generic')
              ? ' The method matches. The account number is unverified.'
              : ' A distinct posting shows the credit at the approved destination.'),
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
    // A page transcription can drop the entire recipient line twice.
    // Never clear a model-only exact result on the strength of two generic
    // "Bank" readings. Apply the same rule to the screen and both reports.
    if (!group.questions.length && group.approved !== null && group.credited === group.approved) {
      const unconfirmed = [
        ledger.refs,
        ...(ledger.refs.destination === 'original' && ledger.method ? [ledger.method] : []),
      ].filter((e) => e.needsVerification)
      for (const e of unconfirmed) review(e, visualReview)
      for (const e of credits) {
        if (
          rows.get(e.id)?.disposition !== 'counted' ||
          (!unconfirmed.length && !e.needsVerification)
        )
          continue
        group.credited -= e.amount!
        review(e, visualReview)
      }
    }
  }
  // A refund ID reused on another order does not prove a shortfall. Only
  // an independently counted posting for this order makes the other row
  // safely excludable. Wait for reversals and duplicate checks first.
  for (const { event: e, affected } of otherOrders) {
    const unresolved = affected.filter(
      ({ group, refs, events }) =>
        group.questions.every((question) => question === orderConflict) &&
        !events.some((p) => p.order === refs.order && rows.get(p.id)?.disposition === 'counted'),
    )
    if (unresolved.length) {
      const ambiguous = rows.get(e.id)?.disposition === 'review'
      hold(e, orderConflict, unresolved)
      if (ambiguous) mark(e, 'review', orderConflict)
    }
  }
  for (const { group } of ledgers) {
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

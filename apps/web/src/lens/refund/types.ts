import { z } from 'zod'
import type { Region, TextLine } from '../ocr'

export const statuses = [
  'order',
  'invoice',
  'payment',
  'approved',
  'initiated',
  'pending',
  'posted',
  'debit',
  'failed',
  'cancelled',
  'reversed',
  'unknown',
  'unrelated',
  'cashback',
  'estimate',
] as const
export const destinations = ['bank', 'original', 'voucher', 'unknown'] as const
export const instruments = ['upi', 'credit-card', 'debit-card', 'card', 'bank', 'unknown'] as const
export const dateKinds = [
  'approval',
  'posting',
  'initiation',
  'reversal',
  'statement',
  'promise',
  'order',
  'event',
  'unknown',
] as const
export const ids = [
  'order',
  'invoice',
  'payment',
  'returnId',
  'group',
  'posting',
  'installment',
  'reverses',
  'destinationId',
] as const
export type EventStatus = (typeof statuses)[number]
export type Destination = (typeof destinations)[number]
export type Instrument = (typeof instruments)[number]
export type DateKind = (typeof dateKinds)[number]
const key = z.string().max(96)
const amount = z.number().int().safe().nullable()
// Kept only in the local ledger. Reports use fixed comparisons and image numbers.
const beneficiarySchema = z
  .object({
    kind: z.enum(['generic', 'full', 'masked', 'uncertain']),
    role: z.enum(['recipient', 'payer', 'ambiguous']),
    instrument: z.enum(instruments),
    source: z.enum(['ocr', 'vision', 'manual']),
    line: z.number().int(),
    endLine: z.number().int(),
    confidence: z.number().min(0).max(100).nullable(),
    value: z.string().max(128),
    visible: z
      .array(
        z.object({
          edge: z.enum(['start', 'end']),
          offset: z.number().int().nonnegative(),
          char: z.string().length(1),
        }),
      )
      .max(128),
  })
  .strict()
export type Beneficiary = z.infer<typeof beneficiarySchema>
export const eventSchema = z
  .object({
    id: key.min(1),
    docId: key.min(1),
    status: z.enum(statuses),
    amount,
    destination: z.enum(destinations),
    order: key,
    invoice: key,
    payment: key,
    returnId: key,
    group: key,
    posting: key,
    installment: key,
    reverses: key,
    date: key,
    dateKind: z.enum(dateKinds).optional(),
    instrument: z.enum(instruments).optional(),
    instrumentHint: key.optional(),
    beneficiary: beneficiarySchema.optional(),
    needsVerification: z.boolean().optional(),
    issues: z.array(z.string().max(250)).max(64),
    manualGroup: key.optional(),
    duplicateOf: key.optional(),
    currency: key.optional(),
    destinationId: key.optional(),
    page: z.number().int().nonnegative().optional(),
    row: z.number().int().nonnegative().optional(),
  })
  .strict()
export type RefundEvent = z.infer<typeof eventSchema>
export type DecisionRow = {
  id: string
  groupId: string
  disposition:
    | 'context'
    | 'approval'
    | 'counted'
    | 'excluded'
    | 'pending'
    | 'duplicate'
    | 'reversal'
    | 'superseded'
    | 'review'
  reason: string
}
export type RefundGroup = {
  id: string
  approvalId: string
  approved: number | null
  credited: number
  initiated: number
  gap: number | null
  destination: Destination
  state: 'gap' | 'exact' | 'excess' | 'review'
  questions: string[]
}
export type RefundResult = { groups: RefundGroup[]; rows: DecisionRow[]; questions: string[] }
export type FieldKey = (typeof ids)[number] | 'date' | 'amount' | 'status' | 'destination'
export type Fields = Partial<Record<FieldKey, string>>
export type Source = 'ocr' | 'vision' | 'assisted' | 'manual'
export type Trace = {
  key: FieldKey
  raw: string
  line: number
  snippet: string
  box?: Region
  reader: Source
  normalized: string | number | null
  state: 'read' | 'confirm' | 'unknown' | 'edited' | 'confirmed'
  reason?: string
}
export type Row = {
  identity?: string
  layout?: {
    header?: string
    direction?: 'credit' | 'debit' | 'unknown'
    balance?: string
    sourceLines: number[]
    amountColumn?: string
    excluded?: string[]
  }
  event: RefundEvent
  fields: Fields
  trace: Trace[]
  ocr: Fields
  vision: Fields
  box?: Region
  lines: string[]
  disputed: FieldKey[]
}
export type Input = {
  maskedLines?: number[]
  incomplete?: string
  visual?: {
    identity: string
    raw: string
    kind: 'direction' | 'status' | 'posting' | 'currency' | 'beneficiary'
    region: Region
    header?: Region
    prompt: string
    version: string
    cached: boolean
    elapsedMs: number
  }[]
  raw: string
  lines?: TextLine[]
  vision?: string
  region?: Region
  focus?: string
  source: Source
  version: string
}
export type Correction = {
  edits: Fields
  confirmed?: FieldKey[]
  manualGroup?: string
  duplicateOf?: string
}
export type Changes = Record<string, Correction>
export const caseSchema = z
  .object({ schema: z.literal('mirage-refund-v1'), events: z.array(eventSchema).max(256) })
  .strict()

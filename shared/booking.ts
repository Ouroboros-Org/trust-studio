import { z } from 'zod'
import { lengths, slots } from './time.js'
const id = z.uuid()
const revision = z.number().int().nonnegative()
const inline = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^\x00-\x1f\x7f]+$/)
const placement = z.strictObject({
  site: inline,
  name: inline,
  metal: inline,
  mm: z.number().min(2).max(14),
  price: z.number().int().min(0).max(100000),
})
export const booking = z.strictObject({
  id,
  revision,
  day: z.iso.date(),
  minute: z.number().refine((n) => slots.includes(n)),
  duration: z.number().refine((n) => lengths.includes(n)),
  client: inline,
  contact: z.union([inline, z.literal('')]),
  notes: z.string().max(800),
  side: z.enum(['Left', 'Right']),
  map: z.boolean(),
  items: z.array(placement).min(1).max(12),
  image: z
    .string()
    .max(2100000)
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/)
    .optional(),
})
export type Booking = z.infer<typeof booking>
export type Entry = Omit<Booking, 'image' | 'notes'>
export const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('login'), key: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ action: z.literal('logout') }),
  z.strictObject({ action: z.literal('status') }),
  z.strictObject({ action: z.literal('list'), after: id.optional() }),
  z.strictObject({ action: z.literal('get'), id }),
  z.strictObject({ action: z.literal('save'), value: booking }),
  z.strictObject({ action: z.literal('delete'), id, revision }),
])
export type Command = z.infer<typeof command>

export type Interval = { id: string; day: string; minute: number; duration: number }
export const slots = Array.from({ length: 18 }, (_, i) => 540 + i * 30)
export const lengths = [30, 60, 90, 120]
const two = (n: number) => String(n).padStart(2, '0')
export const clock = (minute: number) => two(Math.floor(minute / 60)) + ':' + two(minute % 60)
export function nowIn(zone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const val = (name: string) => parts.find((p) => p.type === name)!.value
  return {
    day: [val('year'), val('month'), val('day')].join('-'),
    minute: +val('hour') * 60 + +val('minute'),
  }
}
export const shift = (day: string, offset: number) =>
  new Date(Date.parse(day + 'T12:00Z') + offset * 86400000).toISOString().slice(0, 10)
export const displayDay = (day: string, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) =>
  new Date(day + 'T12:00Z').toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' })
export function future(value: Interval, now: Pick<Interval, 'day' | 'minute'>) {
  return (
    (value.day > now.day || (value.day === now.day && value.minute > now.minute)) &&
    value.minute + value.duration <= 1080 &&
    slots.includes(value.minute) &&
    lengths.includes(value.duration)
  )
}
export const conflict = (a: Interval, b: Interval) =>
  a.id !== b.id &&
  a.day === b.day &&
  a.minute < b.minute + b.duration &&
  b.minute < a.minute + a.duration

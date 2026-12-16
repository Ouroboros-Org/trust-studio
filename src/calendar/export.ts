import type { Booking } from '../../shared/booking'
import { clock, displayDay, nowIn } from '../../shared/time'

export function message(b: Booking, zone: string) {
  return (
    'Your piercing appointment is booked for ' +
    displayDay(b.day) +
    ' at ' +
    clock(b.minute) +
    ' (' +
    zone +
    ').\n' +
    b.side +
    ' ear · ' +
    b.items
      .map((p) => p.site + (p.name === 'Placement only' ? '' : ' — ' + p.name + ' (' + p.metal + ')'))
      .join(', ') +
    '.'
  )
}
function utc(day: string, minute: number, zone: string) {
  const ref = new Date(day + 'T' + clock(minute) + ':00Z')
  const local = nowIn(zone, ref)
  const diff = Date.parse(local.day + 'T' + clock(local.minute) + ':00Z') - ref.getTime()
  return new Date(ref.getTime() - diff)
}
function stamp(date: Date) {
  return date.toISOString().replaceAll(/[-:]/g, '').split('.')[0] + 'Z'
}
export function eventFile(b: Booking, zone: string) {
  const start = utc(b.day, b.minute, zone)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TRUST Studio//Calendar//EN',
    'BEGIN:VEVENT',
    'UID:' + b.id + '@trust-studio',
    'SEQUENCE:' + b.revision,
    'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(start),
    'DTEND:' + stamp(new Date(start.getTime() + b.duration * 60000)),
    'SUMMARY:Piercing appointment',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export function previewFile(image: string) {
  const bytes = Uint8Array.from(atob(image.split(',')[1]), (c) => c.charCodeAt(0))
  return new File([bytes], 'fitting.jpg', { type: 'image/jpeg' })
}

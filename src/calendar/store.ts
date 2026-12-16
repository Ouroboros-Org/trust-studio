import type { Booking, Command, Entry } from '../../shared/booking'
import { conflict, future, nowIn } from '../../shared/time'

export const shared = import.meta.env.VITE_STUDIO_MODE === 'shared'
export const zone = import.meta.env.VITE_STUDIO_TIMEZONE || 'Europe/Berlin'
export const now = () => nowIn(zone)

let context = ''
export async function remote<T>(command: Command): Promise<T> {
  const res = await fetch('/api/studio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Studio-Context': context },
    cache: 'no-store',
    body: JSON.stringify(command),
  })
  if (res.status === 401 && command.action !== 'login') window.dispatchEvent(new Event('sessionexpired'))
  if (!res.headers.get('content-type')?.includes('application/json'))
    throw Error('Studio service unavailable.')
  const result = await res.json()
  if (!res.ok) throw Error(result.error || 'Could not reach this studio.')
  if (command.action === 'login' || command.action === 'status') context = result.context
  return result
}
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('trust-studio-demo', 1)
    req.onupgradeneeded = () => {
      for (const name of ['entries', 'bookings']) req.result.createObjectStore(name, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(Error('Allow browser storage to use the demo calendar.'))
  })
}
async function local<T>(
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction, set: (result: T) => void, fail: (msg: string) => void) => void,
) {
  const db = await database()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['entries', 'bookings'], mode)
      let result: T,
        reason = 'Could not save calendar data. Check available storage.'
      tx.onabort = () => reject(Error(reason))
      tx.oncomplete = () => resolve(result)
      run(
        tx,
        (r) => {
          result = r
        },
        (msg) => {
          reason = msg
          tx.abort()
        },
      )
    })
  } finally {
    db.close()
  }
}
async function sharedList() {
  const entries: Entry[] = []
  for (;;) {
    const rows = await remote<Entry[]>({ action: 'list', after: entries.at(-1)?.id })
    entries.push(...rows)
    if (rows.length < 250) return entries
  }
}
export const list = () =>
  shared
    ? sharedList()
    : local<Entry[]>('readonly', (tx, set) => {
        const rows = tx.objectStore('entries').getAll()
        rows.onsuccess = () => set(rows.result)
      })
export const get = (id: string) =>
  shared
    ? remote<Booking>({ action: 'get', id })
    : local<Booking>('readonly', (tx, set, fail) => {
        const req = tx.objectStore('bookings').get(id)
        req.onsuccess = () => (req.result ? set(req.result) : fail('This booking no longer exists.'))
      })
async function write(value: Booking, remove = false) {
  if (!remove && !future(value, now())) throw Error('Please choose a future time.')
  if (shared) {
    if (remove) {
      await remote({ action: 'delete', id: value.id, revision: value.revision })
      return value
    }
    const saved = await remote<{ revision: number }>({ action: 'save', value })
    return { ...value, revision: saved.revision }
  }
  return local<Booking>('readwrite', (tx, set, fail) => {
    const entries = tx.objectStore('entries'),
      bookings = tx.objectStore('bookings')
    const rows = entries.getAll()
    rows.onsuccess = () => {
      const all: Entry[] = rows.result
      const existing = all.find((b) => b.id === value.id)
      if ((existing?.revision ?? 0) !== value.revision)
        return fail('This appointment changed. Reopen the calendar.')
      if (remove) {
        entries.delete(value.id)
        bookings.delete(value.id)
        set(value)
        return
      }
      if (all.some((b) => conflict(value, b)))
        return fail('That time was just booked. Choose another opening.')
      const next = { ...value, revision: value.revision + 1 }
      const { image, notes, ...summary } = next
      entries.put(summary)
      bookings.put(next)
      set(next)
    }
  })
}
export const save = (value: Booking) => write(value)
export const erase = (value: Booking) => write(value, true)

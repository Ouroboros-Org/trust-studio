import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID, randomBytes } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { handle, digest, type Query } from '../server/studio'
import { nowIn, future, conflict } from '../shared/time'

test('day boundaries follow the studio clock and adjacent bookings can touch', () => {
  const now = nowIn('Europe/Berlin', new Date('2030-07-01T22:15Z'))
  assert.deepEqual(now, { day: '2030-07-02', minute: 15 })
  const a = { id: 'a', day: now.day, minute: 960, duration: 120 }
  assert(future(a, now))
  assert(!future({ ...a, minute: 990 }, now))
  assert(!conflict(a, { ...a, id: 'b', minute: 930, duration: 30 }))
  assert(conflict(a, { ...a, id: 'b', minute: 930, duration: 60 }))
})
test('real PostgreSQL schema enforces isolated, non-overlapping studio bookings and revision checks', async (t) => {
  const db = await PGlite.create({ extensions: { btree_gist } })
  t.after(() => db.close())
  await db.exec(readFileSync('server/schema.sql', 'utf8'))
  const query: Query = async (sql, params) => (await db.query<Record<string, unknown>>(sql, params)).rows
  const key = () => randomBytes(32).toString('hex')
  const first = key(),
    second = key(),
    keys = { [digest(first)]: 'studio1', [digest(second)]: 'studio2' }
  const origin = 'https://test.example'
  const call = (
    body: unknown,
    cookie = '',
    site = origin,
    context = digest('tab:' + cookie.split('=')[1]),
  ) =>
    handle(
      new Request(origin + '/api/studio', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: site,
          cookie,
          'x-studio-context': context,
        },
        body: JSON.stringify(body),
      }),
      query,
      keys,
      'Europe/Berlin',
    )
  async function login(key: string) {
    const response = await call({ action: 'login', key })
    assert.equal(response.status, 200)
    const header = response.headers.get('set-cookie')!
    assert.match(header, /HttpOnly; Secure; SameSite=Strict/)
    return header.split(';')[0]
  }
  const a = await login(first),
    b = await login(second)
  assert.equal((await call({ action: 'list' })).status, 401)
  assert.equal((await call({ action: 'list' }, a, 'https://different.example')).status, 403)
  assert.equal((await call({ action: 'list' }, b, origin, digest('tab:' + a.split('=')[1]))).status, 401)
  const id = randomUUID()
  const value = {
    id,
    revision: 0,
    client: 'Sample',
    day: '2099-12-17',
    minute: 600,
    duration: 60,
    contact: '',
    notes: 'private',
    items: [{ name: 'Marker', site: 'Lobe', price: 0, metal: 'Gold', mm: 4 }],
    side: 'Left',
    map: true,
  }
  const save = (change = {}, cookie = a) =>
    call({ action: 'save', value: { ...value, ...change } }, cookie)
  assert.equal((await save()).status, 200)
  assert.equal((await save({ id: randomUUID(), minute: 630 })).status, 409)
  assert.equal((await save({ id: randomUUID(), minute: 660 })).status, 200)
  assert.equal((await call({ action: 'get', id }, b)).status, 404)
  assert.equal((await save({}, b)).status, 200)
  assert.equal((await save({ revision: 1, minute: 540 })).status, 200)
  assert.equal((await save({ revision: 1, minute: 600 })).status, 409)
  const rows = await (await call({ action: 'list' }, a)).json()
  assert.equal(rows.length, 2)
  assert.equal(rows[0].notes, undefined)
  assert.equal((await (await call({ action: 'get', id }, a)).json()).notes, 'private')
  assert.equal((await call({ action: 'delete', id, revision: 1 }, a)).status, 409)
  assert.equal((await call({ action: 'delete', id, revision: 2 }, a)).status, 200)
  assert.equal((await call({ action: 'get', id }, a)).status, 404)
  assert.equal((await call({ action: 'get', id }, b)).status, 200)
  await call({ action: 'logout' }, a)
  assert.equal((await call({ action: 'list' }, a)).status, 401)
  delete keys[digest(second)]
  assert.equal((await call({ action: 'list' }, b)).status, 401)
})

test('calendar invites preserve studio time across daylight saving and omit personal details', async () => {
  const { eventFile, message } = await import('../src/calendar/export')
  const b = {
    id: randomUUID(),
    client: 'Only staff',
    notes: 'secret',
    contact: 'private',
    day: '2032-07-14',
    minute: 600,
    duration: 30,
    items: [{ name: 'Hoop', site: 'Lobe', metal: 'Gold', price: 65, mm: 8 }],
    revision: 1,
    side: 'Left' as const,
    map: false,
  }
  const ics = eventFile(b, 'Europe/Berlin')
  assert.match(ics, /DTSTART:20320714T080000Z/)
  assert.match(eventFile({ ...b, day: '2032-01-14' }, 'Europe/Berlin'), /DTSTART:20320114T090000Z/)
  assert.doesNotMatch(ics + message(b, 'Europe/Berlin'), /Only staff|private|secret/)
})

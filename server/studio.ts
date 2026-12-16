import { createHash, randomBytes } from 'node:crypto'
import { command } from '../shared/booking.js'
import { nowIn, future } from '../shared/time.js'

export type Query = (sql: string, params: string[]) => Promise<Record<string, unknown>[]>
export const digest = (text: string) => createHash('sha256').update(text).digest('hex')
const cookie = '__Host-trust'
function send(status: number, data: unknown, token?: string) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  if (token !== undefined)
    headers.set(
      'Set-Cookie',
      cookie +
        '=' +
        token +
        '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' +
        (token ? 28800 : 0),
    )
  return Response.json(data, { status, headers })
}
const unauthorized = () => send(401, { error: 'Sign in with a valid studio key.' }, '')
const stale = () => send(409, { error: 'Time taken or booking changed. Refresh and choose again.' })
const identity = "jsonb_build_object('id',id,'revision',revision)"
export async function handle(
  request: Request,
  query: Query,
  accounts: Record<string, string>,
  zone: string,
) {
  if (
    request.method !== 'POST' ||
    !request.headers.get('content-type')?.startsWith('application/json') ||
    request.headers.get('origin') !== new URL(request.url).origin
  )
    return send(403, { error: 'Request refused.' })
  if (Number(request.headers.get('content-length')) > 2300000)
    return send(413, { error: 'Photo is too large.' })
  const parsed = command.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return send(400, { error: 'Check the booking fields or studio key.' })
  const input = parsed.data
  const token = request.headers
    .get('cookie')
    ?.split(/;\s*/)
    .find((c) => c.startsWith(cookie + '='))
    ?.slice(cookie.length + 1)
  try {
    if (input.action === 'login') {
      const hash = digest(input.key)
      if (!accounts[hash]) return unauthorized()
      const secret = randomBytes(32).toString('hex')
      await query('DELETE FROM studio_sessions WHERE expires <= now()', [])
      await query("INSERT INTO studio_sessions VALUES ($1,$2,now()+interval '8 hours')", [
        digest(secret),
        hash,
      ])
      return send(200, { studio: accounts[hash], context: digest('tab:' + secret) }, secret)
    }
    if (!token) return unauthorized()
    // A login in another tab replaces the cookie. Never submit the previous
    // studio's draft under a different staff session.
    const context = digest('tab:' + token)
    if (input.action !== 'status' && request.headers.get('x-studio-context') !== context)
      return send(401, { error: 'Staff session changed. Sign in again.' })
    if (input.action === 'logout') {
      await query('DELETE FROM studio_sessions WHERE token_hash=$1', [digest(token)])
      return send(200, {}, '')
    }
    const [session] = await query(
      'SELECT key_hash FROM studio_sessions WHERE token_hash=$1 AND expires>now()',
      [digest(token)],
    )
    const studio = session && accounts[String(session.key_hash)]
    if (!studio || typeof studio !== 'string') return unauthorized()
    switch (input.action) {
      case 'status':
        return send(200, { studio, context })
      case 'list': {
        const rows = await query(
          "SELECT (details-'notes') || " +
            identity +
            ' AS value FROM studio_bookings WHERE studio=$1 AND id>$2 ORDER BY id LIMIT 250',
          [studio, input.after ?? '00000000-0000-0000-0000-000000000000'],
        )
        return send(
          200,
          rows.map((r) => r.value),
        )
      }
      case 'get': {
        const [row] = await query(
          'SELECT details || ' +
            identity +
            " || jsonb_strip_nulls(jsonb_build_object('image',preview)) AS value FROM studio_bookings WHERE studio=$1 AND id=$2",
          [studio, input.id],
        )
        return row ? send(200, row.value) : send(404, { error: 'Appointment no longer available.' })
      }
      case 'delete': {
        const rows = await query(
          'DELETE FROM studio_bookings WHERE studio=$1 AND id=$2 AND revision=$3 RETURNING id',
          [studio, input.id, String(input.revision)],
        )
        return rows.length ? send(200, {}) : stale()
      }
      case 'save': {
        const { id, revision, image, ...details } = input.value
        if (!future(input.value, nowIn(zone))) return send(400, { error: 'Choose a future opening.' })
        const params = [
          studio,
          id,
          details.day,
          String(details.minute),
          String(details.minute + details.duration),
          JSON.stringify(details),
          image ?? '',
        ]
        const rows =
          revision === 0
            ? await query(
                "INSERT INTO studio_bookings(studio,id,day,period,details,preview) VALUES($1,$2,$3,int4range($4,$5),$6::jsonb,nullif($7,'')) RETURNING revision",
                params,
              )
            : await query(
                "UPDATE studio_bookings SET day=$3,period=int4range($4,$5),details=$6::jsonb,preview=nullif($7,''),revision=revision+1 WHERE studio=$1 AND id=$2 AND revision=$8 RETURNING revision",
                [...params, String(revision)],
              )
        return rows.length ? send(200, { revision: rows[0].revision }) : stale()
      }
    }
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      ['23P01', '23505'].includes(String(error.code))
    )
      return stale()
    return send(503, { error: 'Calendar unavailable. Please try again.' })
  }
}

import postgres from 'postgres'
import { handle } from '../server/studio.js'
let pool: ReturnType<typeof postgres> | undefined
export default {
  async fetch(request: Request) {
    const { DATABASE_URL, STUDIO_KEYS, VITE_STUDIO_MODE, VITE_STUDIO_TIMEZONE } = process.env
    if (VITE_STUDIO_MODE !== 'shared' || !DATABASE_URL || !STUDIO_KEYS)
      return new Response(null, { status: 404 })
    try {
      const accounts = JSON.parse(STUDIO_KEYS)
      const sql = (pool ??= postgres(DATABASE_URL, {
        ssl: 'verify-full',
        max: 2,
        idle_timeout: 15,
        connect_timeout: 6,
        prepare: false,
      }))
      return await handle(
        request,
        async (text, params) => sql.unsafe(text, params),
        accounts,
        VITE_STUDIO_TIMEZONE || 'Europe/Berlin',
      )
    } catch {
      return Response.json({ error: 'Check studio configuration.' }, { status: 503 })
    }
  },
}

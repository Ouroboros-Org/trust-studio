import { useEffect, useState, type ReactNode } from 'react'
import { shared, remote } from './store'
export function Access({ children }: { children: (studio: string) => ReactNode }) {
  const [studio, allow] = useState(shared ? '' : 'Studio workspace'),
    [secret, enter] = useState(''),
    [error, report] = useState(''),
    [busy, wait] = useState(shared)
  useEffect(() => {
    if (!shared) return
    const lock = () => allow('')
    window.addEventListener('sessionexpired', lock)
    remote<{ studio: string }>({ action: 'status' })
      .then((result) => allow(result.studio))
      .catch(() => allow(''))
      .finally(() => wait(false))
    return () => window.removeEventListener('sessionexpired', lock)
  }, [])
  if (studio) return children(studio)
  return (
    <section className="auth">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          report('')
          try {
            const result = await remote<{ studio: string }>({ action: 'login', key: secret.trim() })
            enter('')
            allow(result.studio)
          } catch (error) {
            report(error instanceof Error ? error.message : 'Could not sign in.')
          } finally {
            wait(false)
          }
        }}
      >
        <img src="/trust.webp" alt="TRUST" />
        <h1>Studio sign in</h1>
        <label>
          Staff key
          <input
            type="password"
            autoComplete="current-password"
            required
            value={secret}
            onChange={(e) => enter(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Sign in
        </button>
      </form>
    </section>
  )
}

import { useEffect, useState, type ReactNode } from 'react'
import { shared, remote } from './store'
export function Access({ children }: { children: ReactNode }) {
  const [ready, allow] = useState(!shared),
    [secret, enter] = useState(''),
    [error, report] = useState(''),
    [busy, wait] = useState(shared)
  useEffect(() => {
    if (!shared) return
    const lock = () => allow(false)
    window.addEventListener('sessionexpired', lock)
    remote({ action: 'status' })
      .then(() => allow(true))
      .catch(() => allow(false))
      .finally(() => wait(false))
    return () => window.removeEventListener('sessionexpired', lock)
  }, [])
  if (ready) return children
  return (
    <section className="auth">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          wait(true)
          report('')
          try {
            await remote({ action: 'login', key: secret.trim() })
            enter('')
            allow(true)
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

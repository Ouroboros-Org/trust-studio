import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, UsersRound, ScanLine, Plus, LogOut } from 'lucide-react'
import { demo, type Photo } from './engine/render'
import { Studio } from './studio/Studio'
import { start, historyOf } from './studio/plan'
import { Calendar } from './calendar/Calendar'
import { Access } from './calendar/Access'
import { shared, remote } from './calendar/store'
import { Sheet, Icon } from './ui'
import './base.css'
import './studio/studio.css'
import './capture/capture.css'

const tabs = [
  ['Fitting', ScanLine],
  ['Calendar', CalendarDays],
  ['Clients', UsersRound],
] as const
function App({ photo }: { photo: Photo }) {
  const [state, save] = useState(() => historyOf(start(photo, true)))
  const [tab, go] = useState('Fitting')
  const [bookedDay, booked] = useState<string>()
  const [clear, ask] = useState(false)
  const [msg, setMsg] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  function notice(message: string) {
    clearTimeout(timer.current)
    setMsg(message)
    timer.current = window.setTimeout(() => setMsg(''), 3000)
  }
  const fresh = () => (state.current.untouched ? reset() : ask(true))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])
  function reset() {
    save(historyOf(start(photo)))
    ask(false)
    go('Fitting')
  }
  return (
    <>
      <header className="top">
        <div className="brand">
          <img src="/trust.webp" alt="TRUST Tools & Products" />
          <span>Studio</span>
        </div>
        <nav>
          {tabs.map(([name, Icon]) => (
            <button
              key={name}
              onClick={() => go(name)}
              aria-current={tab === name ? 'page' : undefined}
              aria-label={name}
            >
              <Icon />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="end">
          {shared ? (
            <Icon
              label="Sign out"
              onClick={async () => {
                try {
                  await remote({ action: 'logout' })
                  window.dispatchEvent(new Event('sessionexpired'))
                } catch {
                  notice('Could not sign out. Please try again.')
                }
              }}
            >
              <LogOut />
            </Icon>
          ) : (
            <small>Demo</small>
          )}
          <button aria-label="New fitting" className="new" onClick={fresh}>
            <Plus />
            <span>New fitting</span>
          </button>
        </div>
      </header>
      {tab === 'Fitting' && <Studio state={state} save={save} notice={notice} book={() => go('Book')} />}
      {tab !== 'Fitting' && (
        <Calendar
          key={tab}
          tab={tab}
          plan={state.current}
          back={() => go('Fitting')}
          fresh={fresh}
          notice={notice}
          initialDay={bookedDay}
          finish={(day) => {
            booked(day)
            save(historyOf(start(photo)))
            go('Calendar')
          }}
        />
      )}
      {clear && (
        <Sheet title="Start a new fitting?" close={() => ask(false)}>
          <p>This clears the current photo and placements. Saved appointments stay in your calendar.</p>
          <div className="row">
            <button className="soft" onClick={() => ask(false)}>
              Cancel
            </button>
            <button className="primary" onClick={reset}>
              New fitting
            </button>
          </div>
        </Sheet>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
demo
  .then((photo) =>
    root.render(
      <Access>
        <App photo={photo} />
      </Access>,
    ),
  )
  .catch(() =>
    root.render(
      <div className="empty">
        The sample could not load.<button onClick={() => location.reload()}>Reload studio</button>
      </div>,
    ),
  )

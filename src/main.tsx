import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  UsersRound,
  ScanLine,
  LogOut,
  UserRound,
  Sun,
  ImageUp,
  MapPin,
  Sparkles,
  ChevronRight,
  Plus,
} from 'lucide-react'
import { demo, type Photo } from './engine/render'
import { Studio } from './studio/Studio'
import { start, historyOf, toggleMap } from './studio/plan'
import { Calendar } from './calendar/Calendar'
import { Access } from './calendar/Access'
import { shared, remote, zone } from './calendar/store'
import { Sheet, Icon } from './ui'
import type { Input } from './capture/Capture'
import type { Entry } from '../shared/booking'
import './base.css'
import './studio/studio.css'
import './capture/capture.css'
import './workspace.css'

const tabs = [
  ['Today', Sun],
  ['Fitting', ScanLine],
  ['Calendar', CalendarDays],
  ['Clients', UsersRound],
] as const
type Page = (typeof tabs)[number][0] | 'Book'
export type Client = Pick<Entry, 'client' | 'contact'>
const route = () => tabs.find(([name]) => location.hash === '#' + name.toLowerCase())?.[0] ?? 'Today'

function App({ photo, studio }: { photo: Photo; studio: string }) {
  const [session, advance] = useState(0)
  const [state, save] = useState(() => historyOf(start(photo)))
  const [tab, display] = useState<Page>(route)
  const [bookedDay, booked] = useState<string>()
  const [client, setClient] = useState<Client>()
  const [picker, choose] = useState<{ client?: Client }>()
  const [account, showAccount] = useState(false)
  const [msg, setMsg] = useState('')
  const [launch, prepare] = useState<{ source?: Input; product?: number }>({})
  const pickerFile = useRef<HTMLInputElement>(null)
  const timer = useRef(0)
  const plan = state.current
  const started = !!(plan.items.length || plan.photo.original || plan.map || client)
  useEffect(() => {
    function navigate() {
      choose(undefined)
      showAccount(false)
      display(route())
    }
    window.addEventListener('popstate', navigate)
    return () => {
      window.removeEventListener('popstate', navigate)
      clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = (tab === 'Book' ? 'Book appointment' : tab) + ' · TRUST Studio'
  }, [tab])
  function go(page: Page, replace = false) {
    const hash = '#' + (page === 'Book' ? 'fitting' : page.toLowerCase())
    if (location.hash !== hash || tab !== page)
      history[replace ? 'replaceState' : 'pushState'](null, '', hash)
    display(page)
  }
  function notice(message: string) {
    clearTimeout(timer.current)
    setMsg(message)
    timer.current = window.setTimeout(() => setMsg(''), 3000)
  }
  function begin(method: 'map' | 'sample' | Input) {
    advance((n) => n + 1)
    const next = start(photo, method === 'sample')
    save(historyOf(method === 'map' ? toggleMap(next) : next))
    setClient(picker?.client)
    prepare(typeof method === 'string' ? {} : { source: method })
    choose(undefined)
    go('Fitting')
  }
  return (
    <>
      <header className="top">
        <div className="brand">
          <img src="/trust.webp" alt="TRUST Tools & Products" />
          <span>Studio</span>
        </div>
        <nav aria-label="Studio">
          {tabs.map(([name, Symbol]) => (
            <button
              key={name}
              aria-label={name}
              aria-current={(tab === 'Book' ? 'Fitting' : tab) === name ? 'page' : undefined}
              onClick={() => go(name)}
            >
              <Symbol />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="end">
          {tab === 'Fitting' && (
            <Icon className="new" label="New fitting" onClick={() => choose({})}>
              <Plus />
            </Icon>
          )}
          <Icon className="profile" label="Studio account" onClick={() => showAccount(true)}>
            <UserRound />
          </Icon>
        </div>
      </header>
      {tab === 'Fitting' ? (
        <Studio
          key={session}
          state={state}
          save={save}
          notice={notice}
          book={() => go('Book')}
          launch={launch}
          consumed={() => prepare({})}
          fresh={() => choose({})}
        />
      ) : (
        <Calendar
          key={tab}
          tab={tab}
          plan={plan}
          back={() => go('Fitting', tab === 'Book')}
          client={client}
          started={started}
          fresh={(person) => choose({ client: person })}
          today={() => {
            booked(undefined)
            go('Calendar')
          }}
          tryItem={(product) => {
            prepare({ product })
            go('Fitting')
          }}
          notice={notice}
          initialDay={bookedDay}
          finish={(day) => {
            booked(day)
            save(historyOf(start(photo)))
            setClient(undefined)
            go('Calendar', true)
          }}
        />
      )}
      {picker && (
        <Sheet
          title={picker.client ? 'Fitting for ' + picker.client.client : 'New fitting'}
          close={() => choose(undefined)}
        >
          {started && !plan.untouched && (
            <p>Starting another fitting clears the current photo and placements.</p>
          )}
          <div className="methods">
            <button onClick={() => begin({ type: 'live' })}>
              <ScanLine />
              Scan ear
              <ChevronRight />
            </button>
            <button onClick={() => pickerFile.current?.click()}>
              <ImageUp />
              Upload photo
              <ChevronRight />
            </button>
            <input
              hidden
              ref={pickerFile}
              type="file"
              accept="image/*"
              aria-label="Select ear photo"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) begin({ type: 'file', file })
              }}
            />
            <button onClick={() => begin('map')}>
              <MapPin />
              Use 2D map
              <ChevronRight />
            </button>
            <button onClick={() => begin('sample')}>
              <Sparkles />
              Try sample ear
              <ChevronRight />
            </button>
          </div>
        </Sheet>
      )}
      {account && (
        <Sheet title="Studio account" close={() => showAccount(false)}>
          <h3>{studio}</h3>
          <div className="line">
            <span className="grow">Calendar</span>
            <b>{shared ? 'Shared with staff' : 'This browser only'}</b>
          </div>
          <div className="line">
            <span className="grow">Time zone</span>
            <b>{zone}</b>
          </div>
          <p>
            {shared
              ? 'Sign out before handing over this device.'
              : 'This workspace has no access controls or sync. Use test client details only.'}
          </p>
          {shared && (
            <button
              className="soft"
              onClick={async () => {
                try {
                  await remote({ action: 'logout' })
                  window.dispatchEvent(new Event('sessionexpired'))
                } catch {
                  showAccount(false)
                  notice('Could not sign out. Please try again.')
                }
              }}
            >
              <LogOut />
              Sign out
            </button>
          )}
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
    root.render(<Access>{(studio) => <App key={studio} photo={photo} studio={studio} />}</Access>),
  )
  .catch(() =>
    root.render(
      <div className="empty">
        The sample could not load.<button onClick={() => location.reload()}>Reload studio</button>
      </div>,
    ),
  )

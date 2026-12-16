import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  MapPin,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react'
import { clock, displayDay, conflict, future, slots, shift, lengths } from '../../shared/time'
import type { Booking, Entry } from '../../shared/booking'
import { money, titleFor, products } from '../engine/ear'
import { picture, type Plan } from '../studio/plan'
import { Sheet, Icon } from '../ui'
import { erase, get, list, now, save, shared, zone } from './store'
import { download, eventFile, message, previewFile } from './export'
import type { Client } from '../main'
import { Today } from './Today'
import { Clients } from './Clients'
import './calendar.css'

type Props = {
  tab: string
  plan: Plan
  back: () => void
  initialDay?: string
  finish: (day: string) => void
  notice: (msg: string) => void
  fresh: (client?: Client) => void
  today: () => void
  tryItem: (id: number) => void
  started: boolean
  client?: Client
}
function seed(plan: Plan, person?: Client): Booking {
  const moment = now()
  return {
    id: crypto.randomUUID(),
    day: moment.minute >= 1050 ? shift(moment.day, 1) : moment.day,
    minute: -1,
    duration: 30,
    client: person?.client ?? '',
    contact: person?.contact ?? '',
    notes: '',
    map: plan.map,
    side: plan.side,
    revision: 0,
    items: plan.items.map((p) => ({
      site: p.site,
      name: titleFor(p.item),
      metal: p.metal,
      mm: p.mm,
      price: p.item === null ? 0 : products[p.item].price,
    })),
  }
}
function amount(b: Entry) {
  return money(b.items.reduce((s, p) => s + p.price, 0))
}
function Positions({ booking: b }: { booking: Booking }) {
  return (
    <>
      <h3>
        {b.side} ear · {amount(b)}
      </h3>
      {b.items.map((p) => (
        <div key={p.site} className="line">
          <div className="grow">
            <b>{p.site}</b>
            <small>
              {p.name}
              {p.name !== 'Placement only' ? ' · ' + p.metal + ' · ' + p.mm + ' mm' : ''}
            </small>
          </div>
          <b>{money(p.price)}</b>
        </div>
      ))}
    </>
  )
}
function Dates({
  day,
  choose,
  entries,
  min,
}: {
  day: string
  choose: (day: string) => void
  entries: Entry[]
  min?: string
}) {
  const start = shift(day, -((new Date(day + 'T12:00Z').getUTCDay() + 6) % 7))
  return (
    <div className="dates">
      <header>
        <h2>{displayDay(day, { month: 'long', year: 'numeric' })}</h2>
        <label className="jump">
          <CalendarDays />
          <input
            type="date"
            aria-label="Select date"
            value={day}
            min={min}
            max="9999-12-31"
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid) choose(e.target.value)
            }}
          />
        </label>
        <Icon
          label="Previous week"
          disabled={!!min && start <= min}
          onClick={() => choose(min && shift(day, -7) < min ? min : shift(day, -7))}
        >
          <ChevronLeft />
        </Icon>
        <Icon label="Next week" onClick={() => choose(shift(day, 7))}>
          <ChevronRight />
        </Icon>
      </header>
      <div className="week">
        {Array.from({ length: 7 }, (_, i) => {
          const d = shift(start, i)
          return (
            <button
              type="button"
              key={d}
              disabled={!!min && d < min}
              aria-label={displayDay(d)}
              onClick={() => choose(d)}
              aria-pressed={day === d}
            >
              <span>{displayDay(d, { weekday: 'short' })}</span>
              <b>{Number(d.slice(-2))}</b>
              {entries.some((b) => b.day === d) && <i />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
function Details({
  data: b,
  justSaved,
  close,
  edit,
  remove,
  notice,
}: {
  data: Booking
  justSaved: boolean
  close: () => void
  edit: () => void
  remove: () => Promise<void>
  notice: (msg: string) => void
}) {
  const [confirm, ask] = useState(false),
    [fallback, show] = useState(false),
    [busy, wait] = useState(false),
    [error, report] = useState('')
  const text = message(b, zone)
  async function share() {
    const files = b.image ? [previewFile(b.image)] : undefined
    const payload = { text, files }
    try {
      if (navigator.share && (!files || navigator.canShare?.(payload))) await navigator.share(payload)
      else show(true)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) show(true)
    }
  }
  return (
    <Sheet
      title={confirm ? 'Delete appointment?' : justSaved ? 'Appointment booked' : b.client}
      close={busy ? () => {} : close}
    >
      <div className="confirmation">
        {b.image && <img src={b.image} alt="Booked fitting" />}
        <div>
          <h3>{displayDay(b.day)}</h3>
          <span>
            {clock(b.minute)} – {clock(b.minute + b.duration)} · {zone}
          </span>
          <b>{b.client}</b>
          <small>{b.contact}</small>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {confirm ? (
        <>
          <p>Remove the booking and its saved preview from this calendar? This cannot be undone.</p>
          <div className="row">
            <button className="soft grow" disabled={busy} onClick={() => ask(false)}>
              Keep
            </button>
            <button
              className="danger grow"
              disabled={busy}
              onClick={async () => {
                wait(true)
                try {
                  await remove()
                } catch (e) {
                  report(String(e))
                  wait(false)
                }
              }}
            >
              Delete booking
            </button>
          </div>
        </>
      ) : (
        <>
          <Positions booking={b} />
          {b.notes && <small>Private notes · {b.notes}</small>}
          {!fallback ? (
            <button className="primary" onClick={share}>
              <Share2 />
              {b.image ? 'Share appointment & photo' : 'Share appointment'}
            </button>
          ) : (
            <>
              <textarea readOnly aria-label="Appointment message" value={text} />
              <div className="row">
                <button
                  className="soft grow"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(text)
                      notice('Copied')
                    } catch {
                      report('Select the message to copy it.')
                    }
                  }}
                >
                  <Copy />
                  Copy
                </button>
                {b.image && (
                  <button
                    className="soft grow"
                    onClick={() => download(previewFile(b.image!), 'fitting.jpg')}
                  >
                    <Download />
                    Photo
                  </button>
                )}
              </div>
            </>
          )}
          <button
            className="soft"
            onClick={() =>
              download(new Blob([eventFile(b, zone)], { type: 'text/calendar' }), 'appointment.ics')
            }
          >
            <CalendarPlus />
            Add to calendar
          </button>
          <div className="row">
            <button onClick={edit} className="grow">
              Edit or reschedule
            </button>
            <Icon label="Delete appointment" className="danger" onClick={() => ask(true)}>
              <Trash2 />
            </Icon>
          </div>
        </>
      )}
    </Sheet>
  )
}
export function Calendar({
  tab,
  plan,
  back,
  finish,
  notice,
  fresh,
  initialDay,
  client,
  started,
  today,
  tryItem,
}: Props) {
  const [active, view] = useState<string>()
  const [entries, put] = useState<Entry[]>([]),
    [loading, load] = useState(true),
    [error, report] = useState('')
  const [form, setForm] = useState<Booking | undefined>(() =>
    tab === 'Book' ? seed(plan, client) : undefined,
  )
  const [selected, select] = useState<Booking>(),
    [confirmed, confirm] = useState(false),
    [busy, wait] = useState(false)
  const [day, changeDay] = useState(initialDay ?? now().day)
  const [image, photo] = useState<string>(),
    [include, attach] = useState(plan.map || !!plan.photo.sample)
  const [issue, warn] = useState('')
  const latest = useRef(0)
  const current = now()
  async function refresh() {
    const ticket = ++latest.current
    try {
      const next = await list()
      if (ticket !== latest.current) return
      put(next.sort((a, b) => a.day.localeCompare(b.day) || a.minute - b.minute))
      report('')
    } catch (e) {
      report(String(e))
    } finally {
      load(false)
    }
  }
  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    const timer = window.setInterval(refresh, 60000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  useEffect(() => {
    let stale = false
    if (tab === 'Book')
      picture(plan)
        .then((data) => {
          if (!stale) photo(data)
        })
        .catch(() => warn('Preview unavailable. Uncheck the preview option to continue.'))
    return () => {
      stale = true
    }
  }, [tab, plan])
  function edit(b: Booking) {
    setForm(b)
    select(undefined)
    photo(b.image)
    attach(!!b.image)
    warn('')
    confirm(false)
  }
  function update(patch: Partial<Booking>) {
    if (form) setForm({ ...form, ...patch })
  }
  function valid(b: Booking) {
    return future(b, current) && !entries.some((other) => conflict(b, other))
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!form || !valid(form) || busy) return
    wait(true)
    warn('')
    try {
      const value = await save({
        ...form,
        client: form.client.trim(),
        contact: form.contact.trim(),
        image: include ? image : undefined,
      })
      changeDay(value.day)
      select(value)
      confirm(true)
      setForm(undefined)
      await refresh()
    } catch (err) {
      warn(String(err))
      refresh()
    } finally {
      wait(false)
    }
  }
  const rows = entries.filter((b) => b.day === day)
  async function open(id: string) {
    if (busy) return
    wait(true)
    try {
      const b = await get(id)
      select(b)
      confirm(false)
    } catch (e) {
      notice(String(e))
      refresh()
    } finally {
      wait(false)
    }
  }
  const banner = !shared && (
    <p className="demoNote">Saved in this browser only. Use test client details.</p>
  )
  const problem = error && (
    <div role="alert">
      {error} <button onClick={refresh}>Retry</button>
    </div>
  )
  if (form)
    return (
      <form className="calendar" onSubmit={submit}>
        <header className="pageTitle">
          <Icon label="Back" onClick={() => (tab === 'Book' ? back() : setForm(undefined))}>
            <ArrowLeft />
          </Icon>
          <h1>{form.revision ? 'Edit appointment' : 'Book appointment'}</h1>
        </header>
        {banner}
        {problem}
        <div className="bookingGrid">
          <div className="planner">
            <Dates
              entries={entries}
              min={current.day}
              day={form.day}
              choose={(day) => update({ day, minute: -1 })}
            />
            <div className="sectionLine">
              <h3>Duration</h3>
              <small>Minutes</small>
            </div>
            <div className="duration">
              {lengths.map((d) => (
                <button
                  type="button"
                  className="soft"
                  key={d}
                  aria-pressed={form.duration === d}
                  onClick={() => update({ duration: d, minute: -1 })}
                >
                  {d}
                </button>
              ))}
            </div>
            <div className="sectionLine">
              <h3>Start time</h3>
              <small>{zone}</small>
            </div>
            <div className="slots">
              {slots.map((minute) => (
                <button
                  type="button"
                  key={minute}
                  disabled={!valid({ ...form, minute })}
                  aria-pressed={form.minute === minute}
                  onClick={() => update({ minute })}
                >
                  {clock(minute)}
                </button>
              ))}
            </div>
            {!slots.some((minute) => valid({ ...form, minute })) && (
              <p>No openings. Choose another day.</p>
            )}
          </div>
          <fieldset className="client" disabled={busy}>
            <div className="bookingArt">
              {image ? <img src={image} alt="Fitting preview" /> : <MapPin />}
              <div>
                <h3>
                  {form.side} ear · {amount(form)}
                </h3>
                <small>{form.items.map((i) => i.site).join(', ')}</small>
              </div>
            </div>
            {(!form.revision || image) && (
              <label className="consent">
                <input type="checkbox" checked={include} onChange={(e) => attach(e.target.checked)} />
                {form.map ? 'Save placement map' : 'Save photo with client permission'}
              </label>
            )}
            <label>
              Client name
              <input
                autoComplete="off"
                required
                maxLength={100}
                value={form.client}
                onChange={(e) => update({ client: e.target.value })}
              />
            </label>
            <label>
              Phone or email
              <input
                autoComplete="off"
                maxLength={100}
                value={form.contact}
                onChange={(e) => update({ contact: e.target.value })}
              />
            </label>
            <label>
              Private notes
              <textarea
                rows={2}
                maxLength={800}
                value={form.notes}
                onChange={(e) => update({ notes: e.target.value })}
              />
            </label>
            {issue && <p role="alert">{issue}</p>}
            <small>
              {valid(form)
                ? displayDay(form.day) +
                  ' · ' +
                  clock(form.minute) +
                  ' – ' +
                  clock(form.minute + form.duration)
                : 'Select an available time.'}
            </small>
            <button
              type="submit"
              className="primary"
              disabled={!valid(form) || !form.client.trim() || !!error || loading || (include && !image)}
            >
              <Check />
              {busy ? 'Saving…' : form.revision ? 'Save changes' : 'Confirm booking'}
            </button>
          </fieldset>
        </div>
      </form>
    )
  return (
    <div className={tab === 'Today' ? 'home' : 'calendar diary'}>
      {problem}
      {tab === 'Today' ? (
        <Today
          entries={entries}
          loading={loading || !!error}
          open={open}
          started={started}
          fresh={() => fresh()}
          resume={back}
          calendar={today}
          tryItem={tryItem}
        />
      ) : tab === 'Clients' ? (
        <Clients
          active={active}
          view={view}
          entries={entries}
          loading={loading}
          open={open}
          fresh={fresh}
        />
      ) : (
        <>
          <header className="pageTitle">
            <h1>Calendar</h1>
            <button className="soft" onClick={() => fresh()}>
              <Plus />
              New fitting
            </button>
          </header>
          <Dates entries={entries} day={day} choose={changeDay} />
          <div className="sectionLine">
            <h3>{displayDay(day, { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
            <button onClick={() => changeDay(current.day)}>Jump to today</button>
          </div>
          {rows.map((b) => (
            <button key={b.id} className="entry" onClick={() => open(b.id)} disabled={busy}>
              <div>
                <b>{clock(b.minute)}</b>
                <small>{b.duration + ' min'}</small>
              </div>
              <div className="grow">
                <b>{b.client}</b>
                <small>
                  {b.side} ear · {b.items.map((p) => p.site).join(', ')}
                </small>
              </div>
              <span>{amount(b)}</span>
              <ArrowRight />
            </button>
          ))}
          {!rows.length && !error && (
            <div className="empty">
              {loading ? 'Loading appointments…' : 'No appointments on this day.'}
              <button onClick={back}>Open fitting</button>
            </div>
          )}
        </>
      )}
      {selected && (
        <Details
          data={selected}
          justSaved={confirmed}
          close={() => {
            select(undefined)
            if (tab === 'Book') finish(selected.day)
          }}
          edit={() => edit(selected)}
          notice={notice}
          remove={async () => {
            await erase(selected)
            put((all) => all.filter((b) => b.id !== selected.id))
            select(undefined)
            await refresh()
            notice('Booking deleted')
            if (tab === 'Book') finish(selected.day)
          }}
        />
      )}
    </div>
  )
}

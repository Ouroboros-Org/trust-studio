import { useEffect, useRef } from 'react'
import { ArrowRight, ArrowUpRight, CalendarDays, ScanLine, Sun, Clock3 } from 'lucide-react'
import type { Entry } from '../../shared/booking'
import { clock, displayDay, slots, conflict } from '../../shared/time'
import { shared, now } from './store'
import { catalogue } from '../studio/atelier'
import { money, srcFor, demoStack } from '../engine/ear'
import { art, demo, frame, layer } from '../engine/render'

type Props = {
  entries: Entry[]
  open: (id: string) => void
  loading: boolean
  started: boolean
  fresh: () => void
  resume: () => void
  calendar: () => void
  tryItem: (id: number) => void
}

// Use the stock image even while another consultation is in progress.
function Cover() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    Promise.all([demo, ...art]).then(([photo, ...pieces]) => {
      const ctx = ref.current?.getContext('2d')
      if (!ctx) return
      const stage = frame(photo)
      ctx.drawImage(stage.source, 0, 0)
      for (const piece of demoStack()) {
        const stamp = layer(piece, stage, pieces)
        ctx.drawImage(stamp, piece.x - stamp.width / 2, piece.y - stamp.height / 2)
      }
    })
  }, [])
  return <canvas aria-hidden="true" ref={ref} width="1200" height="1200" />
}

export function Today({ entries, open, loading, started, fresh, resume, calendar, tryItem }: Props) {
  const { day, minute } = now()
  const schedule = entries.filter((b) => b.day === day)
  const next = schedule.find((b) => b.minute + b.duration > minute)
  const upcoming = entries.find((b) => b.day > day)
  const opening = slots.find(
    (t) => t > minute && !schedule.some((b) => conflict({ day, id: '', duration: 30, minute: t }, b)),
  )
  return (
    <div className="today">
      <header className="dayTitle">
        <h1>Today</h1>
        <span>{displayDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </header>
      <div className="overview">
        <section className="fittingCover">
          <Cover />
          <div className="coverText">
            <span>
              <ScanLine /> Fitting room
            </span>
            <h2>
              {started ? (
                <>
                  Fitting in
                  <br />
                  progress
                </>
              ) : (
                <>
                  Plan an
                  <br />
                  ear stack
                </>
              )}
            </h2>
            <button className="primary" onClick={started ? resume : fresh}>
              {started ? 'Continue fitting' : 'New fitting'} <ArrowUpRight />
            </button>
            {started && (
              <button className="startOver" onClick={fresh}>
                New fitting
              </button>
            )}
          </div>
        </section>
        <section className="agenda">
          <header>
            <h2>Schedule</h2>
            <button className="text" onClick={calendar}>
              View calendar
              <ArrowRight />
            </button>
          </header>
          {loading ? (
            <p>Loading appointments…</p>
          ) : (
            <>
              <div className="availability">
                <span>
                  <CalendarDays />
                  {schedule.length} {schedule.length === 1 ? 'appointment' : 'appointments'}
                </span>
                <span>
                  <Clock3 />
                  {opening ? 'Next opening ' + clock(opening) : 'No openings left'}
                </span>
              </div>
              {schedule.length === 0 && !upcoming && (
                <div className="freeDay">
                  <Sun />
                  <h3>Your day is open</h3>
                  <p>Start a fitting to book the first appointment.</p>
                </div>
              )}
              <div className="agendaRows">
                {schedule.map((b) => (
                  <button
                    key={b.id}
                    className={'visit ' + (b === next ? 'next' : '')}
                    onClick={() => open(b.id)}
                  >
                    <span>
                      {clock(b.minute)}
                      <small>{b.duration} min</small>
                    </span>
                    <i />
                    <span>
                      {b.client}
                      <small>{b.items.map((p) => p.site).join(', ')}</small>
                    </span>
                    <ArrowUpRight />
                  </button>
                ))}
                {!next && upcoming && (
                  <button className="visit next" onClick={() => open(upcoming.id)}>
                    <span>
                      Next visit<small>{displayDay(upcoming.day)}</small>
                    </span>
                    <i />
                    <span>
                      {upcoming.client}
                      <small>
                        {clock(upcoming.minute)} · {upcoming.side} ear
                      </small>
                    </span>
                    <ArrowUpRight />
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
      <section className="collection">
        <header>
          <h2>Jewellery</h2>
          <button className="text" onClick={resume}>
            Open fitting
            <ArrowRight />
          </button>
        </header>
        <div>
          {catalogue.map((p) => (
            <button key={p.id} aria-label={'Try ' + p.name} onClick={() => tryItem(p.id)}>
              <span className="merch">
                <img src={srcFor(p.id)} alt="" />
              </span>
              <b>{p.name}</b>
              <small>
                {money(p.price)} · {p.mm} mm
              </small>
            </button>
          ))}
        </div>
      </section>
      <p className="storage">
        {!shared && 'Bookings stay in this browser. Use test details only. '}Sample jewellery and prices.
      </p>
    </div>
  )
}

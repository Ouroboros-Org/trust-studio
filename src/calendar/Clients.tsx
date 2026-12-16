import { useState } from 'react'
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react'
import type { Entry } from '../../shared/booking'
import type { Client } from '../main'
import { clock, displayDay } from '../../shared/time'
import { Icon } from '../ui'
import { now } from './store'

type Props = {
  active?: string
  view: (key?: string) => void
  entries: Entry[]
  loading: boolean
  open: (id: string) => void
  fresh: (client?: Client) => void
}
export function Clients({ entries, loading, open, fresh, active, view }: Props) {
  const [query, search] = useState('')

  // A name alone is not a reliable identity. Keep uncontactable visitors separate.
  const groups = new Map<string, Entry[]>()
  for (const b of entries) {
    const key = b.contact
      ? JSON.stringify([b.client.trim().toLowerCase(), b.contact.trim().toLowerCase()])
      : b.id
    const visits = groups.get(key) ?? []
    visits.unshift(b)
    groups.set(key, visits)
  }
  const history = active ? groups.get(active) : undefined
  const rows = [...groups]
    .filter(([, [b]]) => (b.client + ' ' + b.contact).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a[1][0].client.localeCompare(b[1][0].client))
  const current = now()
  if (history) {
    const { client, contact } = history[0]
    return (
      <>
        <header className="pageTitle clientHeading">
          <Icon label="Back to clients" onClick={() => view(undefined)}>
            <ArrowLeft />
          </Icon>
          <div className="grow">
            <h1>{client}</h1>
            {contact && <p>{contact}</p>}
          </div>
          <button className="soft" onClick={() => fresh({ client, contact })}>
            <Plus />
            New fitting
          </button>
        </header>
        <h3 className="visitsHeading">Appointments</h3>
        {history.map((b) => (
          <button key={b.id} className="entry" onClick={() => open(b.id)}>
            <div>
              <b>{displayDay(b.day)}</b>
              <small>
                {clock(b.minute)} · {b.duration} min
              </small>
            </div>
            <div className="grow">
              <b>{b.side} ear</b>
              <small>{b.items.map((p) => p.site).join(', ')}</small>
            </div>
            <ChevronRight />
          </button>
        ))}
      </>
    )
  }
  return (
    <>
      <header className="pageTitle">
        <h1>Clients</h1>
        <button className="soft" onClick={() => fresh()}>
          <Plus />
          New fitting
        </button>
      </header>
      <input
        type="search"
        aria-label="Search clients"
        placeholder="Search by name, phone or email"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="sectionLine">
        <h3>
          {rows.length} {rows.length === 1 ? 'client' : 'clients'}
        </h3>
      </div>
      {rows.map(([key, visits]) => {
        const person = visits[0]
        const next = [...visits]
          .reverse()
          .find(
            (b) =>
              b.day > current.day || (b.day === current.day && b.minute + b.duration > current.minute),
          )
        return (
          <button className="entry person" key={key} onClick={() => view(key)}>
            <span className="initials">
              {person.client
                .split(/\s+/)
                .slice(0, 2)
                .map((s) => s[0])
                .join('')
                .toUpperCase()}
            </span>
            <div className="grow">
              <b>{person.client}</b>
              <small>{person.contact || 'No contact saved'}</small>
            </div>
            <div>
              <small>{next ? 'Next visit' : 'Last visit'}</small>
              {displayDay((next ?? person).day)}
            </div>
            <ChevronRight />
          </button>
        )
      })}
      {!rows.length && (
        <div className="empty">
          {loading
            ? 'Loading clients…'
            : query
              ? 'No matching clients.'
              : 'Clients appear here after their first booking.'}
        </div>
      )}
    </>
  )
}

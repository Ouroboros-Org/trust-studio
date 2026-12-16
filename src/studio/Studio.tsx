import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Crop,
  Eye,
  EyeOff,
  Heart,
  ImageUp,
  MapPin,
  Redo2,
  Search,
  Undo2,
  X,
  ScanLine,
  Trash2,
  Image as PhotoIcon,
  Check,
} from 'lucide-react'
import {
  money,
  replaceItem,
  sites,
  srcFor,
  titleFor,
  total,
  type Piece,
  type Site,
  type Side,
} from '../engine/ear'
import type { Photo } from '../engine/render'
import { Icon, Sheet } from '../ui'
import { Capture, type Input } from '../capture/Capture'
import { Adjust } from './Adjust'
import { Canvas } from './Canvas'
import { catalogue, kinds } from './atelier'
import {
  add,
  record,
  scene,
  switchSide,
  toggleMap,
  travel,
  withPhoto,
  type History,
  type Plan,
} from './plan'

type Props = {
  state: History
  save: (h: History) => void
  launch: { source?: Input; product?: number }
  consumed: () => void
  fresh: () => void
  book: () => void
  notice: (msg: string) => void
}
type Action =
  | { mode: 'browse' }
  | { mode: 'pick'; item: number }
  | { mode: 'adjust'; id: number }
  | { mode: 'replace'; id: number }
  | { mode: 'choose'; site: Site }
const browse: Action = { mode: 'browse' }
function readSaved() {
  try {
    return catalogue.filter((i) => localStorage.getItem('saved-' + i.id) === '1').map((i) => i.id)
  } catch {
    return []
  }
}
export function Studio({ state, save, book, notice, launch, consumed, fresh }: Props) {
  const { current: plan } = state
  const stage = useMemo(() => scene(plan), [plan.photo, plan.map, plan.side])
  const [action, act] = useState<Action>(browse)
  const [pending, setPending] = useState<Piece>()
  const [compare, setCompare] = useState(false)
  const [open, show] = useState<'side' | 'sites' | 'stack'>()
  const [input, load] = useState<Input>()
  useEffect(() => {
    if (launch.source || launch.product !== undefined) {
      reset()
      if (launch.product !== undefined) act({ mode: 'pick', item: launch.product })
      if (launch.source) load(launch.source)
      consumed()
    }
  }, [launch])
  const [kind, filter] = useState('All')
  const [saved, favourite] = useState(readSaved)
  const [search, find] = useState<string>()
  const upload = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  useEffect(() => {
    grid.current?.scrollTo(0, 0)
  }, [kind, search])
  const items = plan.items.map((p) => (pending?.id === p.id ? pending : p))
  const current = action.mode === 'adjust' ? items.find((p) => p.id === action.id) : undefined
  const targets =
    !compare && (action.mode === 'pick' || (action.mode === 'browse' && (!items.length || plan.map)))
  const visible = catalogue.filter(
    (p) =>
      (kind === 'All' || p.kind === kind || (kind === 'Saved' && saved.includes(p.id))) &&
      p.name.toLowerCase().includes(search?.toLowerCase().trim() ?? ''),
  )
  function mark(id: number) {
    const has = saved.includes(id)
    favourite(has ? saved.filter((i) => i !== id) : [...saved, id])
    try {
      localStorage.setItem('saved-' + id, has ? '0' : '1')
    } catch {
      notice('Saved for this session only.')
    }
  }
  function reset() {
    act(browse)
    show(undefined)
    setCompare(false)
    setPending(undefined)
    find(undefined)
  }
  function commit(next: Plan) {
    save(record(state, next))
  }
  function change(next: Piece) {
    if (plan.items.some((p) => p.id !== next.id && p.site === next.site)) {
      notice('This position is occupied. Move the other piece first.')
      return
    }
    commit({ ...plan, items: plan.items.map((p) => (p.id === next.id ? next : p)), untouched: false })
  }
  function remove(id: number) {
    commit({ ...plan, items: plan.items.filter((p) => p.id !== id), untouched: false })
    reset()
  }
  function place(site: Site) {
    setCompare(false)
    const existing = items.find((p) => p.site === site)
    show(undefined)
    if (action.mode === 'pick' || plan.map) {
      if (existing && action.mode !== 'pick') return act({ mode: 'adjust', id: existing.id })
      commit(add(plan, site, action.mode === 'pick' ? action.item : null))
      return reset()
    }
    act({ mode: 'choose', site })
  }
  function select(id: number) {
    setCompare(false)
    if (action.mode === 'replace') {
      const original = items.find((p) => p.id === action.id)!
      change(replaceItem(original, id, stage.points, stage.mirror))
      act({ mode: 'adjust', id: original.id })
    } else if (action.mode === 'choose') {
      commit(add(plan, action.site, id))
      reset()
    } else act(action.mode === 'pick' && action.item === id ? browse : { mode: 'pick', item: id })
  }
  function fitted(photo: Photo, side: Side, msg: string) {
    commit(withPhoto(plan, photo, side))
    load(undefined)
    reset()
    notice(msg)
  }
  function history(back: boolean) {
    save(travel(state, back))
    reset()
  }
  const message =
    action.mode === 'pick'
      ? 'Place ' + titleFor(action.item)
      : action.mode === 'choose'
        ? 'Choose for ' + action.site
        : action.mode === 'replace'
          ? 'Change jewellery'
          : undefined
  const map = () => {
    commit(toggleMap(plan))
    reset()
  }
  return (
    <div className="work">
      <div className="stage">
        <Canvas
          stage={stage}
          items={items}
          active={current}
          targets={targets}
          product={action.mode === 'pick' ? action.item : null}
          compare={compare}
          pick={(p) => act({ mode: 'adjust', id: p.id })}
          place={place}
          commit={change}
          preview={setPending}
        />
        <div className="stageTop">
          <button className="glass earSide" onClick={() => show('side')}>
            {plan.side} ear <ChevronDown />
          </button>
          {plan.photo.sample && !plan.map && <span className="sample">Sample</span>}
          <div className="glass">
            {!!state.past.length && (
              <Icon label="Undo" onClick={() => history(true)}>
                <Undo2 />
              </Icon>
            )}
            {!!state.future.length && (
              <Icon label="Redo" onClick={() => history(false)}>
                <Redo2 />
              </Icon>
            )}
            {!!items.length && (
              <Icon
                label={compare ? 'Show placements' : 'Hide placements'}
                onClick={() => setCompare(!compare)}
              >
                {compare ? <EyeOff /> : <Eye />}
              </Icon>
            )}
          </div>
        </div>
        <div className="stageBottom">
          {message ? (
            <div className="glass placing">
              {action.mode === 'pick' ? (
                <button onClick={() => show('sites')}>
                  {message}
                  <ChevronUp />
                </button>
              ) : (
                <b>{message}</b>
              )}
              <Icon label="Cancel selection" onClick={reset}>
                <X />
              </Icon>
            </div>
          ) : current ? null : (
            <div className="glass sources">
              <button className="shutter" onClick={() => load({ type: 'live' })}>
                <ScanLine />
                Scan ear
              </button>
              {!plan.map && plan.photo.original ? (
                <button onClick={() => load({ type: 'edit', photo: plan.photo, items })}>
                  <Crop />
                  Adjust photo
                </button>
              ) : (
                <button onClick={() => upload.current?.click()}>
                  <ImageUp />
                  Upload
                </button>
              )}
              <button onClick={map}>
                {plan.map ? (
                  <>
                    <PhotoIcon />
                    Photo
                  </>
                ) : (
                  <>
                    <MapPin />
                    2D map
                  </>
                )}
              </button>
            </div>
          )}
        </div>
        <input
          type="file"
          accept="image/*"
          aria-label="Upload ear image"
          ref={upload}
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) load({ type: 'file', file })
            e.target.value = ''
          }}
        />
      </div>
      <aside className="rail">
        {current ? (
          <Adjust
            value={current}
            stage={stage}
            change={change}
            done={reset}
            remove={() => remove(current.id)}
            swap={() => {
              act({ mode: 'replace', id: current.id })
              filter('All')
              find(undefined)
            }}
          />
        ) : (
          <>
            <div className="catalogHead">
              <header>
                {search === undefined ? (
                  <>
                    <h1>Jewellery</h1>
                    <Icon label="Search jewellery" onClick={() => find('')}>
                      <Search />
                    </Icon>
                  </>
                ) : (
                  <>
                    <input
                      aria-label="Search jewellery"
                      autoFocus
                      placeholder="Search jewellery"
                      value={search}
                      onChange={(e) => find(e.target.value)}
                    />
                    <Icon label="Close search" onClick={() => find(undefined)}>
                      <X />
                    </Icon>
                  </>
                )}
                <Icon
                  label="Saved jewellery"
                  aria-pressed={kind === 'Saved'}
                  onClick={() => filter(kind === 'Saved' ? 'All' : 'Saved')}
                >
                  <Heart fill={kind === 'Saved' ? 'currentColor' : 'none'} />
                </Icon>
              </header>
              <div className="kinds">
                {kinds.map((k) => (
                  <button key={k} aria-pressed={kind === k} onClick={() => filter(k)}>
                    {k}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid" ref={grid}>
              {visible.map((p) => (
                <article
                  key={p.id}
                  className={action.mode === 'pick' && action.item === p.id ? 'chosen' : ''}
                >
                  <button
                    className="product"
                    aria-label={'Place ' + p.name}
                    onClick={() => select(p.id)}
                  >
                    <span className="merch">
                      <img src={srcFor(p.id)} alt="" />
                      {items.some((i) => i.item === p.id) && (
                        <i>
                          <Check />
                        </i>
                      )}
                    </span>
                    <b>{p.name}</b>
                    <small>{money(p.price)}</small>
                  </button>
                  <Icon
                    className="fav"
                    label={'Save ' + p.name}
                    aria-pressed={saved.includes(p.id)}
                    onClick={() => mark(p.id)}
                  >
                    <Heart fill={saved.includes(p.id) ? 'currentColor' : 'none'} />
                  </Icon>
                </article>
              ))}
              {!visible.length && (
                <div className="empty">
                  {kind === 'Saved' ? 'Tap the heart on a piece to save it.' : 'No matching jewellery.'}
                  <button
                    onClick={() => {
                      find(undefined)
                      filter('All')
                    }}
                  >
                    Show all
                  </button>
                </div>
              )}
            </div>
            <footer className="basket">
              <button className="summary" disabled={!items.length} onClick={() => show('stack')}>
                <strong>{money(total(items))}</strong>
                <small>
                  {items.length} {items.length === 1 ? 'placement' : 'placements'}
                  {!!items.length && <ChevronUp />}
                </small>
              </button>
              <button className="primary" disabled={!items.length} onClick={book}>
                Book appointment <ArrowRight />
              </button>
            </footer>
          </>
        )}
      </aside>
      {open === 'side' && (
        <Sheet title="Ear & photo" close={() => show(undefined)}>
          <div className="row">
            {(['Left', 'Right'] as Side[]).map((side) => (
              <button
                key={side}
                className="soft grow"
                aria-pressed={side === plan.side}
                onClick={() => {
                  if (side !== plan.side) commit(switchSide(plan))
                  reset()
                }}
              >
                {side} ear
              </button>
            ))}
          </div>
          <button
            className="listBtn"
            onClick={() => {
              show(undefined)
              load({ type: 'live' })
            }}
          >
            <Camera />
            Scan another ear
          </button>
          <button
            className="listBtn"
            onClick={() => {
              show(undefined)
              upload.current?.click()
            }}
          >
            <ImageUp />
            Upload a photo
          </button>
          <button
            className="listBtn"
            onClick={() => {
              show(undefined)
              fresh()
            }}
          >
            <ScanLine />
            New fitting
          </button>
          <button className="listBtn" onClick={map}>
            <MapPin />
            {plan.map ? 'Return to photo' : 'Use 2D map'}
          </button>
          <small>
            Changing sides mirrors the preview. Use an image of the correct ear for a client fitting.
          </small>
        </Sheet>
      )}
      {open === 'sites' && (
        <Sheet title="Choose placement" close={() => show(undefined)}>
          <div className="siteList">
            {sites.map((s) => (
              <button className="soft" key={s} onClick={() => place(s)}>
                {s}
              </button>
            ))}
          </div>
          <small>Choosing an occupied position replaces its piece.</small>
        </Sheet>
      )}
      {open === 'stack' && (
        <Sheet title="Your selection" close={() => show(undefined)}>
          {items.map((p) => (
            <div key={p.id} className="line">
              <button
                className="listBtn"
                onClick={() => {
                  reset()
                  act({ mode: 'adjust', id: p.id })
                }}
              >
                {p.item !== null && <img src={srcFor(p.item)} alt="" />}
                {p.site} · {titleFor(p.item)}
              </button>
              <Icon label={'Remove ' + p.site} onClick={() => remove(p.id)}>
                <Trash2 />
              </Icon>
            </div>
          ))}
          <button
            className="soft"
            onClick={() => {
              commit({ ...plan, items: [], untouched: false })
              reset()
            }}
          >
            Clear selection
          </button>
        </Sheet>
      )}
      {input && (
        <Capture input={input} initialSide={plan.side} close={() => load(undefined)} done={fitted} />
      )}
    </div>
  )
}

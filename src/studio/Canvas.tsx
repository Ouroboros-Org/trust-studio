import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { distance, sitePoint, sites, titleFor, type Piece, type Point, type Site } from '../engine/ear'
import { art, displayed, layer, type Frame } from '../engine/render'
import { move } from './plan'

type Props = {
  stage: Frame
  items: Piece[]
  active?: Piece
  targets: boolean
  compare: boolean
  pick: (item: Piece) => void
  place: (site: Site) => void
  commit: (item: Piece) => void
  preview: (item?: Piece) => void
}
type Drag = { point: Point; original?: Piece; angle?: number; last?: Piece }
const pct = (x: number) => x / 12 + '%'
export function Canvas({ stage, items, active, targets, compare, pick, place, commit, preview }: Props) {
  const surround = useRef<HTMLCanvasElement>(null)
  const bg = useRef<HTMLCanvasElement>(null),
    fg = useRef<HTMLCanvasElement>(null),
    world = useRef<HTMLDivElement>(null)
  const [images, setImages] = useState<HTMLImageElement[]>([])
  const drag = useRef<Drag | null>(null),
    touch = useRef(new Map<number, Point>())
  const [moving, setMoving] = useState(false)
  const cache = useRef(new Map<number, { value: Piece; layer: HTMLCanvasElement }>())
  useEffect(() => {
    Promise.all(art).then(setImages)
  }, [])
  useLayoutEffect(() => {
    cache.current.clear()
    surround.current!.getContext('2d')!.drawImage(stage.source, 0, 0, 100, 100)
    bg.current!.getContext('2d')!.drawImage(stage.source, 0, 0)
  }, [stage])
  useLayoutEffect(() => {
    const c = fg.current!.getContext('2d')!
    c.clearRect(0, 0, 1200, 1200)
    if (!images.length || compare) return
    for (const id of cache.current.keys()) if (!items.some((p) => p.id === id)) cache.current.delete(id)
    for (const p of items) {
      let stamp = cache.current.get(p.id)
      if (!stamp || (stamp.value !== p && (!moving || stamp.value.rotation !== p.rotation))) {
        stamp = { value: p, layer: layer(p, stage, images) }
        cache.current.set(p.id, stamp)
      }
      const l = stamp.layer
      c.drawImage(l, p.x - l.width / 2, p.y - l.height / 2)
    }
  }, [items, stage, images, compare, moving])
  function angle() {
    const [a, b] = touch.current.values()
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (targets || compare || touch.current.size >= 2) return
    const p = { x: e.clientX, y: e.clientY },
      id = (e.target as Element).closest('button')?.dataset.id
    const original = items.find((i) => i.id === Number(id))
    if (!original && !active) return
    e.currentTarget.setPointerCapture(e.pointerId)
    touch.current.set(e.pointerId, p)
    if (touch.current.size === 1) drag.current = { point: p, original }
    else {
      const item = drag.current?.original ?? active
      if (item && item.item !== null)
        drag.current = { point: p, original: item, angle: angle() - item.rotation }
    }
  }
  function update(e: PointerEvent) {
    const d = drag.current
    if (!d?.original || !touch.current.has(e.pointerId)) return
    const q = { x: e.clientX, y: e.clientY }
    touch.current.set(e.pointerId, q)
    if (d.angle !== undefined && touch.current.size === 2)
      d.last = { ...d.original, rotation: Math.round(((angle() - d.angle + 900) % 360) - 180) }
    else if (touch.current.size === 1 && distance(d.point, q) > 3) {
      const k = 1200 / world.current!.getBoundingClientRect().width
      d.last = move(
        d.original,
        { x: d.original.x + (q.x - d.point.x) * k, y: d.original.y + (q.y - d.point.y) * k },
        stage,
      )
    } else return
    setMoving(true)
    preview(d.last)
  }
  function end(e: PointerEvent) {
    if (!touch.current.delete(e.pointerId)) return
    const d = drag.current
    if (!d) return
    drag.current = null
    touch.current.clear()
    setMoving(false)
    preview()
    if (e.type === 'pointerup') {
      if (d.last) commit(d.last)
      else if (d.original) pick(d.original)
    }
  }
  return (
    <>
      <canvas className="surround" ref={surround} width="100" height="100" />
      <div
        className="world"
        ref={world}
        onPointerDown={down}
        onPointerMove={update}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <canvas width="1200" height="1200" ref={bg} />
        <canvas width="1200" height="1200" ref={fg} />
        {!compare &&
          targets &&
          sites.map((site) => {
            const p = sitePoint(site, stage.points, stage.mirror)
            return (
              <button
                className="dot"
                key={site}
                style={{ left: pct(p.x), top: pct(p.y) }}
                title={site}
                aria-label={'Place at ' + site}
                onClick={() => place(site)}
              >
                <i />
              </button>
            )
          })}
        {!compare &&
          !targets &&
          items.map((item) => {
            const p = displayed(item, stage.scale, stage.mirror),
              selected = active?.id === item.id
            return (
              <button
                key={item.id}
                className={'jewel' + (selected ? ' selected' : '')}
                data-id={item.id}
                style={{ left: pct(p.x), top: pct(p.y) }}
                aria-label={'Adjust ' + titleFor(item.item) + ' at ' + item.site}
                onClick={(e) => {
                  if (e.detail === 0) pick(item)
                }}
              >
                {!moving && (selected || (!active && items.length <= 3)) && (
                  <span className={p.x < 600 ? 'left' : ''}>{item.site}</span>
                )}
              </button>
            )
          })}
      </div>
    </>
  )
}

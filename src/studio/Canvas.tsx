import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  clamp,
  distance,
  anchorFor,
  replaceItem,
  sites,
  titleFor,
  type Piece,
  type Point,
  type Site,
} from '../engine/ear'
import { art, displayed, layer, type Frame } from '../engine/render'
import { Move, RotateCw } from 'lucide-react'
import { bearing, turn, midpoint, twist } from './gesture'
import { move } from './plan'

type Props = {
  stage: Frame
  items: Piece[]
  active?: Piece
  targets: boolean
  product: number | null
  compare: boolean
  pick: (item: Piece) => void
  place: (site: Site) => void
  commit: (item: Piece) => void
  preview: (item?: Piece) => void
}
type Drag = { point: Point; original?: Piece; pivot?: Point; start?: [Point, Point]; last?: Piece }
const pct = (x: number) => x / 12 + '%'
export function Canvas({
  stage,
  items,
  active,
  targets,
  product,
  compare,
  pick,
  place,
  commit,
  preview,
}: Props) {
  const surround = useRef<HTMLCanvasElement>(null)
  const bg = useRef<HTMLCanvasElement>(null),
    fg = useRef<HTMLCanvasElement>(null),
    world = useRef<HTMLDivElement>(null)
  const [images, setImages] = useState<HTMLImageElement[]>([])
  const drag = useRef<Drag | null>(null),
    touch = useRef(new Map<number, Point>())
  const home = { x: 0, y: 0, scale: 1 }
  const [view, setView] = useState(home)
  useLayoutEffect(() => setView({ x: 0, y: 0, scale: 1 }), [stage])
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
      if (!stamp || stamp.value !== p) {
        stamp = { value: p, layer: layer(p, stage, images) }
        cache.current.set(p.id, stamp)
      }
      const l = stamp.layer
      c.drawImage(l, p.x - l.width / 2, p.y - l.height / 2)
    }
  }, [items, stage, images, compare])
  function pair(): [Point, Point] {
    const [a, b] = touch.current.values()
    return [a, b]
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    const button = (e.target as Element).closest('button')
    if (e.button !== 0 || button?.matches('.dot:not(.occupied)') || touch.current.size >= 2) return
    const point = { x: e.clientX, y: e.clientY }
    const item = items.find((i) => i.id === Number(button?.dataset.id))
    e.currentTarget.setPointerCapture(e.pointerId)
    touch.current.set(e.pointerId, point)
    if (touch.current.size === 1) {
      let pivot: Point | undefined
      if (item && button?.matches('.turn')) {
        const box = e.currentTarget.getBoundingClientRect()
        pivot = { x: box.left + (item.x * box.width) / 1200, y: box.top + (item.y * box.height) / 1200 }
      }
      drag.current = { point, original: item, pivot }
    } else {
      const previous = drag.current
      const original =
        previous?.last ?? previous?.original ?? (!compare && !targets ? active : undefined)
      drag.current = { point, original, start: pair(), last: previous?.last }
    }
  }
  const paint = useRef(0)
  useEffect(() => () => cancelAnimationFrame(paint.current), [])
  function update(e: PointerEvent) {
    const d = drag.current,
      before = touch.current.get(e.pointerId)
    if (!d || !before) return
    const q = { x: e.clientX, y: e.clientY }
    touch.current.set(e.pointerId, q)
    const worldBox = world.current!.getBoundingClientRect()
    if (!d.original) {
      const other = [...touch.current].find(([id]) => id !== e.pointerId)?.[1]
      const cx = worldBox.left + worldBox.width / 2 - view.x,
        cy = worldBox.top + worldBox.height / 2 - view.y
      const ratio = other ? distance(q, other) / Math.max(1, distance(before, other)) : 1
      const width = world.current!.offsetWidth
      setView((v) => {
        const scale = clamp(v.scale * ratio, 1, 3)
        const limit = ((scale - 1) * width) / 2
        const x = other ? other.x - cx : 0,
          y = other ? other.y - cy : 0
        return {
          scale,
          x: clamp(x + ((v.x - x) * scale) / v.scale + (other ? 0 : q.x - before.x), -limit, limit),
          y: clamp(y + ((v.y - y) * scale) / v.scale + (other ? 0 : q.y - before.y), -limit, limit),
        }
      })
      return
    }
    const p = d.original
    if (d.start && touch.current.size === 2) {
      const current = pair()
      const transformed = p.item === null ? p : twist(p, d.start, current)
      d.last = translate(transformed, midpoint(...d.start), midpoint(...current))
    } else if (distance(q, d.point) > 3 || d.last) {
      if (d.pivot) {
        if (distance(q, d.pivot) < 9) return
        d.last = { ...p, rotation: turn(p.rotation + bearing(d.pivot, q) - bearing(d.pivot, d.point)) }
      } else d.last = translate(p, d.point, q)
    } else return
    function translate(value: Piece, from: Point, to: Point) {
      const k = 1200 / worldBox.width
      return move(value, { x: value.x + (to.x - from.x) * k, y: value.y + (to.y - from.y) * k }, stage)
    }
    if (!paint.current)
      paint.current = requestAnimationFrame(() => {
        paint.current = 0
        preview(drag.current?.last)
      })
  }
  function end(e: PointerEvent) {
    if (!touch.current.delete(e.pointerId)) return
    const d = drag.current
    if (!d) return
    if (e.type === 'pointerup' && touch.current.size) {
      const [point] = touch.current.values()
      drag.current = { point, original: d.last ?? d.original, last: d.last }
      return
    }
    touch.current.clear()
    drag.current = null
    cancelAnimationFrame(paint.current)
    paint.current = 0
    preview()
    if (e.type !== 'pointerup') return
    if (d.last) commit(d.last)
    else if (d.original) {
      if (d.pivot) commit({ ...d.original, rotation: turn(d.original.rotation + 15) })
      else if (targets) place(d.original.site)
      else pick(d.original)
    }
  }
  return (
    <>
      <canvas className="surround" ref={surround} width="100" height="100" />
      <div
        className="world"
        style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')' }}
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
            const existing = items.find((item) => item.site === site)
            const p = existing
              ? product === null
                ? existing
                : replaceItem(existing, product, stage.points, stage.mirror)
              : anchorFor(product, site, stage.points, stage.mirror)
            return (
              <button
                className={'dot' + (existing && product === null ? ' occupied' : '')}
                key={site}
                style={{
                  left: pct(p.x),
                  top: pct(p.y),
                  scale: String(1 / view.scale),
                  transformOrigin: '0 0',
                }}
                title={site}
                data-id={existing?.id}
                aria-label={'Place at ' + site}
                onClick={(e) => {
                  if (!existing || product !== null || e.detail === 0) place(site)
                }}
              >
                <i />
                {existing && product === null && items.length <= 3 && (
                  <span className={p.x < 600 ? 'left' : ''}>
                    <Move />
                    {site}
                  </span>
                )}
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
                style={{
                  left: pct(p.x),
                  top: pct(p.y),
                  scale: String(1 / view.scale),
                  transformOrigin: '0 0',
                }}
                aria-label={'Adjust ' + titleFor(item.item) + ' at ' + item.site}
                onClick={(e) => {
                  if (e.detail === 0) pick(item)
                }}
              >
                {(selected || (!active && (items.length <= 3 || item === items.at(-1)))) && (
                  <span className={p.x < 600 ? 'left' : ''}>
                    <Move />
                    {item.site}
                  </span>
                )}
              </button>
            )
          })}
        {!compare && active && active.item !== null && (
          <button
            type="button"
            className="turn"
            data-id={active.id}
            aria-label="Rotate jewellery"
            title="Drag to rotate or tap for 15°"
            style={{
              left: pct(active.x),
              top: pct(active.y),
              scale: String(1 / view.scale),
              transformOrigin: '0 0',
              transform:
                'translate(-50%, -50%) rotate(' +
                active.rotation +
                'deg) translate(' +
                (active.x < 600 ? 44 : -44) +
                'px,' +
                (active.y < 395 || active.y > 810 ? 36 : -36) +
                'px) rotate(' +
                -active.rotation +
                'deg)',
            }}
            onClick={(e) => {
              if (e.detail === 0) commit({ ...active, rotation: turn(active.rotation + 15) })
            }}
          >
            <RotateCw />
          </button>
        )}
      </div>
      {view.scale > 1 && (
        <button className="glass resetView" aria-label="Reset zoom" onClick={() => setView(home)}>
          {Math.round(view.scale * 100)}%
        </button>
      )}
    </>
  )
}

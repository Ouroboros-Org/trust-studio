import {
  anchors,
  anchorFor,
  replaceItem,
  demoStack,
  folds,
  outline,
  piece,
  type Piece,
  type Side,
  type Site,
  type Point,
  sites,
  distance,
  clamp,
} from '../engine/ear'
import {
  art,
  drawMap,
  flipPiece,
  frame,
  layer,
  transfer,
  type Photo,
  type Frame,
} from '../engine/render'
import { reframePiece } from '../engine/framing'
import { canvas } from '../engine/fit'

export type Plan = { photo: Photo; map: boolean; side: Side; items: Piece[]; untouched: boolean }
export const start = (photo: Photo, sample = false): Plan => ({
  photo,
  side: 'Left',
  items: sample ? demoStack() : [],
  map: false,
  untouched: sample,
})
export const landmarks = (plan: Plan) => (plan.map ? anchors : (plan.photo.shape?.points ?? anchors))
export function scene({ photo, side, map }: Plan) {
  const mirror = side === 'Right'
  if (!map) return frame(photo, mirror !== photo.mirror)
  const ctx = canvas(1200)
  drawMap(ctx, mirror, outline, folds)
  return frame({ source: ctx.canvas, mirror })
}
export function toggleMap(plan: Plan): Plan {
  const next = { ...plan, map: !plan.map, untouched: false }
  return {
    ...next,
    items: plan.untouched
      ? []
      : plan.items.map((p) => transfer(p, landmarks(plan), landmarks(next), plan.side === 'Right')),
  }
}
export const switchSide = (plan: Plan): Plan => ({
  ...plan,
  side: plan.side === 'Left' ? 'Right' : 'Left',
  items: plan.items.map(flipPiece),
})
export function withPhoto(plan: Plan, photo: Photo, side: Side) {
  const original = plan.photo.original,
    next = photo.original
  const result: Plan = { ...plan, map: false, side, photo, untouched: false, items: [] }
  if (original && next && original.image === next.image) {
    result.items = plan.items.map((p) =>
      reframePiece(p, original.pose, next.pose, photo.mirror !== (side === 'Right')),
    )
  } else if (!plan.untouched) {
    result.items = plan.items.map((p) => ({
      ...p,
      ...anchorFor(p.item, p.site, landmarks(result), side === 'Right'),
    }))
  }
  return result
}
export function add(plan: Plan, site: Site, item: number | null): Plan {
  const same = plan.items.find((p) => p.site === site)
  const value = piece(item, site, landmarks(plan), plan.side === 'Right')
  return {
    ...plan,
    untouched: false,
    items: same
      ? plan.items.map((p) =>
          p === same ? replaceItem(p, item, landmarks(plan), plan.side === 'Right') : p,
        )
      : [...plan.items, value],
  }
}
export function move(p: Piece, q: Point, stage: Frame): Piece {
  const anchor = (site: Site) => anchorFor(p.item, site, stage.points, stage.mirror)
  let site = p.site
  const current = distance(q, anchor(site))
  if (current > 65) {
    let best = Math.min(65, current - 24)
    for (const candidate of sites) {
      const d = distance(q, anchor(candidate))
      if (d < best) {
        site = candidate
        best = d
      }
    }
  }
  const at = anchor(site)
  const w = Math.min(1, 140 / Math.max(1, distance(q, at)))
  return {
    ...p,
    site,
    x: clamp(at.x + (q.x - at.x) * w, 60, 1140),
    y: clamp(at.y + (q.y - at.y) * w, 60, 1140),
  }
}
export async function picture(plan: Plan) {
  const c = canvas(1200),
    stage = scene(plan),
    images = await Promise.all(art)
  c.drawImage(stage.source, 0, 0)
  for (const p of plan.items) {
    const stamp = layer(p, stage, images)
    c.drawImage(stamp, p.x - stamp.width / 2, p.y - stamp.height / 2)
  }
  return c.canvas.toDataURL('image/jpeg', 0.9)
}

export type History = { current: Plan; past: Plan[]; future: Plan[] }
export function historyOf(plan: Plan): History {
  return { current: plan, past: [], future: [] }
}
export function record(history: History, next: Plan): History {
  const previous = history.current
  if (previous.photo !== next.photo && previous.photo.original?.image !== next.photo.original?.image)
    return historyOf(next)
  const past = [...history.past.slice(-24), previous]
  const photos = new Set([next.photo])
  for (let i = past.length - 1; i >= 0; i--) {
    photos.add(past[i].photo)
    if (photos.size > 3) {
      past.splice(0, i + 1)
      break
    }
  }
  return { past, current: next, future: [] }
}
export function travel(h: History, back: boolean): History {
  const source = back ? h.past : h.future
  if (!source.length) return h
  return back
    ? { current: source.at(-1)!, past: source.slice(0, -1), future: [...h.future, h.current] }
    : { current: source.at(-1)!, future: source.slice(0, -1), past: [...h.past, h.current] }
}

import { clamp, distance, type Piece, type Point } from '../engine/ear'

export const sizeLimit = 8
export const bearing = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
export const turn = (angle: number) => ((Math.round(angle) + 900) % 360) - 180
export const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export function twist(p: Piece, start: [Point, Point], current: [Point, Point]) {
  const d0 = distance(...start),
    d1 = distance(...current)
  if (Math.min(d0, d1) < 14) return p
  // Small variations in finger spread during rotation should leave the sizing alone.
  const spread = Math.log(d1 / d0)
  const amount = Math.sign(spread) * Math.max(0, Math.abs(spread) - 0.04)
  const offset = clamp(Math.round((p.previewScale - 1) * 100 + amount * 14), -sizeLimit, sizeLimit)
  return {
    ...p,
    rotation: turn(p.rotation + bearing(...current) - bearing(...start)),
    previewScale: 1 + offset / 100,
  }
}

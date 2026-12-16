import { clamp, positions, sitePoint, type Piece, type Site } from './ear'

type Surface = {
  scale: number
  mirror: boolean
  points: { x: number; y: number }[]
  z: (x: number, y: number) => number
}
const radians = Math.PI / 180

// Width of the projected circle, which way its front faces, and approximate
// distance from the guide to the fold in mm when there is no usable depth.
const profiles: Record<Site, [number, number, number]> = {
  Lobe: [0.31, 1, 7],
  'Second lobe': [0.31, 1, 6],
  'Upper lobe': [0.34, 1, 5],
  Helix: [0.24, -1, 5.4],
  'Mid helix': [0.26, -1, 4.2],
  'Forward helix': [0.26, 1, 4.5],
  Flat: [0.28, -1, 12],
  Conch: [0.26, -1, 14.4],
  Tragus: [0.31, 1, 5.2],
  Daith: [0.88, -1, 3],
  Rook: [0.285, 1, 4],
  'Anti-tragus': [0.31, 1, 1.8],
}

export function projection(p: Piece, scale: number, mirror: boolean) {
  const [aspect, face] = profiles[p.site]
  const angle = ((mirror ? 180 - positions[p.site][2] : positions[p.site][2]) + p.rotation) * radians
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  const radius = (p.mm * p.previewScale * scale) / 2
  const start = p.site === 'Daith' ? 0.14 : 0.34
  const width = radius * aspect * face * (mirror ? -1 : 1)
  const x = radius * Math.cos(start),
    y = -width * Math.sin(start)
  const curve = (u: number) => ({ x: x - radius * Math.cos(u), y: y + width * Math.sin(u) })
  return {
    angle,
    cos,
    sin,
    radius,
    start,
    curve,
    centre: { x: p.x + x * cos - y * sin, y: p.y + x * sin + y * cos },
  }
}

export function ringPath(p: Piece, stage: Surface) {
  const { scale, mirror, z } = stage
  const shape = projection(p, scale, mirror)
  const { cos, sin, radius: r, curve, start } = shape
  const guide = sitePoint(p.site, stage.points, mirror)
  const offset = (p.x - guide.x) * cos + (p.y - guide.y) * sin
  const expected = clamp(profiles[p.site][2] * scale - offset, 0.42 * r, 1.94 * r)
  // Look for a single depth drop along the returning wire. A noisy fold
  // must never expose an isolated fragment behind the cartilage.
  let edge = expected,
    best = 0
  const depth = (u: number) => {
    const q = curve(u)
    return z(p.x + cos * q.x - sin * q.y, p.y + sin * q.x + cos * q.y)
  }
  for (let i = 0; i < 48; i++) {
    const u = Math.PI + i * 0.05,
      { x } = curve(u)
    const drop = depth(u + 0.11) - depth(u - 0.11)
    const weight = drop - 9 - Math.abs(x - expected) * 0.27
    if (weight > best) {
      best = weight
      edge = x
    }
  }
  const stop = Math.PI + Math.acos(clamp(edge / r - Math.cos(start), -1, 1))
  const path = Array.from({ length: 97 }, (_, i) => curve(start + ((stop - start) * i) / 96))
  return { ...shape, edge, stop, path }
}

import { clamp, distance, type Point, type Piece, type Shape } from './ear'
import { canvas } from './fit'

export type Pose = Point & { scale: number; angle: number }
export const initial: Pose = { x: 0, y: 0, scale: 1, angle: 0 }
export type Original = { image: HTMLCanvasElement; pose: Pose; views: Shape[] }

export function snapshot(source: HTMLVideoElement | HTMLImageElement) {
  const w = 'videoWidth' in source ? source.videoWidth : source.naturalWidth
  const h = 'videoHeight' in source ? source.videoHeight : source.naturalHeight
  const k = Math.min(1, 2560 / Math.max(w, h))
  const c = canvas(Math.round(k * w), Math.round(k * h))
  c.imageSmoothingQuality = 'high'
  c.drawImage(source, 0, 0, c.canvas.width, c.canvas.height)
  return c.canvas
}
export function draw(
  c: CanvasRenderingContext2D,
  img: HTMLCanvasElement | HTMLVideoElement,
  pose = initial,
) {
  const w = 'videoWidth' in img ? img.videoWidth : img.width
  const h = 'videoHeight' in img ? img.videoHeight : img.height
  const size = c.canvas.width,
    s = (size * pose.scale) / Math.min(w, h)
  c.fillStyle = '#141417'
  c.fillRect(0, 0, size, size)
  c.save()
  c.translate(size * (0.5 + pose.x / 1200), size * (0.5 + pose.y / 1200))
  c.rotate((pose.angle * Math.PI) / 180)
  c.scale(s, s)
  c.drawImage(img, -w / 2, -h / 2)
  c.restore()
}

const centre = { x: 0, y: 0 }
const degrees = (n: number) => (((n % 360) + 540) % 360) - 180

// Apply a similarity about the old gesture centre, then translate that centre
// to the new one. Rotation and zoom keep the image point between the fingers.
export function transform(p: Pose, scale: number, radians = 0, from = centre, to = from): Pose {
  scale = clamp(scale, 0.6, 4)
  const k = scale / p.scale,
    limit = 1200 * scale
  const a = k * Math.cos(radians),
    b = k * Math.sin(radians)
  const x = p.x - from.x,
    y = p.y - from.y
  return {
    angle: degrees(p.angle + (radians * 180) / Math.PI),
    scale,
    x: clamp(to.x + a * x - b * y, -limit, limit),
    y: clamp(to.y + b * x + a * y, -limit, limit),
  }
}

export function gesture(p: Pose, from: Point, to: Point, other?: Point): Pose {
  if (!other) return transform(p, p.scale, 0, from, to)
  const u = { x: from.x - other.x, y: from.y - other.y }
  const v = { x: to.x - other.x, y: to.y - other.y }
  const before = distance(other, from),
    after = distance(other, to)
  const mid = (q: Point) => ({ x: (q.x + other.x) / 2, y: (q.y + other.y) / 2 })
  // Ignore unstable angles if the fingers meet or cross.
  if (Math.min(before, after) < 12) return transform(p, p.scale, 0, mid(from), mid(to))
  const radians = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y)
  return transform(p, (p.scale * after) / before, radians, mid(from), mid(to))
}

export function reframePiece(piece: Piece, from: Pose, to: Pose, flipped: boolean): Piece {
  const sign = flipped ? -1 : 1,
    angle = ((to.angle - from.angle) * Math.PI) / 180
  const k = to.scale / from.scale,
    a = k * Math.cos(angle),
    b = k * Math.sin(angle)
  const x = sign * (piece.x - 600) - from.x,
    y = piece.y - 600 - from.y
  return {
    ...piece,
    x: 600 + sign * (to.x + a * x - b * y),
    y: 600 + to.y + b * x + a * y,
    rotation: Math.round(degrees(piece.rotation + sign * (to.angle - from.angle))),
  }
}

export function assess(c: CanvasRenderingContext2D, prev?: Uint8ClampedArray) {
  const w = c.canvas.width,
    px = c.getImageData(0, 0, w, w).data
  let sum = 0,
    squares = 0,
    detail = 0,
    motion = 0,
    n = 0
  for (let y = Math.floor(w * 0.2); y < w * 0.8; y++)
    for (let x = Math.floor(w * 0.32); x < w * 0.68; x++) {
      const i = 4 * (y * w + x) + 1
      sum += px[i]
      squares += px[i] ** 2
      detail += Math.abs(px[i] * 2 - px[i - 4] - px[i + 4])
      if (prev) motion += Math.abs(px[i] - prev[i])
      n++
    }
  const mean = sum / n,
    sd = Math.sqrt(Math.max(0, squares / n - mean ** 2))
  const issue =
    mean < 20
      ? 'Add more light'
      : mean > 235
        ? 'Reduce glare'
        : sd < 6 || detail / n < Math.max(1.6, sd * 0.068)
          ? 'Check focus'
          : motion / n > Math.max(16, sd * 0.64)
            ? 'Hold still'
            : ''
  return { px, issue }
}

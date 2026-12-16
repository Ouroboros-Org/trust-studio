import {
  anchors,
  clamp,
  distance,
  mirrored,
  positions,
  products,
  sitePoint,
  srcFor,
  type Piece,
  type Point,
  type Shape,
} from './ear'
import { canvas, image, sampleShape } from './fit'
import type { Original } from './framing'
import { surfaceAt } from './surface'
import sampleUrl from './assets/ear.webp'
import surfaceUrl from './assets/surface.png'

export type Photo = {
  source: HTMLCanvasElement | HTMLImageElement
  shape?: Shape
  sample?: boolean
  original?: Original
  mirror: boolean
}
export const art = products.map((_, i) => image(srcFor(i)))
export const demo = Promise.all([image(sampleUrl), image(surfaceUrl)]).then(
  ([source, surface]): Photo => ({ source, shape: sampleShape(surface), mirror: false, sample: true }),
)
const rad = Math.PI / 180
export function frame(photo: Photo, reverse = false) {
  const c = canvas(1200)
  if (reverse) {
    c.translate(1200, 0)
    c.scale(-1, 1)
  }
  c.drawImage(photo.source, 0, 0, 1200, 1200)
  const px = c.getImageData(0, 0, 1200, 1200).data
  const { shape } = photo
  const mirror = reverse !== photo.mirror
  const at = (x: number, y: number) =>
    4 * (clamp(Math.round(y), 0, 1199) * 1200 + clamp(Math.round(x), 0, 1199))
  function z(x: number, y: number) {
    if (!shape) return 0
    return 290 * surfaceAt(shape, mirror ? 1200 - x : x, y)
  }
  const points = shape?.points ?? anchors
  const scale = clamp(distance(points[12], points[15]) / 802, 0.8, 1.22) * 13
  // Estimate the dominant light from the tendency of bright skin to face it.
  let dx = 0,
    dy = 0,
    n = 0,
    sum = 0,
    sq = 0
  for (let y = 230; y <= 920; y += 10)
    for (let x = 390; x < 810; x += 10) {
      const l = px[at(x, y) + 1]
      if (l < 30 || l > 245) continue
      sum += l
      sq += l * l
      n++
    }
  const avg = sum / (n || 1) || 125
  const contrast = clamp(Math.sqrt(Math.max(0, sq / (n || 1) - avg * avg)) / avg, 0.08, 0.65)
  for (let y = 230; y <= 920; y += 12)
    for (let x = 390; x < 810; x += 12) {
      const l = px[at(x, y) + 1]
      if (l < 30 || l > 245) continue
      const v = clamp(l / avg - 1, -0.55, 0.55)
      dx += clamp(z(x - 8, y) - z(x + 8, y), -14, 14) * v
      dy += clamp(z(x, y - 8) - z(x, y + 8), -14, 14) * v
    }
  const mag = Math.hypot(dx, dy)
  const light = mag > 65 ? { x: dx / mag, y: dy / mag } : { x: -0.6, y: -0.8 }
  return {
    source: c.canvas,
    mirror,
    scale,
    points,
    light,
    z,
    contrast,
    lum: (p: Point) => px[at(p.x, p.y) + 1] / 255,
  }
}
export type Frame = ReturnType<typeof frame>
export const isRing = (p: Piece) => p.item !== null && products[p.item].kind === 'Hoops'
function localAngle(p: Piece, mirror: boolean) {
  return ((mirror ? 180 - positions[p.site][2] : positions[p.site][2]) + p.rotation) * rad
}
export function displayed(p: Piece, scale: number, mirror: boolean) {
  if (!isRing(p)) return p
  const a = localAngle(p, mirror),
    d = p.mm * scale * 0.43
  return { x: p.x + d * Math.cos(a), y: p.y + d * Math.sin(a) }
}

function shadow(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, shine = false) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  const color = shine ? '255,248,223' : '39,10,5'
  g.addColorStop(0, 'rgba(' + color + ',' + a + ')')
  g.addColorStop(0.48, 'rgba(' + color + ',' + a * 0.48 + ')')
  g.addColorStop(1, 'rgba(' + color + ',0)')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}

// A projected circular wire, with its back arc hidden by the ear surface.
// Layers of progressively thinner strokes give the wire bright and dark reflections.
function hoop(c: CanvasRenderingContext2D, p: Piece, stage: Frame, gem: HTMLImageElement) {
  const { light, mirror, z, scale, contrast } = stage
  const a = localAngle(p, mirror),
    cos = Math.cos(a),
    sin = Math.sin(a)
  const r = p.mm * scale * 0.5,
    t = scale * (p.item === 4 ? 0.73 : 0.58)
  const side = mirror ? 1 : -1,
    tilt = 0.4
  const curve = (u: number) => ({
    x: r * (0.905 - Math.cos(u)),
    y: side * r * tilt * (Math.sin(u) - 0.425),
  })
  const entry = z(p.x, p.y),
    edge = sitePoint(p.site, stage.points, mirror)
  const rim = clamp(scale * 4.15 - (p.x - edge.x) * cos - (p.y - edge.y) * sin, scale * 2, scale * 8)
  const segments: Point[][] = []
  let pen = false
  for (let i = 0; i <= 158; i++) {
    const u = 0.44 + (i * (Math.PI * 2 - 0.45)) / 158,
      q = curve(u)
    const front = (Math.sin(u) - 0.425) * r * 0.9
    const dz = z(p.x + cos * q.x - sin * q.y, p.y + sin * q.x + cos * q.y) - entry
    const visible =
      (front >= -1 && (u < 0.9 || front >= Math.min(dz - 4, r * 0.26))) ||
      (q.x > rim * 0.61 && front > dz - 8) ||
      q.x > rim * 0.83
    if (visible) {
      if (!pen) segments.push([])
      segments[segments.length - 1].push(q)
    }
    pen = visible
  }
  c.save()
  c.rotate(a)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const lx = cos * light.x + sin * light.y,
    ly = -sin * light.x + cos * light.y
  function wire(w: number, color: string | CanvasGradient, x = 0, y = 0) {
    c.beginPath()
    for (const segment of segments) {
      c.moveTo(segment[0].x + x, segment[0].y + y)
      for (const pt of segment) c.lineTo(pt.x + x, pt.y + y)
    }
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  c.save()
  c.globalCompositeOperation = 'multiply'
  c.beginPath()
  c.rect(-r, -2 * r, r + rim, 4 * r)
  c.clip()
  for (let i = 0; i < 8; i++) {
    const delta = (scale * (1 - contrast) * i) / 7
    wire(2 * t + delta, 'rgba(39,7,0,0.055)', -lx * (delta + 2), -ly * (delta + 2))
  }
  // The dimple is a local luminance change so the underlying skin shows through.
  shadow(c, 0, 0, t * 2, 0.68)
  c.restore()
  shadow(c, -lx * t, -ly * t, t * 1.25, 0.25, true)
  const metals = {
    Gold: ['#6d4119', '#dc9a45', '#ffdf89', '#fffcda'],
    Silver: ['#413b38', '#a59b93', '#e4dfdc', '#ffffff'],
    Rose: ['#703827', '#e19470', '#ffc3a0', '#fff0e2'],
  }
  const [low, mid, high, shine] = metals[p.metal]
  const env = c.createLinearGradient(0, 0, 1.93 * r, 0)
  for (const [x, v] of [low, mid, high, shine, high, mid, low, mid, shine, high, mid, low].entries())
    env.addColorStop(x / 11, v)

  wire(2 * t, low)
  wire(t * 1.76, mid, lx * 0.1 * t, ly * 0.1 * t)
  wire(t * 1.4, env, lx * 0.23 * t, ly * 0.23 * t)
  wire(t * 0.39, shine, lx * 0.42 * t, ly * 0.42 * t)
  wire(t * 0.17, '#fff', lx * 0.6 * t, ly * 0.6 * t)
  wire(t * 0.23, '#51240999', -lx * 0.45 * t, -ly * 0.45 * t)
  if (p.item === 4) {
    for (let i = 0; i < 9; i++) {
      const pt = curve(0.85 + i * 0.205),
        s = t * 1.39
      c.drawImage(gem, pt.x - s / 2, pt.y - s / 2, s, s)
    }
  }
  c.restore()
}
const metals = new Map<string, HTMLCanvasElement>()
function finish(img: HTMLImageElement, p: Piece) {
  const key = p.item + p.metal
  if (metals.has(key)) return metals.get(key)!
  const c = canvas(img.width, img.height)
  c.drawImage(img, 0, 0)
  const pix = c.getImageData(0, 0, img.width, img.height),
    data = pix.data
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2]
    if (r - b > 15 && p.metal === 'Silver') {
      const l = 0.45 * r + 0.4 * g + 0.15 * b
      data[i] = l
      data[i + 1] = l
      data[i + 2] = l * 1.025
    } else if (r - b > 15 && p.metal === 'Rose') {
      data[i + 1] = g * 0.84
      data[i + 2] = b * 0.7 + 0.29 * g
    }
  }
  c.putImageData(pix, 0, 0)
  metals.set(key, c.canvas)
  return c.canvas
}
function stud(c: CanvasRenderingContext2D, p: Piece, stage: Frame, img: HTMLImageElement) {
  const { scale, light, contrast, z } = stage
  const material = finish(img, p)
  const d = scale * p.mm,
    s = d / Math.max(img.width, img.height)
  const w = img.width * s,
    h = img.height * s
  const dx = clamp((z(p.x - 15, p.y) - z(p.x + 15, p.y)) / 30, -0.55, 0.55)
  const dy = clamp((z(p.x, p.y - 15) - z(p.x, p.y + 15)) / 30, -0.55, 0.55)
  const tilt = Math.atan2(dy, dx)
  const brightness = stage.lum(p)
  c.save()
  c.globalCompositeOperation = 'multiply'
  const softness = 1 - clamp(contrast, 0.12, 0.58)
  shadow(c, 0, 0, d * 0.66, 0.67)
  shadow(
    c,
    -light.x * scale * 0.74,
    -light.y * scale * 0.74,
    d * (0.46 + 0.24 * softness),
    0.31 + contrast * 0.48,
  )
  c.restore()
  c.translate(dx * scale * 0.6, dy * scale * 0.6)
  c.rotate(tilt)
  c.scale(1 / Math.sqrt(1 + dx * dx + dy * dy), 1)
  c.rotate(-tilt + p.rotation * rad)
  c.shadowBlur = scale * 0.2
  c.shadowOffsetX = -light.x * 3
  c.shadowOffsetY = -light.y * 3
  c.shadowColor = 'rgba(50,15,2,.8)'
  c.drawImage(material, -w / 2, -h / 2, w, h)
  c.shadowColor = 'transparent'
  c.globalCompositeOperation = 'source-atop'
  const lx = (light.x * Math.cos(p.rotation * rad) + light.y * Math.sin(p.rotation * rad)) * w * 0.5
  const ly = (light.y * Math.cos(p.rotation * rad) - light.x * Math.sin(p.rotation * rad)) * h * 0.5
  const gloss = c.createLinearGradient(-lx, -ly, lx, ly)
  gloss.addColorStop(0, 'rgba(65,23,9,' + clamp(0.52 - brightness * 0.37, 0.12, 0.5) + ')')
  gloss.addColorStop(0.65, 'rgba(134,68,31,0.035)')
  gloss.addColorStop(1, 'rgba(255,244,215,.15)')
  c.fillStyle = gloss
  c.fillRect(-w / 2, -h / 2, w, h)
  if (p.item !== 5 && p.item !== 8) {
    shadow(c, lx * 0.52, ly * 0.55, d * 0.16, 0.58, true)
  }
}
// Render just the changed piece to a small transparent layer. Dragging reuses it.
export function layer(p: Piece, stage: Frame, imgs: HTMLImageElement[]) {
  const pad = Math.ceil((isRing(p) ? 1.35 : 0.95) * p.mm * stage.scale + 22)
  const c = canvas(pad * 2)
  c.translate(pad, pad)
  if (p.item === null) {
    c.beginPath()
    c.arc(0, 0, 17, 0, Math.PI * 2)
    c.fillStyle = '#ff7a00'
    c.fill()
    c.strokeStyle = 'white'
    c.lineWidth = 4
    c.stroke()
  } else if (isRing(p)) hoop(c, p, stage, imgs[0])
  else stud(c, p, stage, imgs[p.item])
  return c.canvas
}
export function drawMap(
  ctx: CanvasRenderingContext2D,
  mirror: boolean,
  outline: string,
  folds: string[],
) {
  ctx.fillStyle = '#232220'
  ctx.fillRect(0, 0, 1200, 1200)
  ctx.save()
  if (mirror) {
    ctx.translate(1200, 0)
    ctx.scale(-1, 1)
  }
  ctx.strokeStyle = '#fed0a3'
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  const path = new Path2D(outline)
  ctx.fillStyle = '#44352e'
  ctx.fill(path)
  ctx.stroke(path)
  ctx.strokeStyle = '#c98e67'
  for (const fold of folds) ctx.stroke(new Path2D(fold))
  ctx.restore()
}
export function transfer(p: Piece, old: Point[], next: Point[], mirror: boolean) {
  const prev = sitePoint(p.site, old, mirror),
    now = sitePoint(p.site, next, mirror)
  return { ...p, x: now.x + p.x - prev.x, y: now.y + p.y - prev.y }
}
export function flipPiece(p: Piece) {
  return { ...p, ...mirrored(p, true), rotation: -p.rotation }
}

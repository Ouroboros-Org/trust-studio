import {
  anchors,
  clamp,
  distance,
  mirrored,
  anchorFor,
  products,
  srcFor,
  type Piece,
  type Point,
  type Shape,
  type Site,
} from './ear'
import { canvas, image, sampleShape } from './fit'
import type { Original } from './framing'
import { projection, ringPath } from './hoop'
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
export function displayed(p: Piece, scale: number, mirror: boolean) {
  return isRing(p) ? projection(p, scale, mirror).centre : p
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
  const { light, scale, contrast } = stage
  const { angle: a, cos, sin, radius: r, curve, edge: rim, path, start, stop } = ringPath(p, stage)
  const t = scale * (p.item === 4 ? 0.68 : 0.51)
  c.save()
  c.rotate(a)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const lx = cos * light.x + sin * light.y,
    ly = -sin * light.x + cos * light.y
  function wire(w: number, color: string | CanvasGradient, x = 0, y = 0) {
    c.beginPath()
    c.moveTo(x, y)
    for (const pt of path) c.lineTo(pt.x + x, pt.y + y)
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
    const end = Math.min(stop - 0.28, p.site === 'Daith' ? 3.68 : 2.7)
    const gaps = p.site === 'Daith' ? 12 : 8
    for (let i = 0; i <= gaps; i++) {
      const pt = curve(start + 0.33 + (i * (end - start - 0.33)) / gaps),
        s = t * 1.39
      c.drawImage(gem, pt.x - s / 2, pt.y - s / 2, s, s)
    }
  }
  // The return edge sits in shadow at the fold, even in a bright room.
  const end = path.at(-1)!
  c.globalCompositeOperation = 'source-atop'
  shadow(c, end.x, end.y, t * 3.2, 0.86)
  c.globalCompositeOperation = 'destination-out'
  shadow(c, end.x, end.y, t * 1.65, 0.86)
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
// Orient the marquise fan along each ridge before applying the user's twist.
const fanAngle: Record<Site, number> = {
  Lobe: 0,
  'Second lobe': -18,
  'Upper lobe': -35,
  Helix: 34,
  'Mid helix': 74,
  Flat: 19,
  Conch: -62,
  Tragus: 71,
  'Forward helix': -55,
  Rook: 21,
  Daith: 43,
  'Anti-tragus': -20,
}
function stud(c: CanvasRenderingContext2D, p: Piece, stage: Frame, img: HTMLImageElement) {
  const { scale, light, contrast, z } = stage
  const material = finish(img, p)
  const d = scale * p.mm * p.previewScale,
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
  c.save()
  c.translate(dx * scale * 0.6, dy * scale * 0.6)
  c.rotate(tilt)
  c.scale(1 / Math.sqrt(1 + dx * dx + dy * dy), 1)
  const offset = p.item === 2 ? fanAngle[p.site] * (stage.mirror ? -1 : 1) : 0
  const angle = (offset + p.rotation) * rad
  c.rotate(-tilt + angle)
  c.shadowBlur = scale * 0.2
  c.shadowOffsetX = -light.x * 3
  c.shadowOffsetY = -light.y * 3
  c.shadowColor = 'rgba(50,15,2,.8)'
  c.drawImage(material, -w / 2, -h / 2, w, h)
  c.shadowColor = 'transparent'
  c.globalCompositeOperation = 'source-atop'
  const lx = (light.x * Math.cos(angle) + light.y * Math.sin(angle)) * w * 0.5
  const ly = (light.y * Math.cos(angle) - light.x * Math.sin(angle)) * h * 0.5
  const gloss = c.createLinearGradient(-lx, -ly, lx, ly)
  gloss.addColorStop(0, 'rgba(65,23,9,' + clamp(0.52 - brightness * 0.37, 0.12, 0.5) + ')')
  gloss.addColorStop(0.65, 'rgba(134,68,31,0.035)')
  gloss.addColorStop(1, 'rgba(255,244,215,.15)')
  c.fillStyle = gloss
  c.fillRect(-w / 2, -h / 2, w, h)
  if (p.item !== 5 && p.item !== 8) {
    shadow(c, lx * 0.52, ly * 0.55, d * 0.16, 0.58, true)
  }
  c.restore()
  hideBehindFold(c, p, stage, d)
}

// Depth is relative. Only a pronounced ridge should cover the outer tips of a
// setting. A small reusable mask keeps this independent of photo resolution.
const mask = canvas(24)
const pixels = mask.createImageData(24, 24)
function hideBehindFold(c: CanvasRenderingContext2D, p: Piece, { z, scale }: Frame, diameter: number) {
  const height = z(p.x, p.y) + Math.max(1.3 * scale, diameter * 0.24)
  const span = diameter * 1.6
  let covered = false
  for (let i = 0; i < 24 * 24; i++) {
    const dx = (((i % 24) - 11.5) * span) / 24
    const dy = ((Math.floor(i / 24) - 11.5) * span) / 24
    const rise = z(p.x + dx, p.y + dy) - height
    const alpha =
      rise > 0 && dx * dx + dy * dy > diameter * diameter * 0.025
        ? clamp(rise / (scale * 0.85), 0, 1)
        : 0
    pixels.data[i * 4 + 3] = 255 * alpha
    if (alpha > 0) covered = true
  }
  if (!covered) return
  mask.putImageData(pixels, 0, 0)
  c.globalCompositeOperation = 'destination-out'
  c.drawImage(mask.canvas, -span / 2, -span / 2, span, span)
}
// Render just the changed piece to a small transparent layer. Dragging reuses it.
export function layer(p: Piece, stage: Frame, imgs: HTMLImageElement[]) {
  const pad = Math.ceil((isRing(p) ? 1.35 : 0.95) * p.mm * p.previewScale * stage.scale + 22)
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
  const prev = anchorFor(p.item, p.site, old, mirror),
    now = anchorFor(p.item, p.site, next, mirror)
  return { ...p, x: now.x + p.x - prev.x, y: now.y + p.y - prev.y }
}
export function flipPiece(p: Piece) {
  return { ...p, ...mirrored(p, true), rotation: -p.rotation }
}

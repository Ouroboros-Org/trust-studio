import { clamp, distance, type Point, type Shape } from './ear'

// A triangle grid over the visible surface. Coordinates in the editor are
// always in the 1200 px square, with depth inferred for its central 70%.
export function surfaceAt(shape: Shape, x: number, y: number) {
  const { depth, width: w, height: h } = shape
  const u = clamp(((x - 180) * w) / 840 - 0.5, 0, w - 1.001)
  const v = clamp((y * h) / 1200 - 0.5, 0, h - 1.001)
  const i = Math.floor(u),
    j = Math.floor(v),
    t = j * w + i
  const a = u - i,
    b = v - j
  return a + b <= 1
    ? depth[t] * (1 - a - b) + depth[t + 1] * a + depth[t + w] * b
    : depth[t + w + 1] * (a + b - 1) + depth[t + w] * (1 - a) + depth[t + 1] * (1 - b)
}

export function warp(x: number, y: number, points: Point[], shifts: Point[], radius: number) {
  let dx = 0,
    dy = 0,
    sum = 0
  for (let j = 0; j < points.length; j++) {
    const d = (x - points[j].x) ** 2 + (y - points[j].y) ** 2 + radius * radius
    const w = 1 / (d * d)
    dx += w * shifts[j].x
    dy += w * shifts[j].y
    sum += w
  }
  return { x: x + dx / sum, y: y + dy / sum }
}

// Match each view to the final photo in anatomical coordinates. Account for
// per-view relative depth scale and offset before blending. Weight by agreement
// so a moving hair or a differently exposed fold doesn't create a second edge.
export function registerViews(photo: Shape, views: Shape[]) {
  const { depth, points, width, height } = photo
  const votes = new Float32Array(depth.length)
  const weight = new Float32Array(depth.length)
  for (const view of views) {
    if (view.confidence < 0.51 || points.length !== view.points.length) continue
    const shifts = points.map((p, i) => ({
      x: view.points[i].x - p.x,
      y: view.points[i].y - p.y,
      src: surfaceAt(view, view.points[i].x, view.points[i].y),
      dest: surfaceAt(photo, p.x, p.y),
    }))
    const avg = (key: 'src' | 'dest') => shifts.reduce((s, p) => s + p[key], 0) / shifts.length
    const src = avg('src'),
      dest = avg('dest')
    let variance = 0,
      covariance = 0
    for (const p of shifts) {
      variance += (p.src - src) ** 2
      covariance += (p.src - src) * (p.dest - dest)
    }
    if (covariance <= 0 || variance < 0.001) continue
    const gain = clamp(covariance / variance, 0.6, 1.6)
    const radius = distance(points[12], points[15]) * 0.09
    for (let i = 0; i < depth.length; i++) {
      const x = 180 + (((i % width) + 0.5) * 840) / width,
        y = ((Math.floor(i / width) + 0.5) * 1200) / height
      const { x: u, y: v } = warp(x, y, points, shifts, radius)
      if (u < 180 || u > 1020 || v < 0 || v > 1200) continue
      const z = dest + gain * (surfaceAt(view, u, v) - src)
      const w = (0.55 * view.confidence) / (1 + ((z - depth[i]) / 0.09) ** 2)
      votes[i] += w * z
      weight[i] += w
    }
  }
  for (let i = 0; i < depth.length; i++) depth[i] = clamp((depth[i] + votes[i]) / (1 + weight[i]), 0, 1)
}

import { registerViews } from './surface'
import * as ort from 'onnxruntime-web/wasm'
import { clamp, distance, type Point, type Shape } from './ear'

type Input = {
  views?: Shape[]
  pixels: Uint8Array
  width: number
  height: number
  anchors: Point[]
}
const read = async (file: string) => {
  const res = await fetch('/scan/' + file)
  if (!res.ok) throw Error('Missing ' + file)
  return res.arrayBuffer()
}

// Compare normalised patch features against one annotated ear, with a robust
// similarity transform keeping neighbouring points together.
function match(layers: Float32Array[], ref: Float32Array, input: Input) {
  const { width, height, anchors } = input
  const w = width / 14,
    h = height / 14,
    channels = 384
  const scores = anchors.map(() => new Float32Array(w * h))
  for (let l = 0; l < 2; l++) {
    const layer = layers[l]
    for (let i = 0; i < w * h; i++) {
      const offset = (i + 1) * channels
      let length = 0
      for (let k = 0; k < channels; k++) length += layer[offset + k] ** 2
      const scale = 0.5 / Math.sqrt(length || 1)
      for (let j = 0; j < anchors.length; j++) {
        let dot = 0
        const base = (j * 2 + l) * channels
        for (let k = 0; k < channels; k++) dot += layer[offset + k] * ref[base + k]
        scores[j][i] += scale * dot
      }
    }
  }
  const grid = Array.from({ length: w * h }, (_, i) => ({
    x: 180 + (840 * ((i % w) + 0.5)) / w,
    y: (1200 * (Math.floor(i / w) + 0.5)) / h,
  }))
  let predicted = anchors,
    points = anchors,
    conf = 0
  for (let pass = 0; pass < 4; pass++) {
    let sx = 0,
      sy = 0,
      dx = 0,
      dy = 0,
      mass = 0
    conf = 0
    const weights: number[] = []
    points = predicted.map((p, j) => {
      const score = scores[j]
      let best = -Infinity,
        idx = 0
      const penalty = pass === 0 ? 1 / 130000 : 1 / 57000
      for (let i = 0; i < grid.length; i++) {
        const d = grid[i],
          s = score[i] - ((d.x - p.x) ** 2 + (d.y - p.y) ** 2) * penalty
        if (s > best) {
          best = s
          idx = i
        }
      }
      let x = 0,
        y = 0,
        sum = 0
      for (let t = -1; t <= 1; t++)
        for (let u = -1; u <= 1; u++) {
          const id = idx + t * w + u
          if (!grid[id] || Math.abs((id % w) - (idx % w)) > 1) continue
          const v = Math.exp(14 * (score[id] - score[idx]))
          x += v * grid[id].x
          y += v * grid[id].y
          sum += v
        }
      const q = { x: x / sum, y: y / sum }
      const weight = Math.max(0.05, score[idx]) / (1 + (distance(p, q) / 95) ** 2)
      conf += score[idx] / anchors.length
      sx += anchors[j].x * weight
      sy += anchors[j].y * weight
      dx += q.x * weight
      dy += q.y * weight
      mass += weight
      weights.push(weight)
      return q
    })
    sx /= mass
    sy /= mass
    dx /= mass
    dy /= mass
    let a = 0,
      b = 0,
      c = 0
    anchors.forEach(({ x, y }, i) => {
      const w = weights[i],
        u = points[i].x - dx,
        v = points[i].y - dy
      a += w * ((x - sx) * u + (y - sy) * v)
      b += w * ((x - sx) * v - (y - sy) * u)
      c += w * ((x - sx) ** 2 + (y - sy) ** 2)
    })
    a = clamp(a / c, 0.78, 1.21)
    b = clamp(b / c, -0.34, 0.34)
    predicted = anchors.map(({ x, y }) => ({
      x: dx + a * (x - sx) - b * (y - sy),
      y: dy + b * (x - sx) + a * (y - sy),
    }))
  }
  points = points.map((q, i) => {
    const p = predicted[i],
      blend = clamp((conf - 0.38) * 2.1, 0.12, 0.87) / (1 + (distance(p, q) / 125) ** 2)
    return { x: p.x + (q.x - p.x) * blend, y: p.y + (q.y - p.y) * blend }
  })
  // Scale the guide's lobe offset to the observed ear height. On long lobes
  // a direct descriptor match can follow the bottom of the conch instead.
  const lobe = points[0],
    top = points[12],
    bottom = points[15]
  const centre = bottom.y - (bottom.y - top.y) * 0.105
  lobe.y += clamp((centre - lobe.y) * 0.78, -24, 55)
  return { points, confidence: conf }
}
async function load(input: Input) {
  const { height } = input
  ort.env.wasm.numThreads = 1
  const [wasm, model, ref] = await Promise.all(['runtime.wasm', 'ear.onnx', height + '.bin'].map(read))
  ort.env.wasm.wasmBinary = wasm
  const session = await ort.InferenceSession.create(new Uint8Array(model), {
    executionProviders: ['wasm'],
  })
  return { session, ref: new Float32Array(ref) }
}

// Each worker belongs to a single camera session, at one input resolution.
let model: ReturnType<typeof load> | undefined
async function scan(input: Input): Promise<Shape> {
  const start = performance.now()
  const { pixels, width, height } = input
  const { session, ref } = await (model ??= load(input))
  const n = width * height,
    rgb = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    rgb[i] = (pixels[i * 4] / 255 - 0.485) / 0.229
    rgb[i + n] = (pixels[i * 4 + 1] / 255 - 0.456) / 0.224
    rgb[i + 2 * n] = (pixels[i * 4 + 2] / 255 - 0.406) / 0.225
  }
  const result = await session.run({
    pixel_values: new ort.Tensor('float32', rgb, [1, 3, height, width]),
  })
  const [raw, ...layers] = session.outputNames.map((name) => result[name].data as Float32Array)
  const { points, confidence } = match(layers, ref, input)
  const depth = raw.slice()
  let low = Infinity,
    high = -Infinity
  for (const z of depth) {
    low = Math.min(low, z)
    high = Math.max(high, z)
  }
  for (let i = 0; i < n; i++) depth[i] = (depth[i] - low) / Math.max(1e-6, high - low)
  const shape = { width, height, depth, points, confidence, ms: 0 }
  if (input.views && confidence >= 0.51) registerViews(shape, input.views)
  shape.ms = Math.round(performance.now() - start)
  return shape
}
self.onmessage = ({ data }) =>
  scan(data)
    .then((result) => self.postMessage(result))
    .catch((e) => self.postMessage({ error: String(e) }))

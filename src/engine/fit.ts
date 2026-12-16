import { anchors, type Shape } from './ear'
export function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}
export function image(url: string) {
  const i = new Image()
  i.src = url
  return i.decode().then(() => i)
}
export function sampleShape(img: HTMLImageElement): Shape {
  const { width, height } = img,
    c = canvas(width, height)
  c.drawImage(img, 0, 0)
  const px = c.getImageData(0, 0, width, height).data
  return {
    width,
    height,
    points: anchors,
    depth: Float32Array.from({ length: width * height }, (_, i) => px[i * 4] / 255),
    ms: 0,
    confidence: 1,
  }
}

// A scan owns one worker. Serialize inference to cap peak WASM memory on phones.
export class Fitter {
  private worker = new Worker('/scan/fit.js')
  private pending = Promise.resolve()
  private stop?: () => void
  private closed = false
  close() {
    this.closed = true
    this.worker.terminate()
    this.stop?.()
  }
  fit(source: HTMLCanvasElement, right: boolean, views: Shape[] = []) {
    const next = this.pending.then(() => this.infer(source, right, views))
    this.pending = next.then(
      () => {},
      () => {},
    )
    return next
  }
  private infer(source: HTMLCanvasElement, right: boolean, views: Shape[]) {
    return new Promise<Shape>((resolve, reject) => {
      if (this.closed) return reject(Error('Scan closed'))
      const width = 196,
        height = 280,
        ctx = canvas(width, height)
      ctx.imageSmoothingQuality = 'high'
      if (right) ctx.setTransform(-1, 0, 0, 1, width, 0)
      const n = source.width
      ctx.drawImage(source, 0.15 * n, 0, 0.7 * n, n, 0, 0, width, height)
      const pixels = ctx.getImageData(0, 0, width, height).data
      const timer = setTimeout(() => this.close(), 45000)
      const finish = () => {
        clearTimeout(timer)
        this.stop = undefined
        this.worker.onmessage = null
        this.worker.onerror = null
      }
      this.stop = () => {
        finish()
        reject(Error('Scan stopped'))
      }
      this.worker.onerror = () => this.close()
      this.worker.onmessage = ({ data }) => {
        finish()
        if (data.error) reject(Error(data.error))
        else resolve(data)
      }
      this.worker.postMessage({ pixels, width, height, anchors, views }, [pixels.buffer])
    })
  }
}

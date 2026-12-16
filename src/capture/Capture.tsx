import { useRef, useState, useEffect, useLayoutEffect, type PointerEvent } from 'react'
import { Check, RotateCw, Undo2, ScanLine, Minus, Plus } from 'lucide-react'
import { anchors, outline, sites, type Piece, type Point, type Side, type Shape } from '../engine/ear'
import { canvas, Fitter, image } from '../engine/fit'
import { initial, gesture, transform, draw, snapshot, reframePiece, type Pose } from '../engine/framing'
import { warp } from '../engine/surface'
import type { Photo } from '../engine/render'
import { Sheet, Icon } from '../ui'
import { Camera, type Exposure } from './Camera'
export type Input =
  { type: 'live' } | { type: 'edit'; photo: Photo; items: Piece[] } | { type: 'file'; file: File }
type Props = {
  input: Input
  initialSide: Side
  close: () => void
  done: (photo: Photo, side: Side, msg: string) => void
}

function Guide({ shape, side }: { shape?: Shape; side: Side }) {
  const shifts = shape?.points.map((p, i) => ({ x: p.x - anchors[i].x, y: p.y - anchors[i].y }))
  const rim = shifts
    ? outline.replace(/(\d+) (\d+)/g, (_, x, y) => {
        const p = warp(+x, +y, anchors, shifts, 75)
        return p.x + ' ' + p.y
      })
    : outline
  return (
    <svg
      viewBox="0 0 1200 1200"
      style={{ transform: side === 'Right' ? 'scaleX(-1)' : '' }}
      aria-hidden="true"
    >
      <path d={rim} stroke="#fff" strokeWidth="4" fill="none" strokeDasharray="18 15" />
      {shape?.points.slice(0, sites.length).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="11" fill="#ff7a00" stroke="white" strokeWidth="4" />
      ))}
    </svg>
  )
}
function compose(photo: HTMLCanvasElement, pose: Pose, mirror: boolean, views: Shape[]) {
  const c = canvas(1200)
  c.imageSmoothingQuality = 'high'
  draw(c, photo, pose)
  return { source: c.canvas, mirror, original: { image: photo, pose, views } }
}
export function Capture({ input, initialSide, close, done }: Props) {
  const edit = input.type === 'edit' ? input : undefined,
    old = edit?.photo.original
  const [file, select] = useState(input.type === 'file' ? input.file : undefined)
  const [source, set] = useState<Exposure | undefined>(
    old && { photo: old.image, views: Promise.resolve(old.views) },
  )
  const [side, changeSide] = useState(initialSide)
  const [pose, update] = useState(old?.pose ?? initial)
  const [guide, toggle] = useState(true)
  const [status, report] = useState('')
  const [shape, match] = useState<Shape>()
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const uploader = useRef<HTMLInputElement>(null),
    preview = useRef<HTMLCanvasElement>(null)
  const touches = useRef(new Map<number, Point>())
  const worker = useRef<Fitter | undefined>(undefined)
  const ticket = useRef(0)
  const job = useRef<{ pose: Pose; side: Side; result: Promise<Photo> } | undefined>(undefined)
  const mirror = edit ? edit.photo.mirror : side === 'Right'
  const flip = mirror !== (side === 'Right')
  const positions = old && edit ? edit.items.map((p) => reframePiece(p, old.pose, pose, flip)) : []
  const cropped = positions.some((p) => p.x < 0 || p.y < 0 || p.x > 1200 || p.y > 1200)
  function clear() {
    ticket.current++
    worker.current?.close()
    worker.current = undefined
    job.current = undefined
  }
  useEffect(() => clear, [])
  useEffect(() => {
    if (!file) return
    let stale = false
    const url = URL.createObjectURL(file)
    image(url)
      .then((pic) => {
        if (!stale) set({ photo: snapshot(pic) })
      })
      .catch(() => {
        if (!stale) fail(true)
      })
    return () => {
      stale = true
      URL.revokeObjectURL(url)
    }
  }, [file])
  useLayoutEffect(() => {
    if (source && preview.current) draw(preview.current.getContext('2d')!, source.photo, pose)
  }, [source, pose])
  function fit(exposure: Exposure, framing: Pose) {
    if (job.current?.pose === framing && job.current.side === side) return job.current.result
    const id = ticket.current
    const result = Promise.resolve(exposure.views ?? []).then(async (views) => {
      const photo: Photo = compose(exposure.photo, framing, mirror, views)
      if (id !== ticket.current) return photo
      try {
        const session = (worker.current ??= new Fitter())
        const fitted = await session.fit(photo.source as HTMLCanvasElement, mirror, views)
        if (fitted.confidence >= 0.51) photo.shape = fitted
      } catch {
        /* Keep the same photo available for manual placement. */
      }
      return photo
    })
    job.current = { pose: framing, side, result }
    return result
  }
  function shoot(exposure: Exposure) {
    set(exposure)
    if (!exposure.worker) return
    worker.current = exposure.worker
    report('Fitting scan to photo…')
    const id = ticket.current
    fit(exposure, initial).then((photo) => {
      if (id === ticket.current) {
        match(photo.shape)
        report(photo.shape ? 'Scan fitted' : 'Check the guide or retake')
      }
    })
  }
  async function apply() {
    if (!source || busy) return
    if (old?.pose === pose) return close()
    wait(true)
    const id = ticket.current
    const photo = await fit(source, pose)
    if (ticket.current === id)
      done(
        photo,
        side,
        photo.shape
          ? 'Photo fitted. Check placement in person.'
          : 'Low match. Adjust each point manually.',
      )
  }
  function retake(next?: File) {
    clear()
    update(initial)
    select(next)
    set(undefined)
    fail(false)
    report('')
    match(undefined)
    toggle(true)
  }
  function manual() {
    if (!source) return
    clear()
    done(
      compose(source.photo, pose, mirror, old?.views ?? []),
      side,
      'Manual placement · Check each point.',
    )
  }
  type Contact = PointerEvent<HTMLCanvasElement>
  function coords(e: Contact) {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: (((e.clientX - rect.left) * 1200) / rect.width - 600) * (flip ? -1 : 1),
      y: ((e.clientY - rect.top) * 1200) / rect.height - 600,
    }
  }
  function down(e: Contact) {
    if (busy || touches.current.size >= 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    touches.current.set(e.pointerId, coords(e))
  }
  function move(e: Contact) {
    const from = touches.current.get(e.pointerId)
    if (!from || busy) return
    const other = [...touches.current].find(([id]) => id !== e.pointerId)?.[1],
      to = coords(e)
    touches.current.set(e.pointerId, to)
    update((p) => gesture(p, from, to, other))
  }
  function end(e: Contact) {
    touches.current.delete(e.pointerId)
  }
  const fixed = !!edit || !!source?.worker
  return (
    <Sheet
      title={edit ? 'Adjust photo' : source || file ? 'Frame the ear' : 'Scan ear'}
      close={close}
      variant="capture"
    >
      <input
        hidden
        ref={uploader}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) retake(f)
          e.target.value = ''
        }}
      />
      <div className="captureMeta">
        <small>
          {source
            ? cropped
              ? 'Placement outside frame'
              : status && pose === initial
                ? status
                : 'Pinch, twist or drag'
            : 'Use a photo with permission'}
        </small>
        {fixed ? (
          <button aria-pressed={guide} onClick={() => toggle(!guide)}>
            <ScanLine />
            Guide
          </button>
        ) : (
          <div className="toggle">
            {(['Left', 'Right'] as Side[]).map((s) => (
              <button key={s} disabled={busy} aria-pressed={side === s} onClick={() => changeSide(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      {!source ? (
        file ? (
          <div className="empty">
            {failed ? (
              <>
                <p>Couldn’t read this photo.</p>
                <button onClick={() => uploader.current?.click()}>Choose another photo</button>
              </>
            ) : (
              'Opening image…'
            )}
          </div>
        ) : (
          <Camera side={side} shoot={shoot} upload={() => uploader.current?.click()} />
        )
      ) : (
        <>
          <div className="finder">
            <div>
              <canvas
                aria-label="Move, zoom and rotate photo"
                width="900"
                height="900"
                ref={preview}
                style={{ transform: flip ? 'scaleX(-1)' : '' }}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                onLostPointerCapture={end}
              />
              {guide && <Guide shape={pose === initial ? shape : undefined} side={side} />}
              {guide && !!positions.length && (
                <svg viewBox="0 0 1200 1200">
                  {positions.map((p) => (
                    <circle
                      key={p.id}
                      cx={p.x}
                      cy={p.y}
                      r="21"
                      stroke="white"
                      strokeWidth="5"
                      fill="#ff7a00"
                    />
                  ))}
                </svg>
              )}
              {!!Math.round(pose.angle) && <span className="readout">{Math.round(pose.angle)}°</span>}
              {busy && (
                <div className="cover" role="status">
                  Fitting photo…
                  <button className="soft" onClick={manual}>
                    Skip depth fit
                  </button>
                </div>
              )}
            </div>
          </div>
          <fieldset className="captureFoot" disabled={busy}>
            <small>Twist two fingers to rotate. Pinch to zoom.</small>
            <div className="row">
              <Icon label="Zoom out" onClick={() => update(transform(pose, pose.scale - 0.1))}>
                <Minus />
              </Icon>
              <input
                type="range"
                min=".6"
                max="4"
                step=".01"
                aria-label="Photo zoom"
                value={pose.scale}
                onChange={(e) => update(transform(pose, +e.target.value))}
              />
              <Icon label="Zoom in" onClick={() => update(transform(pose, pose.scale + 0.1))}>
                <Plus />
              </Icon>
              <Icon
                label="Rotate 90 degrees"
                onClick={() => update(transform(pose, pose.scale, ((flip ? -1 : 1) * Math.PI) / 2))}
              >
                <RotateCw />
              </Icon>
              <Icon label="Reset photo" onClick={() => update(initial)}>
                <Undo2 />
              </Icon>
            </div>
            <div className="row">
              <button className="soft" onClick={() => (edit ? close() : retake())}>
                {edit ? 'Cancel' : 'Retake'}
              </button>
              <button disabled={cropped} className="primary" onClick={apply}>
                <Check />
                {edit ? 'Apply changes' : 'Use photo'}
              </button>
            </div>
          </fieldset>
        </>
      )}
    </Sheet>
  )
}

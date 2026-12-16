import { useEffect, useRef, useState } from 'react'
import { Camera as Shutter, ImageUp, SwitchCamera } from 'lucide-react'
import { canvas, Fitter } from '../engine/fit'
import { assess, draw, snapshot } from '../engine/framing'
import { outline, type Shape, type Side } from '../engine/ear'
import { Icon } from '../ui'

export type Exposure = { photo: HTMLCanvasElement; worker?: Fitter; views?: Promise<Shape[]> }
type Props = { side: Side; shoot: (source: Exposure) => void; upload: () => void }
export function Camera({ side, shoot, upload }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [front, switchCamera] = useState(false)
  const [retry, restart] = useState(0)
  const [failure, setFailure] = useState('')
  const [issue, warn] = useState('Opening camera…')
  const [ready, setReady] = useState(false)
  const [step, progress] = useState(0)
  const [phase, advance] = useState<'scan' | 'fit' | 'photo' | 'miss'>('scan')
  const handoff = useRef<Pick<Exposure, 'worker' | 'views'>>({})
  const transferred = useRef(false)
  useEffect(() => {
    let stopped = false,
      stream: MediaStream | undefined,
      timer = 0,
      fitter: Fitter | undefined
    let accepted = 0,
      previous: Uint8ClampedArray | undefined,
      last = -1,
      first: Shape | undefined,
      finished = false
    const el = video.current!
    const meter = canvas(128)
    const release = () => stream?.getTracks().forEach((t) => t.stop())
    handoff.current = {}
    transferred.current = false
    setReady(false)
    progress(0)
    advance('scan')
    warn('Opening camera…')
    setFailure('')
    function keyframe() {
      const c = canvas(560)
      draw(c, el)
      return c.canvas
    }
    function miss() {
      if (stopped) return
      advance('miss')
      finished = true
      fitter?.close()
    }
    function tick() {
      if (stopped || el.readyState < 2 || !el.videoWidth || last === el.currentTime) return
      last = el.currentTime
      const frame = assessFrame()
      warn(frame.issue)
      if (finished || frame.issue) return
      if (accepted < 6) progress(++accepted)
      if (accepted === 2) {
        try {
          fitter = new Fitter()
          fitter
            .fit(keyframe(), side === 'Right')
            .then((shape) => {
              if (stopped) return
              if (shape.confidence < 0.55) return miss()
              first = shape
            })
            .catch(miss)
        } catch {
          miss()
        }
      }
      if (accepted === 6 && first && fitter) {
        const base = first
        finished = true
        const views = fitter
          .fit(keyframe(), side === 'Right')
          .then((shape) => (shape.confidence >= 0.51 ? [base, shape] : [base]))
          .catch(() => [base])
        handoff.current = { worker: fitter, views }
        advance('fit')
        views.then(() => {
          if (!stopped) advance('photo')
        })
      }
    }
    function assessFrame() {
      draw(meter, el)
      const result = assess(meter, previous)
      previous = result.px
      return result
    }
    function fail() {
      if (stopped) return
      clearInterval(timer)
      release()
      fitter?.close()
      setReady(false)
      setFailure('Allow camera access in your browser and try again, or upload a photo.')
    }
    async function connect() {
      if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setFailure(
          'The camera needs a secure browser connection. Open the HTTPS address or upload a photo.',
        )
        return
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: front ? 'user' : 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1920 },
        },
        audio: false,
      })
      if (stopped) return release()
      stream.getVideoTracks()[0].addEventListener('ended', fail)
      el.srcObject = stream
      await el.play()
      if (stopped) return
      setReady(true)
      tick()
      timer = window.setInterval(tick, 220)
    }
    connect().catch(fail)
    return () => {
      stopped = true
      release()
      clearInterval(timer)
      el.srcObject = null
      if (!transferred.current) fitter?.close()
    }
  }, [front, retry, side])
  function take(single = false) {
    const el = video.current!
    if (!ready || el.readyState < 2 || !el.videoWidth) return
    const photo = snapshot(el)
    transferred.current = !single
    shoot(single ? { photo } : { photo, ...handoff.current })
  }
  const canShoot = phase === 'fit' || phase === 'photo'
  const hint =
    phase === 'miss'
      ? 'Couldn’t match this ear. Centre it and retry.'
      : issue ||
        (phase === 'fit'
          ? 'Building surface · Ready for photo'
          : canShoot
            ? 'Hold still for a clear photo'
            : step === 6
              ? 'Matching ear…'
              : 'Move slightly to show the folds')
  return (
    <>
      <div className="finder">
        <div>
          <video autoPlay playsInline muted ref={video} />
          {failure ? (
            <p className="cover">{failure}</p>
          ) : (
            <>
              <svg
                viewBox="0 0 1200 1200"
                aria-hidden="true"
                style={{ transform: side === 'Right' ? 'scaleX(-1)' : '' }}
              >
                <path d={'M0 0H1200V1200H0Z ' + outline} fillRule="evenodd" fill="#14100d55" />
                <path
                  d={outline}
                  fill="none"
                  stroke={canShoot ? '#ff8b20' : 'white'}
                  strokeWidth="5"
                  strokeDasharray={canShoot ? '' : '20 14'}
                />
              </svg>
              <span className="readout" role="status">
                {hint}
              </span>
            </>
          )}
        </div>
      </div>
      <div className="captureFoot">
        {!failure && (
          <>
            <h3>{canShoot ? 'Take a clear photo' : 'Line up the ear'}</h3>
            <progress aria-label="Clear frames" value={step} max={6} />
          </>
        )}
        <div className="row">
          <Icon label="Upload photo" className="soft" onClick={upload}>
            <ImageUp />
          </Icon>
          {failure || phase === 'miss' ? (
            <button className="primary" onClick={() => restart(retry + 1)}>
              Try again
            </button>
          ) : (
            <button className="primary" disabled={!canShoot} onClick={() => take()}>
              <Shutter />
              {canShoot ? 'Take photo' : 'Scanning…'}
            </button>
          )}
          {!failure && (
            <Icon label="Switch camera" className="soft" onClick={() => switchCamera(!front)}>
              <SwitchCamera />
            </Icon>
          )}
        </div>
        {failure ? (
          <button onClick={upload}>Upload a photo</button>
        ) : canShoot ? (
          <button onClick={() => restart(retry + 1)}>Restart scan</button>
        ) : (
          <button disabled={!ready} onClick={() => take(true)}>
            Skip scan and take a photo
          </button>
        )}
      </div>
    </>
  )
}

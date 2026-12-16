import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Trash2 } from 'lucide-react'
import { anchorFor, sites, srcFor, titleFor, type Piece } from '../engine/ear'
import type { Frame } from '../engine/render'
import { Icon } from '../ui'
import { metals } from './atelier'
import { sizeLimit } from './gesture'
import { move } from './plan'

type Props = {
  value: Piece
  stage: Frame
  change: (p: Piece) => void
  remove: () => void
  done: () => void
  swap: () => void
}
export function Adjust({ value: p, stage, change, remove, done, swap }: Props) {
  const update = (patch: Partial<Piece>) => change({ ...p, ...patch })
  return (
    <div className="adjust">
      <header>
        {p.item !== null && <img src={srcFor(p.item)} alt="" />}
        <h2>
          {titleFor(p.item)}
          {p.item !== null && <small> · {p.mm} mm</small>}
        </h2>
        <button className="text" onClick={swap}>
          {p.item === null ? 'Add jewellery' : 'Swap'}
        </button>
        <Icon label="Remove placement" onClick={remove}>
          <Trash2 />
        </Icon>
      </header>
      <div className="adjustBody">
        <div className="row">
          <select
            aria-label="Placement"
            value={p.site}
            onChange={(e) => {
              const site = sites.find((s) => s === e.target.value)!
              update({ site, ...anchorFor(p.item, site, stage.points, stage.mirror) })
            }}
          >
            {sites.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {p.item !== null && (
            <div className="metals">
              {metals.map((m) => (
                <button
                  key={m}
                  className={m}
                  aria-label={m}
                  aria-pressed={p.metal === m}
                  onClick={() => update({ metal: m })}
                >
                  <i />
                </button>
              ))}
            </div>
          )}
        </div>
        {p.item !== null && (
          <div className="sliderGrid">
            <label>
              Preview <b>{Math.round(p.previewScale * 100)}%</b>
              <input
                type="range"
                min={100 - sizeLimit}
                max={100 + sizeLimit}
                step={1}
                value={Math.round(p.previewScale * 100)}
                aria-label="Preview scale"
                onChange={(e) => update({ previewScale: +e.target.value / 100 })}
              />
            </label>
            <label>
              Rotation <b>{p.rotation}°</b>
              <input
                type="range"
                min="-180"
                max="180"
                value={p.rotation}
                aria-label="Rotation"
                onChange={(e) => update({ rotation: +e.target.value })}
              />
            </label>
          </div>
        )}
        <div className="nudge">
          {p.item !== null && (p.previewScale !== 1 || p.rotation !== 0) ? (
            <button className="text resetSize" onClick={() => update({ previewScale: 1, rotation: 0 })}>
              Reset fit
            </button>
          ) : (
            <small>{p.item === null ? 'Drag the tag' : 'Drag tag, twist or pinch'}</small>
          )}
          {(
            [
              [ArrowLeft, -1, 0, 'left'],
              [ArrowUp, 0, -1, 'up'],
              [ArrowDown, 0, 1, 'down'],
              [ArrowRight, 1, 0, 'right'],
            ] as const
          ).map(([I, x, y, name]) => (
            <Icon
              key={name}
              label={'Move ' + name}
              onClick={() => change(move(p, { x: p.x + x * 4, y: p.y + y * 4 }, stage))}
            >
              <I />
            </Icon>
          ))}
        </div>
      </div>
      <button className="primary" onClick={done}>
        <Check />
        Done
      </button>
    </div>
  )
}

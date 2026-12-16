import { twist } from '../src/studio/gesture'
import { ringPath } from '../src/engine/hoop'
import test from 'node:test'
import assert from 'node:assert/strict'
import { gesture, initial, reframePiece } from '../src/engine/framing'
import { piece, mirrored, anchors, sites, replaceItem } from '../src/engine/ear'
import { surfaceAt, registerViews } from '../src/engine/surface'

test('rotating and zooming about the second finger keeps its landmark pinned', () => {
  const anchor = { x: 100, y: -40 }
  const pose = gesture(initial, { x: 200, y: -40 }, { x: 100, y: 160 }, anchor)
  const stud = { ...piece(0, 'Lobe'), x: 700, y: 560 }
  assert.deepEqual(reframePiece(stud, initial, pose, false), { ...stud, rotation: 90 })
  assert.equal(pose.scale, 2)
  const right = { ...stud, ...mirrored(stud, true) }
  assert.deepEqual(reframePiece(right, initial, pose, true), { ...right, rotation: -90 })
})
test('a different final photo uses its landmarks and downweights an inconsistent view', () => {
  const shape = {
    width: 4,
    height: 4,
    points: anchors,
    depth: Float32Array.from({ length: 16 }, (_, i) => i / 16),
    ms: 0,
    confidence: 0.85,
  }
  const depth = shape.depth.slice()
  const view = { ...shape, depth: depth.slice() }
  view.depth[6] += 0.085
  registerViews(shape, [view])
  assert.ok(shape.depth[6] > depth[6] && shape.depth[6] < view.depth[6])
  assert.equal(shape.points, anchors)
  assert.ok(Number.isFinite(surfaceAt(shape, -20, 1300)))
})

test('the tragus hoop hangs below its entry and the rear arc stops at the fold on either ear', () => {
  const shape = (mirror: boolean, drop: number) => {
    const p = piece(1, 'Tragus', anchors, mirror)
    const ring = ringPath(p, {
      mirror,
      scale: 13,
      points: anchors,
      z: (_x, y) => (y < p.y + drop ? 140 : 70),
    })
    const path = ring.path.map((q) => ({
      x: p.x + q.x * ring.cos - q.y * ring.sin,
      y: p.y + q.x * ring.sin + q.y * ring.cos,
    }))
    const last = path.at(-1)!
    assert(Math.abs(path[0].x - p.x) < 0.01 && Math.abs(path[0].y - p.y) < 0.01)
    assert(Math.abs(last.y - p.y - drop) < 10)
    assert(mirror ? last.x < p.x : last.x > p.x)
    assert(Math.abs(ring.centre.x - p.x) < 12)
    assert(ring.centre.y > p.y + 45)
    return path
  }
  for (const drop of [38, 67]) {
    const left = shape(false, drop),
      right = shape(true, drop)
    left.forEach((v, i) => {
      assert(Math.abs(v.x + right[i].x - 1200) < 0.01)
      assert(Math.abs(v.y - right[i].y) < 0.01)
    })
  }
})

test('pinching only adjusts the visual fit and turning across 180 degrees stays continuous', () => {
  const p = { ...piece(1, 'Tragus'), rotation: 175 }
  const origin = { x: 0, y: 0 }
  const start: [typeof origin, typeof origin] = [origin, { x: 100, y: 0 }]
  for (const [x, scale] of [
    [15, 0.92],
    [101, 1],
    [122, 1.02],
    [700, 1.08],
  ]) {
    const transformed = twist(p, start, [origin, { x, y: 0 }])
    assert.equal(transformed.previewScale, scale)
    assert.equal(transformed.mm, 9)
  }
  const rotated = twist(p, start, [origin, { x: 0, y: 100 }])
  assert.equal(rotated.rotation, -95)
  assert.equal(rotated.previewScale, 1)
})

test('each ring starts at the selected point and mirrors through rotation, sizing and swaps', () => {
  for (const site of sites) {
    for (const item of [1, 4]) {
      const shape = (mirror: boolean, rotation: number) => {
        const stud = piece(0, site, anchors, mirror)
        const ring = replaceItem(stud, item, anchors, mirror)
        const p = { ...ring, rotation, previewScale: 1.08 }
        const again = replaceItem(p, 0, anchors, mirror)
        assert.equal(again.x, stud.x)
        assert.equal(again.y, stud.y)
        const arc = ringPath(p, { mirror, points: anchors, scale: 13, z: () => 0 })
        assert.equal(arc.path[0].x, 0)
        assert.equal(arc.path[0].y, 0)
        assert.ok(arc.stop > Math.PI && arc.stop < 2 * Math.PI)
        return arc.path.map((q) => ({
          x: p.x + arc.cos * q.x - arc.sin * q.y,
          y: p.y + arc.sin * q.x + arc.cos * q.y,
        }))
      }
      const left = shape(false, 33),
        right = shape(true, -33)
      for (const [i, v] of left.entries()) {
        assert(Math.abs(v.x + right[i].x - 1200) < 0.01, site)
        assert(Math.abs(v.y - right[i].y) < 0.01, site)
      }
    }
  }
})

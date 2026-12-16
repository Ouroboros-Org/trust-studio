import test from 'node:test'
import assert from 'node:assert/strict'
import { gesture, initial, reframePiece } from '../src/engine/framing'
import { piece, mirrored, anchors } from '../src/engine/ear'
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

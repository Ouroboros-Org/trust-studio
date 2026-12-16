import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'

mkdirSync('public/scan', { recursive: true })
const expected = {
  'ear.onnx': '183856a495cb857ffa8b0994a46a162e2a2c683ff6d321b91ef19e2bbef00a6d',
  '280.bin': '9f4377a024d5fcf82b711d7fbeb29633aeca339eb1c31aa1006dfdf78f862bda',
}
for (const [name, sha] of Object.entries(expected)) {
  const path = 'model/' + name
  if (createHash('sha256').update(readFileSync(path)).digest('hex') !== sha)
    throw Error('Unexpected scan asset ' + name)
  copyFileSync(path, 'public/scan/' + name)
}
copyFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'public/scan/runtime.wasm')
await build({
  entryPoints: ['src/engine/scan.worker.ts'],
  format: 'iife',
  bundle: true,
  platform: 'browser',
  minify: true,
  target: 'es2022',
  outfile: 'public/scan/fit.js',
  define: { 'import.meta.glob': 'undefined', 'import.meta.url': 'self.location.href' },
})

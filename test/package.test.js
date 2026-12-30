import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import test from 'node:test'
import manifest from '../package.json' with { type: 'json' }

test('npm ships only the public SDK, browser assets and legal notices', () => {
  assert.ok(!manifest.private)
  assert.equal(manifest.publishConfig.access, 'public')
  assert.equal(manifest.publishConfig.registry, 'https://registry.npmjs.org/')
  const [pack] = JSON.parse(
    execSync('npm pack --dry-run --json --ignore-scripts', {
      cwd: new URL('../', import.meta.url),
      encoding: 'utf8',
    }),
  )
  assert.deepEqual(
    pack.files.map(({ path }) => path).sort(),
    [
      'LICENSE',
      'LICENSE.silero',
      'NOTICE',
      'README.md',
      'assets/capture.js',
      'assets/en-es-it-pt.tzf.gz',
      'assets/silero_vad.onnx.gz',
      'assets/tinyasr-relaxed.wasm',
      'assets/tinyasr.wasm',
      'assets/worker.js',
      'copy.js',
      'index.d.ts',
      'index.js',
      'live.js',
      'package.json',
      'react.d.ts',
      'react.js',
    ].sort(),
  )
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTinyASR } from '../index.js'

test('reject invalid input before downloading models', async () => {
  const asr = createTinyASR()
  await assert.rejects(asr.transcribe(new Blob()), TypeError)
  await assert.rejects(asr.transcribe(new Blob(['a']), { language: 'fr' }), RangeError)
})

test('dispose is final and idempotent', async () => {
  const asr = createTinyASR()
  asr.dispose()
  asr.dispose()
  await assert.rejects(asr.preload(), /cerrado/)
  await assert.rejects(asr.transcribe(new Blob(['x'])), /cerrado/)
})

test('SSR can import and construct the SDK but recognition requires a browser', async () => {
  const sdk = createTinyASR()
  await assert.rejects(sdk.preload(), /navegador/)
  await assert.rejects(sdk.transcribe(new Blob(['audio'])), /navegador/)
  await assert.rejects(sdk.startLive(), /navegador/)
  sdk.dispose()
})

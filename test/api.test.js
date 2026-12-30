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

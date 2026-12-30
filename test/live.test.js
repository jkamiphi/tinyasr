import test from 'node:test'
import assert from 'node:assert/strict'
import { transcript } from '../live.js'
import { createTinyASR } from '../index.js'

test('provisional words are replaced, not appended', () => {
  const merge = transcript('es')
  const initial = merge([{ type: 'partial', open: [{ text: 'Hola' }], tail: [{ text: 'mundo' }] }])
  assert.equal(initial.text, 'Hola mundo')
  assert.equal(initial.final, false)
  const next = merge([
    { type: 'commit', words: [{ text: 'Hola,' }] },
    { type: 'partial', open: [], tail: [{ text: 'Ana' }] },
  ])
  assert.equal(next.text, 'Hola, Ana')
  const final = merge([{ type: 'eou' }, { type: 'commit', words: [{ text: 'Ana.' }] }], true)
  assert.equal(final.text, 'Hola, Ana.')
  assert.equal(final.final, true)
  assert.equal(initial.text, 'Hola mundo')
})

test('full context corrections and punctuation replace the previous sentence', () => {
  const merge = transcript('es')
  merge([{ type: 'commit', words: [{ text: 'vos' }] }])
  const result = merge(
    [{ type: 'replace', words: [{ text: 'voz' }, { text: '.', join: true }] }],
    true,
  )
  assert.equal(result.text, 'voz.')
  assert.equal(result.language, 'es')
})

test('invalid language releases the session lock and disposal is final', async () => {
  const sdk = createTinyASR()
  for (let attempt = 0; attempt < 2; attempt++)
    await assert.rejects(sdk.startLive({ language: 'fr' }), RangeError)
  sdk.dispose()
  await assert.rejects(sdk.startLive(), /disposed/)
})

import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const [file, url = 'http://localhost:4321/'] = process.argv.slice(2)
if (!file) throw new Error('Provide a Spanish speech WAV file and the local demo URL.')
const origin = new URL(url)
if (!['localhost', '127.0.0.1'].includes(origin.hostname))
  throw new Error('Use a localhost or 127.0.0.1 URL.')
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-device-for-media-stream',
    '--use-file-for-fake-audio-capture=' + resolve(file),
  ],
})
try {
  const page = await browser.newPage({ permissions: ['microphone'] })
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices
    const original = devices.getUserMedia.bind(devices)
    devices.getUserMedia = async (options) => {
      const stream = await original(options)
      globalThis.testStream = stream
      return stream
    }
  })
  const released = async () =>
    assert.ok(
      await page.evaluate(() =>
        globalThis.testStream.getTracks().every((t) => t.readyState === 'ended'),
      ),
    )
  await page.goto(url)
  const mic = page.locator('#mic')
  await mic.click()
  await page.locator('#cancel').click()
  await released()
  await mic.click()
  const started = Date.now()
  await page.waitForFunction(() => {
    const text = globalThis.document.querySelector('section[data-live] output')?.textContent
    return text?.length >= 5 && text !== 'Listening…'
  })
  console.log('Live:', await page.locator('output').innerText())
  // Capture a full phrase even when the first provisional word arrives early.
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, 5000 - (Date.now() - started))))
  await mic.click()
  await page.getByText('Transcript ready.').waitFor()
  await released()
  console.log('Final:', await page.locator('output').innerText())
  await page.click('[data-mode=note]')
  await mic.click()
  await page.waitForFunction(() => {
    const status = globalThis.document.querySelector('[role=status]').textContent
    return Number(status.match(/Recording · (\d+) s/)?.[1]) >= 5
  })
  await mic.click()
  await page.locator('audio').waitFor()
  await released()
  assert.ok(await page.locator('output').isHidden())
  await page.click('form button[type=submit]')
  await page.getByText('Transcript ready.').waitFor()
  console.log('Note:', await page.locator('output').innerText())
  await page.click('#cancel')
  await page.click('[data-mode=file]')
  await page.setInputFiles('form input', file)
  await page.click('form button[type=submit]')
  await page.getByText('Transcript ready.').waitFor()
  console.log('File:', await page.locator('output').innerText())

  // One second of silent mono PCM at 16 kHz, 16 bits.
  const silence = Buffer.alloc(44 + 32000)
  silence.write('RIFF')
  silence.writeUInt32LE(silence.length - 8, 4)
  silence.write('WAVEfmt ', 8)
  silence.writeUInt32LE(16, 16)
  silence.writeUInt16LE(1, 20)
  silence.writeUInt16LE(1, 22)
  silence.writeUInt32LE(16000, 24)
  silence.writeUInt32LE(32000, 28)
  silence.writeUInt16LE(2, 32)
  silence.writeUInt16LE(16, 34)
  silence.write('data', 36)
  silence.writeUInt32LE(32000, 40)
  await page.setInputFiles('form input', {
    name: 'silence.wav',
    mimeType: 'audio/wav',
    buffer: silence,
  })
  await page.click('form button[type=submit]')
  await page.getByText('No speech detected.').waitFor()
  assert.ok(await page.locator('output').isHidden())
} finally {
  await browser.close()
}

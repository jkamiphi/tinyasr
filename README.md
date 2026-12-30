# @jkamiphi/tinyasr

Transcribe live speech, voice notes, and audio files in the browser. TinyASR runs in a Web Worker using WebAssembly. The SDK downloads the model from your site and processes audio on the device.

- Get a transcript and word timestamps in English, Spanish, Italian, or Portuguese.
- Show a live draft as the speaker talks, then replace it with the final transcript.
- Use the JavaScript API in any browser app or the optional hook in React and Next.js.

## Install

Add the SDK to the application that serves your public files.

```sh
pnpm add @jkamiphi/tinyasr
```

### Copy assets automatically

Add this script to **your application's** `package.json`. If you already have a `postinstall` script, append ` && tinyasr-assets` to the existing command.

```json
{
  "scripts": {
    "postinstall": "tinyasr-assets"
  }
}
```

A clean `pnpm install` runs this script when lifecycle scripts are enabled. After `pnpm add` or an upgrade, run `pnpm exec tinyasr-assets` once to refresh the files. pnpm can skip lifecycle scripts when the install has no changes. With npm, use `npm install @jkamiphi/tinyasr` and `npm run postinstall`.

The command copies the model, WebAssembly binaries, worker, audio processor, and license files into `public/tinyasr/`. It replaces files with matching names. Keep this directory dedicated to TinyASR. You can ignore it in Git if your deployment builds it on every install.

To keep assets current even when install scripts are skipped, put the copy command directly in your existing development and build scripts. For example, a Next.js app can use the following configuration instead of `postinstall`. For Astro or Vite, replace `next dev` and `next build` with your usual commands.

```json
{
  "scripts": {
    "dev": "tinyasr-assets && next dev",
    "build": "tinyasr-assets && next build"
  }
}
```

For a different public directory, pass a destination such as `tinyasr-assets static/tinyasr`. The SDK expects the files at `/tinyasr/` on the same origin by default.

## Transcribe a file

The following example works in an Astro page or a JavaScript app with a bundler. In Astro, place it in the page template so the script runs in the browser.

```html
<label>Audio file <input id="audio" type="file" accept="audio/*" /></label>
<output id="transcript" aria-live="polite"></output>

<script>
  import { createTinyASR } from '@jkamiphi/tinyasr'

  const asr = createTinyASR()
  const input = document.querySelector('input#audio')
  const output = document.querySelector('output#transcript')

  if (input instanceof HTMLInputElement && output instanceof HTMLOutputElement) {
    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) return
      input.disabled = true
      output.value = 'Transcribing…'
      try {
        const result = await asr.transcribe(file, { language: 'en' })
        output.value = result.text || 'No speech detected.'
      } catch (error) {
        output.value = error instanceof Error ? error.message : 'Transcription failed.'
      } finally {
        input.disabled = false
      }
    })
  }
</script>
```

You can also pass a complete `Blob` from `MediaRecorder`. Reuse the instance across recordings to keep the model in memory. Call `asr.dispose()` when your application no longer needs it.

## Live transcription

Start microphone capture from a user action such as a button click. Each update contains the full draft, including words that may change. Replace the previous draft on every update to avoid duplicate words.

```js
import { createTinyASR } from '@jkamiphi/tinyasr'

const asr = createTinyASR()
let session

async function start() {
  session = await asr.startLive({
    language: 'en',
    onUpdate: ({ text }) => console.log('Draft', text),
    onError: (error) => console.error(error),
  })
}

async function stop() {
  if (!session) return
  const result = await session.stop()
  session = undefined
  console.log('Final transcript', result.text, result.words)
}
```

Connect `start` and `stop` to your controls and handle rejected promises in the UI. Call `session.cancel()` to discard the recording. Each instance supports one live session at a time. Stop or cancel it before transcribing a file.

## React and Next.js

The optional hook requires React 18 or later. In the Next.js App Router, keep the `'use client'` directive at the top of the component. You can omit it in a client-only Vite app.

```tsx
'use client'

import { useState } from 'react'
import { useTinyASR } from '@jkamiphi/tinyasr/react'

export default function Transcriber() {
  const asr = useTinyASR()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <div>
      <input
        aria-label="Audio file"
        type="file"
        accept="audio/*"
        disabled={!asr || busy}
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0]
          if (!file || !asr) return
          event.currentTarget.value = ''
          setBusy(true)
          try {
            const result = await asr.transcribe(file, { language: 'en' })
            setText(result.text || 'No speech detected.')
          } catch (error) {
            setText(error instanceof Error ? error.message : 'Transcription failed.')
          } finally {
            setBusy(false)
          }
        }}
      />
      <output aria-live="polite">{busy ? 'Transcribing…' : text}</output>
    </div>
  )
}
```

The hook returns `null` during server rendering and until the component mounts. It disposes of the instance when the component unmounts or `assetsUrl` changes. To reuse the model across routes, mount the hook in a component that stays mounted during navigation.

## API reference

| Method                                           | Behavior                                                                                                             |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `createTinyASR({ assetsUrl })`                   | Creates an instance. The assets directory defaults to `/tinyasr/`.                                                   |
| `asr.preload()`                                  | Loads the engine and model before the first transcription.                                                           |
| `asr.transcribe(blob, { language })`             | Resolves to a transcript. Silence returns empty text. Decoding, download, and recognition errors reject the promise. |
| `asr.startLive({ language, onUpdate, onError })` | Starts microphone capture and resolves to a session with `stop()` and `cancel()`.                                    |
| `asr.dispose()`                                  | Cancels pending work and releases the worker. Create a new instance to resume.                                       |

The default language is Spanish (`es`). You can also select `en`, `it`, or `pt`. Regional codes such as `es-PA` resolve to the base language.

A transcript contains `text`, `language`, and `words`. Each word has `text`, `start`, and `end` in seconds from the start of the recording. An optional `join` flag indicates that the word attaches to the previous token without a space. Live drafts have `final: false`. The result of `session.stop()` has `final: true`.

## Deployment and browser support

- The first transcription downloads about 33 MiB. Later requests reuse the loaded model within the same instance. Offline use after a reload depends on your caching strategy.
- For an app under a subpath, set `assetsUrl` to the public URL of the copied directory. For example, use `'/app/tinyasr/'` with a Next.js base path of `/app`, or `import.meta.env.BASE_URL + 'tinyasr/'` in Astro and Vite.
- Serve the worker from the same origin. If you use a Content Security Policy, allow same-origin workers and WebAssembly execution.
- The browser must support Web Workers, WebAssembly SIMD, and `DecompressionStream`. File transcription uses `decodeAudioData`, so codec support varies by browser. Test the formats you expect on your target devices.
- Live capture requires HTTPS or localhost, microphone permission, and AudioWorklet.

## Development

Use Node.js 24. From the repository root, run `npm ci`, `npm --prefix example ci`, and `npm run check`. The checks cover linting, formatting, tests, package contents, the Astro build, and TypeScript.

See the [Astro demo](https://github.com/jkamiphi/tinyasr/tree/main/example) for microphone and file tests, and the [release guide](https://github.com/jkamiphi/tinyasr/blob/main/RELEASING.md) for publishing instructions.

## License

The SDK adapts [TinyASR](https://github.com/dkaraush/tinyasr). The SDK, engine, and multilingual model use Apache-2.0. [Silero VAD](https://github.com/snakers4/silero-vad) uses the MIT license. Keep `LICENSE`, `LICENSE.silero`, and `NOTICE` with the deployed assets.

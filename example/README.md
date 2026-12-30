# TinyASR browser demo

Use this Astro app to compare live transcription, voice notes, and audio files. The browser processes all audio locally. The interface is in English. Select the language spoken in the recording before you start.

## Run locally

From this directory, use Node.js 24 and run the following commands.

```sh
npm ci
npm run dev
```

Open the local URL printed by Astro. Allow microphone access when prompted. Microphone capture requires localhost or HTTPS.

- **Live** shows a draft as you speak. Select **Stop** to finalize the transcript.
- **Voice note** records audio for playback. Select **Stop**, then **Transcribe note** or **Discard**.
- **File** accepts audio that your browser can decode. A WAV recording is a good first test.

The demo uses the local SDK through `file:..`. Its `postinstall` script copies the assets to `public/tinyasr/`. Starting the development server or building the site refreshes the assets. After editing the worker or model files, restart the development server and reload the page.

To preview the production build, run `npm run build` followed by `npm run preview`.

## Test microphone capture

With Chrome installed and the demo running, open a terminal at the repository root. Supply a WAV file with at least five seconds of clear Spanish speech and the URL printed by Astro.

```sh
node test/microphone.js /path/to/speech.wav http://127.0.0.1:4321/
```

The test simulates microphone input, checks that the browser releases the microphone, and exercises all three modes and a silent recording.

To inspect raw transcripts and word timestamps, run `python3 -m http.server 8090 --bind 127.0.0.1` from the repository root. Open [the browser test](http://127.0.0.1:8090/test/browser.html) and select a recording.

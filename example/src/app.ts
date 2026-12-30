import { createTinyASR, type Language, type LiveSession } from '@jkamiphi/tinyasr'

const asr = createTinyASR({ assetsUrl: import.meta.env.BASE_URL + 'tinyasr/' })
const form = document.querySelector('form')!
const input = document.querySelector('input')!
const language = document.querySelector('select')!
const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!
const mic = document.querySelector<HTMLButtonElement>('#mic')!
const cancel = document.querySelector<HTMLButtonElement>('#cancel')!
const status = document.querySelector('[role=status]')!
const result = document.querySelector('section')!
const heading = result.querySelector('h2')!
const output = result.querySelector('output')!
let session: LiveSession | undefined

function show(text: string) {
  output.value = text
  result.hidden = !text
}

function done(text: string) {
  session = undefined
  show(text)
  state('idle', text ? 'Transcript ready.' : 'No speech detected.')
}

function failed(error: unknown) {
  session = undefined
  show('')
  const denied = error instanceof DOMException && error.name === 'NotAllowedError'
  state(
    'idle',
    denied
      ? 'Allow microphone access in your browser and try again.'
      : error instanceof Error
        ? error.message
        : 'Could not transcribe this audio.',
  )
}

async function toggleLive() {
  try {
    if (session) {
      state('busy', 'Finishing transcript…')
      done((await session.stop()).text)
      return
    }
    show('')
    state('busy', 'Loading the model and connecting to the microphone…')
    session = await asr.startLive({
      language: language.value as Language,
      onUpdate: ({ text }) => show(text || 'Listening…'),
      onError: failed,
    })
    state('live', 'Microphone on. The transcript may change as you speak.')
    show('Listening…')
  } catch (error) {
    failed(error)
  }
}

const modes = form.querySelectorAll<HTMLButtonElement>('[data-mode]')
const upload = document.querySelector<HTMLElement>('#upload')!
const player = document.querySelector('audio')!
let mode = 'live'
let note: Blob | undefined
let recorder: MediaRecorder | undefined
let timer: number | undefined

function state(phase: 'idle' | 'busy' | 'live' | 'recording', message: string) {
  const idle = phase === 'idle'
  const active = phase === 'live' || phase === 'recording'
  const preview = mode === 'note' && !!note
  modes.forEach((button) => {
    button.disabled = !idle
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
  })
  input.disabled = language.disabled = !idle
  upload.hidden = mode !== 'file'
  player.hidden = !preview
  mic.hidden = mode === 'file' || preview
  mic.disabled = phase === 'busy'
  mic.classList.toggle('active', active)
  mic.textContent = active ? 'Stop' : mode === 'live' ? 'Start live transcription' : 'Record note'
  submit.hidden = mode !== 'file' && !preview
  submit.textContent = preview ? 'Transcribe note' : 'Transcribe file'
  submit.disabled = !idle || (!preview && !input.files?.length)
  cancel.hidden = !active && !preview
  cancel.disabled = phase === 'busy'
  result.toggleAttribute('data-live', phase === 'live')
  heading.textContent = phase === 'live' ? 'Live transcript · Draft' : 'Transcript'
  status.textContent = message
}

modes.forEach((button) => {
  button.onclick = () => {
    player.pause()
    mode = button.dataset.mode!
    show('')
    state(
      'idle',
      mode === 'file'
        ? 'Choose an audio file.'
        : mode === 'live'
          ? 'Your transcript will appear as you speak.'
          : 'Record a note and play it back before transcribing.',
    )
  }
})

form.onchange = () => {
  show('')
  state('idle', '')
}
form.onsubmit = async (event) => {
  event.preventDefault()
  const audio = mode === 'note' ? note : input.files?.[0]
  if (!audio) return
  player.pause()
  show('')
  state('busy', 'Transcribing audio…')
  try {
    done((await asr.transcribe(audio, { language: language.value as Language })).text)
  } catch (error) {
    failed(error)
  }
}

function releaseRecorder() {
  window.clearInterval(timer)
  if (!recorder) return
  recorder.onstop = recorder.onerror = null
  if (recorder.state !== 'inactive') recorder.stop()
  recorder.stream.getTracks().forEach((track) => track.stop())
  recorder = undefined
}

function clearNote() {
  releaseRecorder()
  if (note) {
    player.pause()
    URL.revokeObjectURL(player.src)
    player.removeAttribute('src')
    player.load()
    note = undefined
  }
}

async function toggleNote() {
  if (recorder) {
    state('busy', 'Preparing playback…')
    if (recorder.state !== 'inactive') recorder.stop()
    return
  }
  state('busy', 'Waiting for microphone access…')
  let stream: MediaStream | undefined
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      throw new Error('Recording requires a supported browser and HTTPS or localhost.')
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    recorder.ondataavailable = ({ data }) => {
      if (data.size) chunks.push(data)
    }
    recorder.onerror = () => {
      releaseRecorder()
      failed(new Error('Recording failed. Try again.'))
    }
    recorder.onstop = () => {
      releaseRecorder()
      if (!chunks.length) return failed(new Error('No audio was recorded.'))
      note = new Blob(chunks, { type: chunks[0].type })
      player.src = URL.createObjectURL(note)
      state('idle', 'Play back your note or select Transcribe note.')
    }
    recorder.start()
    state('recording', 'Recording · 0 s')
    const start = performance.now()
    timer = window.setInterval(() => {
      status.textContent = 'Recording · ' + Math.floor((performance.now() - start) / 1000) + ' s'
    }, 1000)
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop())
    releaseRecorder()
    failed(error)
  }
}

mic.onclick = () => (mode === 'live' ? toggleLive() : toggleNote())
cancel.onclick = () => {
  session?.cancel()
  session = undefined
  if (mode === 'note') clearNote()
  show('')
  state('idle', 'Recording discarded.')
}

window.addEventListener('pagehide', (event) => {
  session?.cancel()
  session = undefined
  clearNote()
  if (!event.persisted) asr.dispose()
  else {
    show('')
    state('idle', '')
  }
})

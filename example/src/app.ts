import { createTinyASR, type Language, type LiveSession } from '@attomlab/tinyasr'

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
  state('idle', text ? 'Transcripción lista.' : 'No se detectó voz en el audio.')
}

function failed(error: unknown) {
  session = undefined
  show('')
  const denied = error instanceof DOMException && error.name === 'NotAllowedError'
  state(
    'idle',
    denied
      ? 'Permite el acceso al micrófono en el navegador.'
      : error instanceof Error
        ? error.message
        : 'No se pudo transcribir el audio.',
  )
}

async function toggleLive() {
  try {
    if (session) {
      state('busy', 'Finalizando transcripción…')
      done((await session.stop()).text)
      return
    }
    show('')
    state('busy', 'Preparando el modelo y el micrófono…')
    session = await asr.startLive({
      language: language.value as Language,
      onUpdate: ({ text }) => show(text || 'Escuchando…'),
      onError: failed,
    })
    state('live', 'Micrófono activo. El texto se ajustará mientras hablas.')
    show('Escuchando…')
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
  mic.textContent = active ? 'Detener' : mode === 'live' ? 'Transcribir en vivo' : 'Grabar nota'
  submit.hidden = mode !== 'file' && !preview
  submit.textContent = preview ? 'Transcribir nota' : 'Transcribir archivo'
  submit.disabled = !idle || (!preview && !input.files?.length)
  cancel.hidden = !active && !preview
  cancel.disabled = phase === 'busy'
  result.toggleAttribute('data-live', phase === 'live')
  heading.textContent = phase === 'live' ? 'En vivo · texto provisional' : 'Transcripción'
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
        ? 'Selecciona un archivo de audio.'
        : mode === 'live'
          ? 'Verás el texto mientras hablas.'
          : 'Puedes escuchar la nota antes de transcribirla.',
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
  state('busy', 'Transcribiendo audio…')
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
    state('busy', 'Preparando la nota…')
    if (recorder.state !== 'inactive') recorder.stop()
    return
  }
  state('busy', 'Esperando permiso para usar el micrófono…')
  let stream: MediaStream | undefined
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      throw new Error('Graba desde HTTPS o localhost en un navegador compatible.')
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    recorder.ondataavailable = ({ data }) => {
      if (data.size) chunks.push(data)
    }
    recorder.onerror = () => {
      releaseRecorder()
      failed(new Error('Error de grabación.'))
    }
    recorder.onstop = () => {
      releaseRecorder()
      if (!chunks.length) return failed(new Error('No se grabó audio.'))
      note = new Blob(chunks, { type: chunks[0].type })
      player.src = URL.createObjectURL(note)
      state('idle', 'Escucha tu nota o pulsa Transcribir nota.')
    }
    recorder.start()
    state('recording', 'Grabando · 0 s')
    const start = performance.now()
    timer = window.setInterval(() => {
      status.textContent = 'Grabando · ' + Math.floor((performance.now() - start) / 1000) + ' s'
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
  state('idle', 'Audio descartado.')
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

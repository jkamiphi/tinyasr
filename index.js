import { openMicrophone } from './live.js'
function requireBrowser() {
  if (typeof window === 'undefined' || typeof document === 'undefined')
    throw new Error('TinyASR requiere el navegador. Inicia el reconocimiento en el cliente.')
}

async function decode(blob) {
  if (!(blob instanceof Blob) || !blob.size)
    throw new TypeError('Se requiere un Blob de audio no vacío')
  requireBrowser()
  const ctx = new OfflineAudioContext(1, 1, 16000)
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer())
  // decodeAudioData resamples to the context rate. Mix stereo down to mono.
  const pcm = new Float32Array(audio.length)
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const channel = audio.getChannelData(ch)
    for (let i = 0; i < pcm.length; i++) pcm[i] += channel[i] / audio.numberOfChannels
  }
  return pcm
}

export function createTinyASR({ assetsUrl = '/tinyasr/' } = {}) {
  const controller = new AbortController()
  let live = false
  const asset = (name) => new URL(name, new URL(assetsUrl.replace(/\/?$/, '/'), document.baseURI))
  function normalize(language) {
    const code = language.toLowerCase().split(/[-_]/)[0]
    if (!['es', 'en', 'it', 'pt'].includes(code)) throw new RangeError('Idioma no compatible')
    return code
  }
  let worker,
    closed = false,
    nextId = 0
  const pending = new Map()

  function reset(error) {
    worker?.terminate()
    worker = undefined
    for (const task of pending.values()) task.reject(error)
    pending.clear()
  }

  async function request(type, pcm, language) {
    if (closed) throw new Error('TinyASR cerrado')
    requireBrowser()
    if (!worker) {
      worker = new Worker(asset('worker.js'))
      worker.onerror = (event) => reset(new Error(event.message || 'No se pudo iniciar TinyASR'))
      worker.onmessageerror = () => reset(new Error('Respuesta ilegible de TinyASR'))
      worker.onmessage = ({ data }) => {
        const task = pending.get(data.id)
        if (!task) return
        if (data.error) return reset(new Error(data.error))
        pending.delete(data.id)
        task.resolve(data.result)
      }
    }
    const id = ++nextId
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      try {
        worker.postMessage({ type, id, pcm, language }, pcm ? [pcm.buffer] : [])
      } catch (error) {
        reset(error)
      }
    })
  }

  return {
    async preload() {
      await request('preload')
    },
    async startLive({ language = 'es', onUpdate, onError } = {}) {
      if (closed) throw new Error('TinyASR cerrado')
      if (live) throw new Error('Ya hay una sesión activa')
      live = true
      const release = () => {
        live = false
      }
      try {
        const code = normalize(language)
        requireBrowser()
        return await openMicrophone({
          language: code,
          url: asset('capture.js'),
          request,
          signal: controller.signal,
          onUpdate,
          onError,
          release,
        })
      } catch (error) {
        release()
        throw error
      }
    },
    async transcribe(blob, { language = 'es' } = {}) {
      if (closed) throw new Error('TinyASR cerrado')
      const code = normalize(language)
      if (live) throw new Error('Detén el micrófono antes de transcribir archivos')
      const pcm = await decode(blob)
      if (live) throw new Error('Ya hay una sesión activa')
      return request('file', pcm, code)
    },
    dispose() {
      closed = true
      controller.abort()
      reset(new Error('TinyASR cerrado'))
    },
  }
}

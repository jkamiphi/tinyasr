import { openMicrophone } from './live.js'
function requireBrowser() {
  if (typeof window === 'undefined' || typeof document === 'undefined')
    throw new Error('TinyASR requires a browser. Start recognition on the client.')
}

async function decode(blob) {
  if (!(blob instanceof Blob) || !blob.size) throw new TypeError('Provide a nonempty audio Blob.')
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
    if (!['es', 'en', 'it', 'pt'].includes(code)) throw new RangeError('Unsupported language.')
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
    if (closed) throw new Error('This TinyASR instance has been disposed.')
    requireBrowser()
    if (!worker) {
      worker = new Worker(asset('worker.js'))
      worker.onerror = (event) =>
        reset(new Error(event.message || 'Could not start the TinyASR worker.'))
      worker.onmessageerror = () => reset(new Error('Could not read the TinyASR worker response.'))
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
      if (closed) throw new Error('This TinyASR instance has been disposed.')
      if (live) throw new Error('A live session is already active.')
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
      if (closed) throw new Error('This TinyASR instance has been disposed.')
      const code = normalize(language)
      if (live) throw new Error('Stop the live session before transcribing a file.')
      const pcm = await decode(blob)
      if (live) throw new Error('A live session is already active.')
      return request('file', pcm, code)
    },
    dispose() {
      closed = true
      controller.abort()
      reset(new Error('This TinyASR instance has been disposed.'))
    },
  }
}

async function decode(blob) {
  if (!(blob instanceof Blob) || !blob.size) throw new TypeError('Se requiere un Blob de audio no vacío')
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
  let worker, closed = false, nextId = 0
  const pending = new Map()

  function reset(error) {
    worker?.terminate()
    worker = undefined
    for (const task of pending.values()) task.reject(error)
    pending.clear()
  }

  function request(pcm, language) {
    if (closed) throw new Error('TinyASR cerrado')
    if (!worker) {
      const base = new URL(assetsUrl.replace(/\/?$/, '/'), document.baseURI)
      worker = new Worker(new URL('worker.js', base))
      worker.onerror = event => reset(new Error(event.message || 'No se pudo iniciar TinyASR'))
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
        worker.postMessage({ id, pcm, language }, pcm ? [pcm.buffer] : [])
      } catch (error) {
        reset(error)
      }
    })
  }

  return {
    async preload() { await request() },
    async transcribe(blob, { language = 'es' } = {}) {
      if (closed) throw new Error('TinyASR cerrado')
      const code = language.toLowerCase().split(/[-_]/)[0]
      if (!['es', 'en', 'it', 'pt'].includes(code)) throw new RangeError('Idioma no compatible')
      return request(await decode(blob), code)
    },
    dispose() {
      closed = true
      reset(new Error('TinyASR cerrado'))
    }
  }
}

export function transcript(language) {
  const committed = []
  let partial = []
  return (events, final = false) => {
    for (const event of events) {
      if (event.type === 'partial') {
        partial = [...event.open, ...event.tail]
      } else if (event.type === 'commit' || event.type === 'replace') {
        if (event.type === 'replace') committed.length = 0
        committed.push(...event.words)
        partial = []
      }
    }
    const words = [...committed, ...partial]
    const text = words
      .map((word, i) => (i && !word.join ? ' ' : '') + word.text)
      .join('')
      .trim()
    return { language, words, text, final }
  }
}

export async function openMicrophone({
  url,
  language,
  request,
  signal,
  onUpdate,
  onError,
  release,
}) {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    throw new Error('Microphone capture requires AudioWorklet and HTTPS or localhost.')
  }

  const context = new AudioContext({ sampleRate: 16000 })
  const update = transcript(language)
  let stream, node, source, stopping
  let started = false
  let closed = false
  let pending = 0

  function close() {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', close)
    stream?.getTracks().forEach((track) => track.stop())
    source?.disconnect()
    node?.disconnect()
    node?.port.close()
    void context.close()
    release()
  }

  function cancel() {
    if (closed) return
    close()
    if (started) void request('cancel').catch(() => {}) // A terminated worker already freed the session.
  }

  function fail(error) {
    if (closed) return
    cancel()
    onError?.(error)
  }

  async function push(pcm) {
    if (closed) return
    // Avoid buffering unbounded audio on devices slower than real time.
    if (pending >= 125) return fail(new Error('This device cannot process audio in real time.'))
    pending++
    try {
      const events = await request('push', pcm)
      if (!closed && events.length) onUpdate?.(update(events))
    } catch (error) {
      fail(error)
    } finally {
      pending--
    }
  }

  signal.addEventListener('abort', close, { once: true })
  try {
    await Promise.all([context.resume(), context.audioWorklet.addModule(url), request('preload')])
    signal.throwIfAborted()
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (signal.aborted) {
      stream.getTracks().forEach((track) => track.stop())
      signal.throwIfAborted()
    }
    source = context.createMediaStreamSource(stream)
    node = new AudioWorkletNode(context, 'tinyasr-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
    })
    await request('start', undefined, language)
    signal.throwIfAborted()
    started = true
    stream.getAudioTracks()[0].onended = () => fail(new Error('Microphone disconnected.'))
    node.onprocessorerror = () => fail(new Error('Audio capture failed.'))
    node.port.onmessage = ({ data }) => {
      if (data) void push(data)
    }
    source.connect(node)
    node.connect(context.destination)
  } catch (error) {
    cancel()
    throw error
  }

  async function finish() {
    if (closed) throw new Error('This session is closed.')
    try {
      source.disconnect()
      stream.getTracks().forEach((track) => track.stop())
      // The acknowledgement follows all buffered audio on the same port.
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('Timed out while processing the last audio samples.')),
          2000,
        )
        node.port.onmessage = ({ data }) => {
          if (data) return void push(data)
          clearTimeout(timeout)
          resolve()
        }
        node.port.postMessage('flush')
      })
      if (closed) throw new Error('This session is closed.')
      const events = await request('finish')
      if (closed) throw new Error('This session is closed.')
      return update(events, true)
    } catch (error) {
      cancel()
      throw error
    } finally {
      close()
    }
  }

  return { stop: () => (stopping ??= finish()), cancel }
}

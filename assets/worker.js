// Adapted from TinyASR web/index.html. One single-threaded instance per worker.
let wasm, model

async function load(name) {
  const response = await fetch(name)
  if (!response.ok) throw new Error(name + ': HTTP ' + response.status)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 31 || bytes[1] !== 139) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function stringAt(ptr) {
  const bytes = new Uint8Array(wasm.memory.buffer)
  const end = bytes.indexOf(0, ptr)
  if (end < 0) throw new Error('Invalid TinyASR response.')
  return new TextDecoder().decode(bytes.subarray(ptr, end))
}

function withBytes(bytes, use) {
  const ptr = wasm.tinyasr_alloc(bytes.byteLength)
  try {
    new Uint8Array(wasm.memory.buffer, ptr, bytes.byteLength).set(bytes)
    return use(ptr, bytes.byteLength)
  } finally {
    wasm.tinyasr_dealloc(ptr, bytes.byteLength)
  }
}

function create(make) {
  return withBytes(new Uint8Array(512), (err, size) => {
    const handle = make(err, size)
    if (!handle) throw new Error(stringAt(err) || 'TinyASR initialization failed.')
    return handle
  })
}

async function engine() {
  const optimized = await load('tinyasr-relaxed.wasm').catch(() => null)
  if (optimized && WebAssembly.validate(optimized)) return optimized
  return load('tinyasr.wasm')
}

async function init() {
  const [binary, asr, vad] = await Promise.all([
    engine(),
    load('en-es-it-pt.tzf.gz'),
    load('silero_vad.onnx.gz'),
  ])
  const { instance } = await WebAssembly.instantiate(binary, {
    env: { now: () => performance.now() / 1000 },
  })
  wasm = instance.exports
  model = withBytes(asr, (a, n) =>
    withBytes(vad, (v, m) => create((err, len) => wasm.tinyasr_load(a, n, v, m, err, len))),
  )
}

function recognize(samples, language) {
  // Give the speech detector a quiet lead-in and tail for tightly cut clips.
  const lead = 6400
  const pcm = new Float32Array(lead + samples.length + 8000)
  pcm.set(samples, lead)
  const toSourceTime = (t) =>
    Math.max(0, Math.min(samples.length, Math.round(t * 16000) - lead)) / 16000
  const lang = new TextEncoder().encode(language + '\0')
  const file = withBytes(lang, (p) =>
    create((err, n) => wasm.tinyasr_file_new(model, p, 4, err, n)),
  )
  const words = []
  function drain() {
    let p
    while ((p = wasm.tinyasr_file_next(file))) words.push(...JSON.parse(stringAt(p)))
  }
  try {
    for (let i = 0; i < pcm.length; i += 80000) {
      const chunk = pcm.subarray(i, i + 80000)
      withBytes(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength), (p) =>
        wasm.tinyasr_file_push(file, p, chunk.length),
      )
      drain()
    }
    wasm.tinyasr_file_finish(file)
    drain()
    for (const word of words) {
      word.start = toSourceTime(word.start)
      word.end = toSourceTime(word.end)
    }
    const text = words
      .map((w, i) => (i && !w.join ? ' ' : '') + w.text)
      .join('')
      .trim()
    return { text, words, language }
  } finally {
    wasm.tinyasr_file_free(file)
  }
}

let session = 0
let ready

function endSession() {
  if (session) wasm.tinyasr_session_free(session)
  session = 0
}

function run({ type, pcm, language }) {
  switch (type) {
    case 'preload':
      return
    case 'file':
      return recognize(pcm, language)
    case 'start': {
      endSession()
      const lang = new TextEncoder().encode(language + '\0')
      session = withBytes(lang, (p) =>
        create((err, n) => wasm.tinyasr_session_new(model, p, wasm.tinyasr_clock(), 1, 0, err, n)),
      )
      return
    }
    case 'push':
      if (!session) throw new Error('No live session is active.')
      return withBytes(new Uint8Array(pcm.buffer), (p) =>
        JSON.parse(stringAt(wasm.tinyasr_session_push(session, p, pcm.length))),
      )
    case 'finish':
      if (!session) throw new Error('No live session is active.')
      try {
        return JSON.parse(stringAt(wasm.tinyasr_session_finish(session)))
      } finally {
        endSession()
      }
    case 'cancel':
      return endSession()
    default:
      throw new Error('Unknown worker operation.')
  }
}

self.onmessage = async ({ data }) => {
  try {
    await (ready ??= init())
    self.postMessage({ id: data.id, result: run(data) })
  } catch (error) {
    self.postMessage({ id: data.id, error: error.message })
  }
}

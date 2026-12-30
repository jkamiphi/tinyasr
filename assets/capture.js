// The AudioContext supplies 16 kHz mono. Send 40 ms at a time.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Float32Array(640)
    this.offset = 0
    this.port.onmessage = () => {
      if (this.offset) this.port.postMessage(this.buffer.slice(0, this.offset))
      this.port.postMessage(null)
      this.done = true
    }
  }

  process([input]) {
    if (this.done) return false
    const channel = input[0]
    if (!channel) return true
    for (let i = 0; i < channel.length; i++) {
      this.buffer[this.offset++] = channel[i]
      if (this.offset === this.buffer.length) {
        this.port.postMessage(this.buffer)
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor('tinyasr-capture', Capture)

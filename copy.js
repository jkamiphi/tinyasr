#!/usr/bin/env node
import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'

const dest = resolve(process.argv[2] || 'public/tinyasr')
await cp(new URL('./assets/', import.meta.url), dest, { recursive: true })
for (const file of ['LICENSE', 'LICENSE.silero', 'NOTICE']) {
  await cp(new URL(file, import.meta.url), resolve(dest, file))
}
console.log('TinyASR assets copied to', dest)

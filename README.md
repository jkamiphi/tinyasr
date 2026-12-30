# @jkamiphi/tinyasr

SDK de AttomLab para transcribir notas de voz en el navegador. Ejecuta TinyASR en un Web Worker y devuelve texto y tiempos por palabra. El audio permanece en el dispositivo. Incluye WebAssembly, Silero VAD y un modelo para español, inglés, italiano y portugués.

## Instalación

En la raíz de tu aplicación, instala el SDK y copia el modelo, los módulos WebAssembly, el worker y las licencias al directorio público.

```sh
pnpm add @jkamiphi/tinyasr
pnpm exec tinyasr-assets
```

Con npm usa `npm install @jkamiphi/tinyasr` y `npx tinyasr-assets`. El paquete incluye unos 33 MiB de recursos. La instalación no modifica el directorio público automáticamente.

El comando escribe en `public/tinyasr/` y reemplaza los archivos del mismo nombre. Para otro directorio usa, por ejemplo, `pnpm exec tinyasr-assets static/tinyasr`. Sirve esa carpeta en `/tinyasr/` o ajusta `assetsUrl`. Mantén juntos los recursos de la misma versión. En CI ejecuta la copia después de instalar las dependencias y antes de compilar.

## Astro y JavaScript

En Astro, usa este código dentro de un `<script>` de la página, con un `<input type="file" accept="audio/*" />` en el HTML. El bloque de servidor entre delimitadores `---` no tiene acceso al audio del navegador. No necesitas instalar React.

```js
import { createTinyASR } from '@jkamiphi/tinyasr'

const asr = createTinyASR()
const input = document.querySelector('input[type=file]')

input.addEventListener('change', async () => {
  const file = input.files[0]
  if (!file) return
  try {
    const { text, words } = await asr.transcribe(file, { language: 'es' })
    console.log(text, words)
  } catch (error) {
    console.error(error)
  }
})
```

También puedes pasar el Blob completo de MediaRecorder. Reutiliza la instancia para varias notas y llama a `asr.dispose()` al finalizar. Si tu aplicación Vite se publica bajo una subruta, configura `assetsUrl: import.meta.env.BASE_URL + 'tinyasr/'`.

## React y Next.js

Para React 18 o superior, importa el hook opcional desde `@jkamiphi/tinyasr/react`. Este componente funciona en React con Vite y en Next.js. En App Router conserva `'use client'` al inicio del archivo y renderiza `<Transcriptor />` desde tu página. En Pages Router y Vite puedes omitir la directiva.

```tsx
'use client'

import { useState } from 'react'
import { useTinyASR } from '@jkamiphi/tinyasr/react'

export default function Transcriptor() {
  const asr = useTinyASR()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <div>
      <input
        type="file"
        accept="audio/*"
        disabled={!asr || busy}
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0]
          if (!file || !asr) return
          event.currentTarget.value = ''
          setBusy(true)
          try {
            const result = await asr.transcribe(file, { language: 'es' })
            setText(result.text || 'No se detectó voz.')
          } catch (error) {
            setText(error instanceof Error ? error.message : 'Error al transcribir.')
          } finally {
            setBusy(false)
          }
        }}
      />
      <output>{busy ? 'Transcribiendo…' : text}</output>
    </div>
  )
}
```

El hook devuelve `null` durante el renderizado en servidor y hasta que se monta el componente. Después devuelve la instancia con `transcribe`, `preload` y `startLive`. Al desmontar o cambiar `assetsUrl`, el hook cancela la sesión y libera el worker. Para conservar el modelo entre páginas, monta el hook en un componente que permanezca activo durante la navegación.

Los tres entornos usan `public/tinyasr/` por defecto. Ejecuta `pnpm exec tinyasr-assets` antes de iniciar el servidor de desarrollo o compilar. Si Next.js usa `basePath: '/app'`, configura `useTinyASR({ assetsUrl: '/app/tinyasr/' })`. En Vite puedes usar `useTinyASR({ assetsUrl: import.meta.env.BASE_URL + 'tinyasr/' })`. El reconocimiento se ejecuta en el navegador, fuera de Server Actions y rutas API.

## Micrófono en vivo

Inicia la sesión desde un clic del usuario en HTTPS o localhost. El navegador debe admitir AudioWorklet y captura de micrófono. Cada actualización contiene el texto completo hasta ese momento. Sustituye el borrador anterior para evitar palabras duplicadas.

```js
import { createTinyASR } from '@jkamiphi/tinyasr'

const asr = createTinyASR()
const session = await asr.startLive({
  language: 'es',
  onUpdate: ({ text }) => console.log('Provisional', text),
  onError: (error) => console.error(error),
})

// Al pulsar Detener
const result = await session.stop()
console.log(result.text, result.words)
```

Usa `session.cancel()` para descartar el audio. Solo se admite una sesión activa por instancia. Capturar con MediaRecorder y pasar después el Blob a `transcribe` permite escuchar la nota antes del reconocimiento. El repositorio incluye una aplicación Astro en `example/` con los dos flujos y la selección de archivos.

## API

- `createTinyASR({ assetsUrl })` usa /tinyasr/ por defecto. Sirve el worker desde el mismo origen y permite worker-src 'self' y WebAssembly en tu CSP.
- `await asr.preload()` carga opcionalmente el motor antes de la primera nota. La primera carga descarga unos 33 MiB. Las siguientes notas reutilizan el modelo en memoria. Sin garantía de caché offline.
- `await asr.transcribe(blob, { language: 'es-PA' })` devuelve text, language y words con text, start y end en segundos desde el inicio original. Acepta es, en, it y pt y variantes regionales. Por defecto es. El silencio devuelve texto vacío. Los errores de decodificación, descarga o ejecución rechazan la promesa.
- `asr.dispose()` libera el worker y cancela las solicitudes pendientes. Para volver a usarlo crea otra instancia.

Pensado para notas cortas. El navegador debe admitir WebAssembly SIMD, Web Workers, DecompressionStream y el códec de la grabación mediante decodeAudioData. Verifica MP4 en Safari y WebM en Android antes de desplegar.

## Desarrollo

Con Node.js 24, ejecuta `npm ci` y `npm --prefix example ci`. Usa `npm run format` para aplicar Prettier y `npm run check` para verificar ESLint, formato, pruebas, compilación y tipos. El paquete no requiere dependencias npm en producción.

## Pruebas

Con Chrome instalado y Astro en marcha, ejecuta `node test/microphone.js /ruta/voz.wav http://127.0.0.1:4322/` con la URL local que indique Astro y un WAV de voz clara en español. La prueba usa un micrófono simulado y verifica los tres modos.

Ejecuta `npm test` para validar entradas y cierre. Para probar el motor real, ejecuta `python3 -m http.server 8090 --bind 127.0.0.1` desde la raíz del repositorio y abre http://localhost:8090/test/browser.html. Selecciona una nota hablada y verifica palabras y tiempos. Prueba también un archivo de silencio. En la pestaña de red solo deberían aparecer descargas locales.

## Licencias

Este SDK adapta [TinyASR](https://github.com/dkaraush/tinyasr) y distribuye el motor y el modelo bajo Apache-2.0. [Silero VAD](https://github.com/snakers4/silero-vad) usa la licencia MIT. Conserva `LICENSE`, `LICENSE.silero` y `NOTICE` junto a los recursos al desplegar.

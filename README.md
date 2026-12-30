# @attomlab/tinyasr

SDK de AttomLab para transcribir notas de voz en el navegador. Ejecuta TinyASR en un Web Worker y devuelve texto y tiempos por palabra. El audio permanece en el dispositivo. Incluye WebAssembly, Silero VAD y un modelo para español, inglés, italiano y portugués.

## Instalación local

Desde la raíz del repositorio, ejecuta `npm pack`. En la aplicación que usará el SDK, instala el paquete y copia los recursos a la carpeta pública.

```sh
npm install ~/workspace/attomlab-tinyasr/attomlab-tinyasr-0.1.0.tgz
npx tinyasr-assets
```

El comando copia los archivos a `public/tinyasr/`. Para otro directorio usa, por ejemplo, `npx tinyasr-assets static/tinyasr`. Repite la copia tras actualizar el paquete. En CI incluye el archivo .tgz en el proyecto consumidor y copia los recursos antes de compilar.

## Uso

```js
import { createTinyASR } from '@attomlab/tinyasr'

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

## API

- `createTinyASR({ assetsUrl })` usa /tinyasr/ por defecto. Sirve el worker desde el mismo origen y permite worker-src 'self' y WebAssembly en tu CSP.
- `await asr.preload()` carga opcionalmente el motor antes de la primera nota. La primera carga descarga unos 33 MiB. Las siguientes notas reutilizan el modelo en memoria. Sin garantía de caché offline.
- `await asr.transcribe(blob, { language: 'es-PA' })` devuelve text, language y words con text, start y end en segundos desde el inicio original. Acepta es, en, it y pt y variantes regionales. Por defecto es. El silencio devuelve texto vacío. Los errores de decodificación, descarga o ejecución rechazan la promesa.
- `asr.dispose()` libera el worker y cancela las solicitudes pendientes. Para volver a usarlo crea otra instancia.

Pensado para notas cortas. El navegador debe admitir WebAssembly SIMD, Web Workers, DecompressionStream y el códec de la grabación mediante decodeAudioData. Verifica MP4 en Safari y WebM en Android antes de desplegar.

## Pruebas

Ejecuta `npm test` para validar entradas y cierre. Para probar el motor real, ejecuta `python3 -m http.server 8090 --bind 127.0.0.1` desde la raíz del repositorio y abre http://localhost:8090/test/browser.html. Selecciona una nota hablada y verifica palabras y tiempos. Prueba también un archivo de silencio. En la pestaña de red solo deberían aparecer descargas locales.

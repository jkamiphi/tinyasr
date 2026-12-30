# TinyASR con Astro

Desde esta carpeta, con Node.js 24 y npm, ejecuta

```sh
npm ci
npm run dev
```

Abre la dirección local de Astro y selecciona el idioma. Para usar el micrófono, concede el permiso desde localhost o HTTPS.

- **En vivo** muestra texto provisional mientras hablas. Pulsa **Detener** para obtener la versión final.
- **Nota de voz** graba sin transcribir. Pulsa **Detener**, escucha el audio y pulsa **Transcribir nota** o **Descartar**.
- **Archivo** acepta audio que tu navegador pueda decodificar, por ejemplo WAV en Chrome.

El ejemplo usa el paquete local mediante `file:..`. Los scripts predev y prebuild copian los recursos a public/tinyasr. Reinicia el servidor si cambias el worker. El modelo se carga desde el servidor local y el audio permanece en el navegador.

Para probar la versión estática, ejecuta `npm run build` y después `npm run preview`.

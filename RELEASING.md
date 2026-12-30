# Publicar @jkamiphi/tinyasr

Usa Node.js 24 y npm desde la raíz. El ejemplo Astro es privado y se instala por separado.

## Preparación

1. Comprueba que tienes permisos para publicar en el ámbito `@jkamiphi` de npm. Si pertenece a una organización, necesitas acceso de publicación en ella. Para publicar con una cuenta personal del mismo nombre, inicia sesión como `jkamiphi`. Activa la verificación en dos pasos.
2. Revisa la versión en `package.json`. Para la primera publicación se propone `0.2.0`. En las siguientes, elige una versión nueva según los cambios y actualiza ambos archivos de bloqueo. npm no permite reutilizar una versión publicada.
3. Si ya hay un repositorio público, añade su URL real en `repository` y los enlaces de soporte en `homepage` y `bugs`. Revisa `NOTICE` y las licencias si cambias los modelos o el motor.
4. Ejecuta los controles y revisa la lista de archivos. La simulación no sube el paquete ni comprueba tus permisos de escritura.

```sh
npm ci
npm --prefix example ci
npm publish --dry-run
npm pack
```

El script `prepublishOnly` ejecuta `npm run check`, incluida la comprobación del contenido del paquete. Para probar el archivo antes de publicar, en una aplicación de prueba ejecuta `pnpm add /ruta/jkamiphi-tinyasr-0.2.0.tgz` y `pnpm exec tinyasr-assets`. Ajusta la versión del archivo si corresponde. Prueba la transcripción en navegador según el README.

## Publicación manual

Con los cambios revisados y guardados en Git, ejecuta los siguientes comandos desde la raíz. El último publica la versión para todo el mundo. Completa el inicio de sesión y la verificación que solicite npm. Nunca guardes credenciales en el repositorio.

```sh
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
npm publish --access public
```

Verifica con `npm view @jkamiphi/tinyasr version dist.integrity` y prueba `pnpm add @jkamiphi/tinyasr` en otra aplicación limpia. Etiqueta en Git el commit publicado con la versión correspondiente.

[Guía oficial de npm para paquetes públicos con ámbito](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/)

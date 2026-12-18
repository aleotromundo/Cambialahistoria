# Registro de personalizaciones protegidas

Este registro enumera las decisiones y funciones propias de Tormenta Perdida que deben sobrevivir a cada actualización de `marginsystems/the-lost-storm`. No es una lista para sobrescribir archivos completos: al sincronizar, comparar cada cambio del original con estas protecciones y resolver las diferencias en una rama aparte.

## Identidad, idioma y portada

- El nombre visible del juego es siempre **Tormenta Perdida**, no «The Lost Storm» ni «La Tormenta Perdida». Revisar el título del navegador, la portada, la pantalla de juego y `site.webmanifest`.
- La interfaz y todo el texto visible deben quedar en español. `src/locale/load-locale.ts` inicia en `es` y la selección de idioma está desactivada deliberadamente. Traducir cualquier texto nuevo que se incorpore.
- La portada conserva su diseño personalizado, el fondo abstracto y **un solo botón de acción en el título**: «Jugar ya». No reemplazarla por la portada del original sin revisar el diseño y los textos.
- El marcador de personas conectadas de la portada se alimenta de Supabase mediante `src/presence/online.ts` y `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. Conservar el marcador, su estado visual incluso cuando indica cero y la conexión pública; nunca incluir una clave secreta.
- Los enlaces de invitación se generan con el origen de la página actual (`window.location.origin`). No fijarlos al dominio del original; tienen que invitar a la instancia personalizada que se está usando.

Referencias de implementación: `index.html`, `play/index.html`, `src/landing/`, `src/presence/`, `src/party/invite-link.ts`, `src/render/overlays.ts`, `src/locale/load-locale.ts`.

Commits de referencia: `db366573`, `5088baf8`, `e24cd044`, `d1faca3a`, `2c1135c0`, `11b83e82`, `86d6e635`.

## Refugio, Satanás y Maljut

- Satanás permanece animado sobre la fogata del Refugio, con el modelo, las texturas, la escala, el color y los clips personalizados. No sustituirlo por una pose estática ni eliminarlo al rehacer el Refugio.
- La entrada de Maljut permanece en el Refugio y conduce a `portal_world`. Se conservan el agujero/portal, la salida, el orden de los hallazgos, los diálogos, el combate del Heraldo, el ambiente y la música.
- Se conservan los personajes y acompañantes propios de Maljut —el Loco, el Mago y el lobo—, sus modelos, animaciones, diálogos, miradas, movimiento y pruebas de renderizado.
- La linterna se conserva en `x=33.8, z=11.8`. No usar la posición del original `x=30.9, z=10.2`, que queda junto a la entrada de Maljut (`x=31.3, z=10`).
- Antes de aceptar nueva decoración, caminos, edificios, luces o salidas en el Refugio, comprobar que no cubran a Satanás, bloqueen el paso ni tapen o desplacen la entrada. Si una ubicación importante choca, detener la actualización y consultar al usuario.

Referencias de implementación y pruebas: `data/zones/hideout.json`, `data/zones/portal_world.json`, `data/world.json`, `data/props.json`, `data/rigs.json`, `src/render/zone-animated-prop.ts`, `src/render/maljut-*.ts`, `src/render/maljut-*.test.ts`, `sim/world/portal.test.ts`, `sim/world/zones.hideout.test.ts`, `sim/content/audio.maljut.test.ts`.

Commits de referencia: `b7e9afcc`, `7cb33bf7`, `9cbc807f`, `9cbc807f`, `18dd12a6`, `9d331f50`, `f1867a4a`, `f1f33049`, `3cde7561`, `e272859f`, `3e0a697a`, `b3413427`, `487cc155`.

## Mochila, objetos y comercio

- La mochila personalizada puede ampliarse al recibir objetos; no imponer un límite nuevo ni truncar una partida cuyo inventario guardado tenga más espacios.
- La lectura de partidas conserva todos los objetos existentes, incluidos equipo que ya no cabe, alijo, satchel y objetos derramados. Nunca descartar objetos silenciosamente durante una migración.
- Se conserva la venta de varios objetos en una sola acción (`sell_many`).
- Se pueden sumar mejoras del original —búsqueda, filtros, orden y arrastre entre mochila y alijo— siempre que no reduzcan la mochila, no rompan la venta múltiple y no cambien de forma incompatible el guardado. Probar también el traslado desde el alijo y la satchel a la mochila ampliable.

Referencias de implementación y pruebas: `sim/save.ts`, `sim/stacks.ts`, `sim/world/character.ts`, `sim/world/create.ts`, `sim/world/shared-stash.ts`, `sim/world/trade.ts`, `sim/world/trade.bulk.test.ts`, `sim/world/trade.test.ts`, `src/hud/inventory-panel.ts`.

Commit de referencia de la mochila y la venta múltiple: `b7a418dc`.

## Otras personalizaciones que no se deben perder

- El traspaso/restauración de partidas mediante códigos hexadecimales del menú de pausa: `src/save-transfer.ts`, `src/hud/save-code-chat.ts`, `src/hud/pause-menu.ts`.
- El fondo de portada y su transición de sintonización: `src/landing/` y los recursos de portada asociados.
- El pack local de audio y la música de Maljut: `data/audio.json`, `sim/content/audio.ts`, `src/audio/`, `public/audio/local/` y sus pruebas.
- Los modelos, clips, rigs y pruebas propios de los personajes; verificar licencias y rutas antes de mover o reemplazar recursos.

## Procedimiento de sincronización

1. Actualizar desde el repositorio original únicamente en una rama de sincronización; nunca reemplazar archivos ni forzar un push sobre `main`.
2. Revisar primero los cambios que afecten guardado, inventario, idioma, enlaces, portada, Refugio, Maljut, personajes o ubicación de objetos.
3. Mantener las personalizaciones anteriores y combinar mejoras compatibles. No resolver conflictos eligiendo automáticamente «ours» o «theirs» para carpetas completas.
4. Si el original cambia el formato de partidas, la capacidad o recuperación de objetos, elimina/reubica contenido de Maljut, cambia el nombre o desplaza un objeto personalizado, detenerse y consultar antes de decidir.
5. Ejecutar las comprobaciones y pruebas de las funciones afectadas. Revisar la portada en español y comprobar en juego la entrada a Maljut, Satanás, personajes, guardado de objetos, mochila ampliada y venta múltiple.
6. Integrar mediante un pull request revisable. Si algo queda mal, cerrar el PR antes de integrarlo o revertir el PR después; no modificar la historia publicada a la fuerza.

## Trabajo local pendiente de integrar

Al comenzar esta sincronización hay cambios de audio sin commit en `data/audio.json`, `sim/content/audio.maljut.test.ts`, `sim/content/audio.ts`, `src/audio/ambience.ts`, `src/audio/system.test.ts`, `src/audio/system.ts` y el nuevo `src/audio/ambience.offset.test.ts`. Siguen preservados en el checkout original y se deben trasladar y probar antes de cerrar la sincronización.

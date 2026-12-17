# Registro de personalizaciones de Cambialahistoria

Este registro identifica las partes propias que hay que revisar antes de integrar cambios del repositorio original. No se debe reemplazar una personalización solo porque haya un archivo nuevo con el mismo nombre: comparar el comportamiento y ejecutar las pruebas indicadas.

## Marca, portada e idioma

- El nombre público es **Tormenta Perdida** y el dominio canónico es `https://cambialahistoria.vercel.app/`. La configuración común está en `tools/site/head.ts`; también se refleja en las páginas estáticas y en `public/site.webmanifest`.
- La portada del juego conserva un único botón principal para entrar. Los enlaces sociales y de ayuda siguen abajo en `play/index.html`.
- El contador de personas jugando en la portada web usa Supabase cuando se configuran `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`; la integración está en `src/landing/main.ts` y `src/presence/online.ts`.
- El español es el idioma de respaldo. La selección de idioma está en `src/locale/load-locale.ts` y las traducciones en `data/locales/es.json`. Los textos estáticos de la portada conservan sus claves fuente para que el selector de idioma pueda traducirlos.

## Maljut, Satán y personajes

- Maljut y su acceso están definidos como contenido del juego, principalmente en `data/zones/portal_world.json`, `data/zones/hideout.json` y `data/world.json`.
- Los acompañantes Loco, Mago y Satán tienen rigs y animaciones propios. Sus archivos y licencias están registrados en `ASSETS.md`; los modelos creados para Cambialahistoria están bajo MIT.
- Las líneas y ajustes de animación de Maljut viven en `src/render/maljut-loco-lines.ts`, `src/render/maljut-mago-lines.ts`, `src/render/maljut-satan-lines.ts` y `src/render/actors-tuning.ts`.
- Al integrar modelos o cambios de render, conservar las pruebas de `src/render/maljut-companions.test.ts`, `src/render/maljut-rigged-actor.test.ts`, `src/render/maljut-rigged-actor.arms.test.ts` y `src/render/maljut-extra-bones.test.ts`.

## Mochila y comerciante

- La mochila puede crecer al recibir objetos y una partida conserva su tamaño ampliado al guardarse y cargarse; el alijo mantiene su propio límite. La prueba de guardado está en `sim/save.test.ts`.
- La venta múltiple conserva la selección por identidad de objeto aunque se reordene la mochila, y protege los objetos de historia. La lógica y la interfaz se comprueban en `sim/world/trade.bulk.test.ts`, `src/hud/trade-actions.test.ts` y `src/hud/sale-offer.test.ts`.
- La compra de objetos de portal también respeta la mochila ampliable; `sim/world/portal.test.ts` cubre esa interacción y el viaje de ida y vuelta al refugio.

## Actualizaciones

- El aviso de actualización del juego informa cuando el servidor anuncia una publicación nueva. El jugador puede recargar ahora o después; antes de recargar se intenta sincronizar el guardado. Su lógica está en `src/hud/update-notice.ts`.
- Ese aviso no descarga ni fusiona código de GitHub y no resuelve conflictos de archivos. La actualización del repositorio se hace en una rama separada, se revisan los conflictos y se prueban las personalizaciones antes de publicar.
- La confirmación de recarga es dentro del juego. No hay aprobación de actualizaciones por Gmail configurada.

## Pruebas de regresión prioritarias

- `src/render/maljut-companions.test.ts`
- `sim/world/portal.test.ts`
- `sim/save.test.ts`
- `sim/world/trade.bulk.test.ts`
- `src/hud/trade-actions.test.ts`
- `src/hud/sale-offer.test.ts`
- `src/hud/update-notice.test.ts`
- `test/rules.test.ts`

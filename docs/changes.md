# Registro de cambios

## 2026-12-10 — Héroes integrados al fondo ambiental

Los héroes de la portada ahora se sirven como recortes PNG transparentes, sin las rocas, el suelo ni la sombra del escenario anterior. Se conserva el selector Hombre/Mujer y ambos personajes se integran directamente sobre el fondo de tormenta actual.

Los recortes tienen ahora un movimiento idle continuo y sutil: una respiración, un balanceo lateral y una rotación 3D mínima hacia cada lado, sin mostrar la espalda. El movimiento respeta `prefers-reduced-motion`.

La pantalla inicial mantiene el fondo ambiental durante la carga y lo desvanece de forma gradual al entrar al juego, en lugar de cambiarlo de golpe.

## 2026-12-10 — Fondo ambiental y llamada a la acción

Se incorporó un fondo ambiental original generado con inteligencia artificial, con tormenta, niebla y una paleta azul, turquesa, violeta y ámbar. La portada pública conserva encima el personaje 3D animado original y su selector Hombre/Mujer; la pantalla inicial del juego usa únicamente el fondo ambiental, sin duplicar personajes sobre la escena 3D.

El botón principal ahora dice `Jugar ya`, es más grande y conserva el enlace al juego. El acceso a Discord, incluido el icono del pie de página, quedó oculto con `hidden` para poder reactivarlo más adelante sin eliminar su integración.

La portada mantiene un encuadre responsive para escritorio, tablet y móvil. El fondo se sirve como WebP optimizado (`public/title-ambient-ai.webp`).

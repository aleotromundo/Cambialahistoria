# Audio del juego

Este directorio contiene el paquete redistribuible usado por las builds locales y standalone. `manifest.json` asigna los identificadores de `data/audio.json` a los archivos bajo `assets/`; no incluye grabaciones privadas de producción del juego original.

## Fuentes y licencias

- Los efectos de interfaz, impactos, equipo y ciencia ficción seleccionados de [Kenney](https://kenney.nl/assets) son CC0: [Interface Sounds](https://kenney.nl/assets/interface-sounds), [Impact Sounds](https://kenney.nl/assets/impact-sounds), [RPG Audio](https://kenney.nl/assets/rpg-audio) y [Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds). La atribución a Kenney es opcional.
- Se seleccionaron impactos de fuego, rayo, viento y agua de [150 Combat Sound Effects](https://opengameart.org/content/150-combat-sound-effects), CC0 1.0. El desglose de fuentes originales y licencias acompaña a las muestras en [LICENSES.txt](./assets/opengameart/combat/LICENSES.txt).
- [80 CC0 Creature SFX](https://opengameart.org/content/80-cc0-creature-sfx), de rubberduck, aporta gruñidos, rugidos, heridas y sonidos de criaturas; CC0.
- [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx), de rubberduck; CC0. Se usan sonidos de hechizos y criaturas.
- [75 CC0 Breaking/Falling/Hit SFX](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), de rubberduck; CC0. Se usan impactos de roca y metal.
- [Insect Sounds](https://opengameart.org/content/insect-sounds), de fvcalderan; CC0. Se usa para las avispas.
- [Their Coming](https://opengameart.org/content/their-coming-generic-horn-sound), de StumpyStrust; CC0. Se usa para las llamadas de cuerno lejanas.
- [Fire Crackling](https://opengameart.org/content/fire-crackling), de AntumDeluge; CC0.
- [Campfire sound ambience](https://commons.wikimedia.org/wiki/File:Campfire_sound_ambience.ogg), de Glaneur de sons; CC BY 3.0. La atribución y los cambios se detallan en [licenses/CC-BY-3.0.txt](../../licenses/CC-BY-3.0.txt).
- [Dark Rainy Night](https://opengameart.org/content/rain-and-thunders), de kindland; CC0.
- [Loopable Dungeon Ambience](https://opengameart.org/content/loopable-dungeon-ambience), de JaggedStone; CC0.
- [Dark Ambience](https://opengameart.org/content/dark-ambience), música en loop de Aspecty; CC BY 4.0. Se conserva la atribución “soundtrack by Aspecty”; licencia en [licenses/CC-BY-4.0.txt](../../licenses/CC-BY-4.0.txt).
- [Lava Loop](https://opengameart.org/content/lava-loop), de Blender Foundation, del juego Yo Frankie!, subido por Lamoot; CC BY 3.0. Atribución y licencia en [licenses/CC-BY-3.0.txt](../../licenses/CC-BY-3.0.txt).
- `assets/maljut/musica-fondo.mp3` es el tema de fondo de Maljut, creado para este proyecto por el autor del repositorio y cubierto por la licencia MIT.
- Las voces de Maljut (`voice/maljut/`) son audios sintéticos generados para este proyecto con las voces neuronales de Microsoft Edge mediante `edge-tts`. Cada personaje tiene su propia voz: El Loco usa `es-AR-TomasNeural`, el Mago `es-UY-MateoNeural`, la Sacerdotisa `es-AR-ElenaNeural` y Satán `es-ES-AlvaroNeural`. Cada uno cubre las veinte frases que dice al recibir un clic en Maljut.

La licencia aplicable y la atribución de cada asset quedan documentadas aquí; los archivos CC BY conservan sus atribuciones y no se presentan como obras propias.

No se encontró una coincidencia suficientemente clara para `ambience_mended_loom`, `ambience_shore`, `cinder_imp_cackle` y `dodge_land`; permanecen sin asignar en el manifiesto.

## Uso

- Con `VITE_ASSET_BASE` sin definir, la build usa el manifiesto y los archivos incluidos bajo `/audio/`.
- Si se define `VITE_ASSET_BASE`, el cliente carga `manifest.json` desde esa dirección y solicita los audios cuando se usan.
- El botón de altavoz abre los controles de volumen y silencio; sus valores se guardan en `localStorage`.

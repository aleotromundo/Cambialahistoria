import links from '../../data/links.json' with { type: 'json' };
import skillTree from '../../data/skill-tree.json' with { type: 'json' };
import type { Links } from '../../src/launch/links.ts';
import { readLinks } from '../../src/launch/links.ts';
import type { GuidePage } from '../guide/site.ts';
import { GUIDE_PAGES } from '../guide/site.ts';
import type { Answer } from './answers.ts';
import { answersFor } from './answers.ts';
import { absolute, SITE } from './head.ts';

export const LLMS_PATH: string = '/llms.txt';

const LLMS_LINKS: Links = readLinks(links);
const SKILL_TREE_PLACES: string = skillTree.length.toLocaleString('es-419');

function facts(hasServer: boolean): readonly string[] {
  return [
    'Gratis en el navegador: sin descargas ni una cuenta obligatoria.',
    'Se juega en computadora (haz clic para moverte y atacar) y en teléfonos (controles táctiles).',
    hasServer ? 'Modo individual o cooperativo: invita a amigos y encuéntralos en el Refugio.' : 'Modo individual.',
    `Cinco caminos, ${SKILL_TREE_PLACES} lugares en el árbol de habilidades y equipo con afijos aleatorios.`,
    hasServer ? 'El progreso se guarda en el navegador y puede sincronizarse con una cuenta.' : 'El progreso se guarda automáticamente en el navegador.',
    'Código abierto bajo la licencia MIT.',
  ];
}

export function llmsTxt(hasServer: boolean): string {
  const guide: readonly string[] = GUIDE_PAGES.map((page: GuidePage): string => `- [${page.label}](${absolute(page.href)})`);
  const answers: readonly string[] = answersFor(hasServer).flatMap((entry: Answer): readonly string[] => [`### ${entry.question}`, '', entry.answer, '']);
  return [
    `# ${SITE.name}`,
    '',
    `> ${SITE.description}`,
    '',
    ...facts(hasServer).map((line: string): string => `- ${line}`),
    '',
    '## Jugar',
    '',
    `- [Jugar ${SITE.name}](${absolute(SITE.playPath)}): el juego en el navegador`,
    `- [Portada](${absolute('/')}): información y videos del juego`,
    '',
    '## Guía del jugador',
    '',
    ...guide,
    '',
    '## Código y recursos',
    '',
    `- [Código en GitHub](${LLMS_LINKS.github}): licencia MIT`,
    `- [Créditos de recursos](${LLMS_LINKS.github}/blob/main/ASSETS.md): origen de los modelos, animaciones y texturas`,
    '',
    '## Preguntas',
    '',
    ...answers,
  ].join('\n');
}

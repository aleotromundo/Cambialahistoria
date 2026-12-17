import { esc } from '../guide/html.ts';
import type { JsonObject } from './head.ts';

export interface Answer {
  readonly question: string;
  readonly answer: string;
  readonly needsServer: boolean;
}

export const FAQ_MARK: string = '<div class="faq-list" data-faq></div>';

export const ANSWERS: readonly Answer[] = [
  {
    question: '¿Puedo jugar gratis en el navegador?',
    answer: 'Sí. Tormenta Perdida es un RPG de acción isométrico gratuito que se juega en el navegador, sin descargas ni una cuenta obligatoria.',
    needsServer: false,
  },
  {
    question: '¿Tengo que descargar algo para jugar?',
    answer: 'No. Puedes jugar desde el navegador en una computadora o un teléfono. En computadora haz clic para moverte y atacar; en el teléfono usa la pantalla táctil.',
    needsServer: false,
  },
  {
    question: '¿Puedo jugar con amigos?',
    answer: 'Sí, cuando el servidor está disponible puedes invitar a amigos desde el Refugio y encontrarte con otros jugadores. El modo individual también está disponible.',
    needsServer: true,
  },
  {
    question: '¿Se guarda mi progreso?',
    answer: 'El progreso se guarda automáticamente en este dispositivo. Si el servidor está disponible, también puedes iniciar sesión para sincronizarlo.',
    needsServer: false,
  },
  {
    question: '¿Puedo jugar en el teléfono?',
    answer: 'Sí. Abre el juego en el navegador del teléfono y usa los controles táctiles.',
    needsServer: false,
  },
  {
    question: '¿El juego es de código abierto?',
    answer: 'Sí. El código está disponible en GitHub bajo la licencia MIT. Los modelos, las animaciones y las texturas se detallan en los créditos de recursos.',
    needsServer: false,
  },
];

export function answersFor(hasServer: boolean): readonly Answer[] {
  return ANSWERS.filter((entry: Answer): boolean => hasServer || !entry.needsServer);
}

export function answersHtml(entries: readonly Answer[]): string {
  const items: string = entries
    .map(
      (entry: Answer): string =>
        `<details class="faq-item"><summary class="faq-trigger"><h3>${esc(entry.question)}</h3><span class="faq-icon" aria-hidden="true"></span></summary><div class="faq-body"><p>${esc(entry.answer)}</p></div></details>`,
    )
    .join('');
  return `<div class="faq-list">${items}</div>`;
}

export function faqPage(entries: readonly Answer[], url: string): JsonObject {
  return {
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    url,
    mainEntity: entries.map((entry: Answer): JsonObject => ({ '@type': 'Question', name: entry.question, acceptedAnswer: { '@type': 'Answer', text: entry.answer } })),
  };
}

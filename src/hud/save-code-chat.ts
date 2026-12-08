import { el, label } from './dom.ts';
import saveCodeCss from './save-code-chat.css?inline';

export interface SaveCodeChatHooks {
  readonly canOpen: () => boolean;
  readonly importCode: (code: string) => boolean;
}

export interface SaveCodeChat {
  readonly isOpen: boolean;
  close(): void;
}

function button(parent: HTMLElement, text: string, onClick: () => void): HTMLButtonElement {
  const node: HTMLButtonElement = el('button', 'save-code-chat-btn', parent);
  node.type = 'button';
  node.textContent = text;
  node.addEventListener('click', onClick);
  return node;
}

export function createSaveCodeChat(root: HTMLElement, hooks: SaveCodeChatHooks): SaveCodeChat {
  const style: HTMLStyleElement = el('style', '', root);
  style.textContent = saveCodeCss;
  const panel: HTMLDivElement = el('div', 'save-code-chat', root);
  const card: HTMLDivElement = el('div', 'save-code-chat-card', panel);
  label('save-code-chat-title', 'Código de estado', card);
  label('save-code-chat-note', 'Pegá el código hexadecimal para continuar con esa partida.', card);
  const code: HTMLInputElement = el('input', 'save-code-chat-input', card);
  code.type = 'text';
  code.autocomplete = 'off';
  code.spellcheck = false;
  code.setAttribute('aria-label', 'Código hexadecimal del estado');
  const note: HTMLDivElement = label('save-code-chat-status', 'Presioná Enter para cargar o Escape para cerrar.', card);
  const actions: HTMLDivElement = el('div', 'save-code-chat-actions', card);
  let isOpen: boolean = false;

  const close = (): void => {
    isOpen = false;
    panel.classList.remove('open');
    code.value = '';
    note.textContent = 'Presioná Enter para cargar o Escape para cerrar.';
  };
  const open = (): void => {
    isOpen = true;
    panel.classList.add('open');
    code.focus({ preventScroll: true });
  };
  const submit = (): void => {
    if (hooks.importCode(code.value)) return;
    note.textContent = 'Código inválido o incompatible con esta versión.';
  };
  button(actions, 'Cerrar', close);
  button(actions, 'Cargar', submit);

  window.addEventListener('keydown', (event: KeyboardEvent): void => {
    if (isOpen) {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
      } else if (event.code === 'Enter' && !event.repeat) {
        event.preventDefault();
        event.stopImmediatePropagation();
        submit();
      }
      return;
    }
    if (event.code !== 'Enter' || event.repeat || !hooks.canOpen()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open();
  }, true);

  return {
    get isOpen(): boolean {
      return isOpen;
    },
    close,
  };
}

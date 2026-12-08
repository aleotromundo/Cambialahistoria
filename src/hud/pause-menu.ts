import type { LoadHealth } from '../audio/load-health.ts';
import type { AudioControls } from '../audio/settings.ts';
import type { SettingsSection } from '../settings/settings.ts';
import { SETTINGS_SECTIONS } from '../settings/settings.ts';
import type { GlitchSettingsStore } from '../glitch/glitch-settings.ts';
import type { SettingsStore } from '../settings/store.ts';
import { LINK_SET } from '../launch/link-set.ts';
import type { OutboundLink } from '../launch/links.ts';
import { el, label } from './dom.ts';
import { mountControls } from './settings-controls.ts';
import type { ControlsPage } from './settings-controls.ts';
import { mountGraphics } from './settings-graphics.ts';
import pauseCss from './pause.css?inline';
import { mountVolumeSliders } from './volume-panel.ts';
import type { HurtWatch } from './menu-hurt.ts';
import { hurtShown, MENU_HURT, watchHurt } from './menu-hurt.ts';
import { whenDropped } from './overlays.ts';
import type { OverlayManager } from './overlays.ts';

const PAUSE_ROWS: { readonly base: number } = { base: 5 };

const SECTION_LABELS: Readonly<Record<SettingsSection, string>> = { graphics: 'Gráficos', sound: 'Sonido', controls: 'Controles' };

export interface PauseHooks {
  readonly settings: SettingsStore;
  readonly glitches: GlitchSettingsStore;
  readonly audio: AudioControls;
  readonly soundHealth: LoadHealth;
  onOpen(): void;
  onClose(): void;
  onTitle(): void;
  life(): number;
  readonly feedback: (() => void) | null;
  exportSave(): string;
  importSave(text: string): boolean;
  readonly overlays: OverlayManager;
}

export interface PauseMenu {
  readonly isOpen: boolean;
  open(section: SettingsSection | null): void;
  close(): void;
}

type View = 'main' | 'settings';

function button(parent: HTMLElement, className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node: HTMLButtonElement = el('button', className, parent);
  node.type = 'button';
  node.textContent = text;
  node.addEventListener('click', onClick);
  return node;
}

function downloadSave(text: string): void {
  const blob: Blob = new Blob([text], { type: 'application/json' });
  const url: string = URL.createObjectURL(blob);
  const link: HTMLAnchorElement = document.createElement('a');
  link.href = url;
  link.download = 'the-lost-storm-partida.json';
  link.click();
  window.setTimeout((): void => URL.revokeObjectURL(url), 0);
}

export function createPauseMenu(root: HTMLElement, hooks: PauseHooks): PauseMenu {
  const style: HTMLStyleElement = el('style', '', root);
  style.textContent = pauseCss;
  const overlay: HTMLDivElement = el('div', 'pause', root);
  const card: HTMLDivElement = el('div', 'pause-card', overlay);
  const hurtLine: HTMLDivElement = label('pause-hurt', MENU_HURT.line, overlay);
  let hurt: HurtWatch = { life: 0, hold: 0 };
  let lastWatch: number = 0;
  const watch = (now: number): void => {
    if (!isOpen) return;
    hurt = watchHurt(hurt, hooks.life(), Math.max(0, (now - lastWatch) / 1000));
    lastWatch = now;
    hurtLine.classList.toggle('shown', hurtShown(hurt));
    requestAnimationFrame(watch);
  };
  let isOpen: boolean = false;
  let view: View = 'main';
  let section: SettingsSection = 'graphics';

  const main: HTMLDivElement = el('div', 'pause-view pause-main', card);
  label('pause-title', 'Menú', main);
  const settingsView: HTMLDivElement = el('div', 'pause-view pause-settings', card);

  const head: HTMLDivElement = el('div', 'set-head', settingsView);
  const tabs: HTMLDivElement = el('div', 'set-tabs', head);
  const tabButtons: Map<SettingsSection, HTMLButtonElement> = new Map<SettingsSection, HTMLButtonElement>();
  const marker: HTMLDivElement = el('div', 'set-marker', tabs);
  for (const id of SETTINGS_SECTIONS) {
    tabButtons.set(
      id,
      button(tabs, 'set-tab', SECTION_LABELS[id], (): void => showSection(id)),
    );
  }
  button(head, 'set-text-btn', 'Volver', (): void => setView('main'));

  const body: HTMLDivElement = el('div', 'set-body', settingsView);
  const pages: Map<SettingsSection, HTMLDivElement> = new Map<SettingsSection, HTMLDivElement>();
  for (const id of SETTINGS_SECTIONS) pages.set(id, el('div', 'set-page', body));
  const graphicsPage: HTMLDivElement | undefined = pages.get('graphics');
  const soundPage: HTMLDivElement | undefined = pages.get('sound');
  const controlsPage: HTMLDivElement | undefined = pages.get('controls');
  if (graphicsPage === undefined || soundPage === undefined || controlsPage === undefined) throw new Error('Faltan las páginas de configuración');
  mountGraphics(graphicsPage, hooks.settings, hooks.glitches);
  mountVolumeSliders(soundPage, hooks.audio, hooks.soundHealth);
  const controls: ControlsPage = mountControls(controlsPage, hooks.settings);

  const layoutMarker = (): void => {
    const active: HTMLButtonElement | undefined = tabButtons.get(section);
    if (active === undefined) return;
    marker.style.setProperty('--x', `${active.offsetLeft}px`);
    marker.style.setProperty('--w', `${active.offsetWidth}px`);
  };

  function showSection(next: SettingsSection): void {
    controls.cancel();
    section = next;
    const order: number = SETTINGS_SECTIONS.indexOf(next);
    for (const [id, page] of pages) {
      const index: number = SETTINGS_SECTIONS.indexOf(id);
      page.dataset['state'] = index === order ? 'active' : index < order ? 'before' : 'after';
      page.inert = index !== order;
    }
    for (const [id, tab] of tabButtons) tab.classList.toggle('active', id === next);
    layoutMarker();
  }

  function setView(next: View): void {
    controls.cancel();
    view = next;
    card.dataset['view'] = next;
    main.classList.toggle('active', next === 'main');
    settingsView.classList.toggle('active', next === 'settings');
    main.inert = next !== 'main';
    settingsView.inert = next !== 'settings';
    if (next === 'settings') layoutMarker();
  }

  const resume = (): void => api.close();

  const exportCurrentSave = (): void => downloadSave(hooks.exportSave());
  const transfer: HTMLDivElement = el('div', 'pause-transfer', card);
  label('pause-transfer-title', 'Cargar partida', transfer);
  const transferNote: HTMLDivElement = label('pause-transfer-note', 'Pegá aquí el contenido del archivo exportado.', transfer);
  const transferText: HTMLTextAreaElement = el('textarea', 'pause-transfer-text', transfer);
  transferText.spellcheck = false;
  transferText.setAttribute('aria-label', 'Contenido de la partida exportada');
  const transferActions: HTMLDivElement = el('div', 'pause-transfer-actions', transfer);
  const closeTransfer = (): void => {
    transfer.classList.remove('open');
    transferText.value = '';
    transferNote.textContent = 'Pegá aquí el contenido del archivo exportado.';
    main.inert = false;
  };
  button(transferActions, 'set-text-btn', 'Cancelar', closeTransfer);
  button(transferActions, 'pause-btn', 'Cargar', (): void => {
    if (hooks.importSave(transferText.value)) return;
    transferNote.textContent = 'No se pudo cargar: el contenido no es válido para esta versión.';
  });
  const importSave = (): void => {
    transfer.classList.add('open');
    main.inert = true;
    transferText.focus({ preventScroll: true });
  };

  button(main, 'pause-btn', 'Volver al juego', resume);
  button(main, 'pause-btn', 'Configuración', (): void => setView('settings'));
  button(main, 'pause-btn', 'Exportar partida', exportCurrentSave);
  button(main, 'pause-btn', 'Cargar partida', importSave);
  const feedback: (() => void) | null = hooks.feedback;
  if (feedback !== null) {
    button(main, 'pause-btn', 'Comentarios', (): void => {
      api.close();
      feedback();
    });
  }
  button(main, 'pause-btn', 'Volver a la sala', (): void => {
    api.close();
    hooks.onTitle();
  });
  const links: readonly OutboundLink[] = LINK_SET.outbound;
  const linkRow: HTMLParagraphElement = el('p', 'pause-links', main);
  for (const link of links) {
    const anchor: HTMLAnchorElement = el('a', 'pause-link', linkRow);
    anchor.href = link.href;
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    anchor.textContent = link.label;
  }
  card.style.setProperty('--pause-rows', String(feedback === null ? PAUSE_ROWS.base : PAUSE_ROWS.base + 1));
  card.classList.toggle('with-links', links.length > 0);

  const onKey = (event: KeyboardEvent): void => {
    if (!isOpen) return;
    event.stopImmediatePropagation();
    if (event.type === 'keyup' || event.repeat) return;
    if (controls.capturing()) {
      event.preventDefault();
      if (event.code === 'Escape') controls.cancel();
      else controls.bind(event.code);
      return;
    }
    const isPause: boolean = hooks.settings.keys().actionOf(event.code) === 'pause';
    if (event.code === 'Escape' || isPause) {
      if (view === 'settings') setView('main');
      else resume();
    }
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('contextmenu', (event: MouseEvent): void => {
    if (isOpen) event.preventDefault();
  });

  let wanted: SettingsSection | null = null;
  const showWanted = (): void => {
    if (wanted !== null) {
      showSection(wanted);
      setView('settings');
    } else {
      setView('main');
    }
  };
  whenDropped(hooks.overlays, 'pause', (): void => {
    wanted = null;
  });
  hooks.overlays.register('pause', {
    element: overlay,
    show(): void {
      isOpen = true;
      window.dispatchEvent(new Event('blur'));
      showWanted();
      overlay.classList.add('open');
      hurt = { life: hooks.life(), hold: 0 };
      lastWatch = performance.now();
      requestAnimationFrame(watch);
      hooks.onOpen();
    },
    hide(): void {
      controls.cancel();
      closeTransfer();
      isOpen = false;
      wanted = null;
      overlay.classList.remove('open');
      hurtLine.classList.remove('shown');
      hooks.onClose();
    },
  });

  const api: PauseMenu = {
    get isOpen(): boolean {
      return isOpen;
    },
    open(target: SettingsSection | null): void {
      wanted = target;
      if (isOpen) showWanted();
      else if (hooks.overlays.send({ type: 'open', id: 'pause' }) === 'refused') wanted = null;
    },
    close(): void {
      hooks.overlays.send({ type: 'close', id: 'pause' });
    },
  };
  showSection(section);
  setView('main');
  return api;
}

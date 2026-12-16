import { LINK_SET } from '../launch/link-set.ts';
import type { OutboundLink } from '../launch/links.ts';
import { copyToClipboard } from '../party/invite-link.ts';
import { CHAT_INVITE, inviteFor, shownHref } from './chat-invite.ts';
import { t } from '../../sim/text/translate.ts';

export type SwapText = (holder: HTMLElement, text: string) => void;

export function appendInvite(parent: HTMLElement, text: string, swap: SwapText): string | null {
  const link: OutboundLink | null = inviteFor(text, LINK_SET.outbound);
  if (link === null) return null;
  const box: HTMLSpanElement = document.createElement('span');
  box.className = 'chat-invite';
  const anchor: HTMLAnchorElement = document.createElement('a');
  anchor.className = 'chat-invite-link';
  anchor.href = link.href;
  anchor.target = '_blank';
  anchor.rel = 'noopener';
  anchor.textContent = shownHref(link.href);
  anchor.setAttribute('aria-label', t(CHAT_INVITE.label));
  const copy: HTMLButtonElement = document.createElement('button');
  copy.type = 'button';
  copy.className = 'chat-invite-copy';
  copy.setAttribute('aria-label', t(CHAT_INVITE.copyLabel));
  swap(copy, t(CHAT_INVITE.copy));
  let back: number | null = null;
  const copyLink = async (): Promise<void> => {
    if (!(await copyToClipboard(link.href))) return;
    swap(copy, t(CHAT_INVITE.copied));
    if (back !== null) window.clearTimeout(back);
    back = window.setTimeout((): void => {
      back = null;
      swap(copy, t(CHAT_INVITE.copy));
    }, CHAT_INVITE.copiedMs);
  };
  copy.addEventListener('click', (event: MouseEvent): void => {
    event.stopPropagation();
    void copyLink();
  });
  box.append(anchor, copy);
  parent.append(box);
  return link.href;
}

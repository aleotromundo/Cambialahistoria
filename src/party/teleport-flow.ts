import { key, t } from '../../sim/text/translate.ts';
import { warnInConsole } from '../backend/console-log.ts';
import type { Live, LiveEvent } from '../backend/live.ts';
import type { TeleportFrame, TeleportGoFrame, TeleportNoteKind, TeleportRefusal } from './teleport-protocol.ts';
import { teleportAnswerFrame, teleportAskFrame, teleportCancelFrame } from './teleport-protocol.ts';

export const TELEPORT_FLOW = {
  unsent: key('Not connected. Try again in a moment.'),
  unsupported: key('Friend teleport is not available on this server.'),
} as const;

export interface TeleportAsk {
  readonly id: number;
  readonly from: string;
  readonly level: number | null;
  readonly zone: string | null;
  readonly expiresAt: number;
}

export interface TeleportNotice {
  readonly tone: 'teleport' | 'warn';
  readonly title: string;
  readonly detail?: string;
}

export interface TeleportFlowOptions {
  readonly live: Pick<Live, 'canTeleport' | 'teleport' | 'subscribe'>;
}

export interface TeleportFlow {
  available(): boolean;
  ask(name: string): boolean;
  answer(id: number, accept: boolean): boolean;
  cancel(): boolean;
  onAsked(listener: (ask: TeleportAsk) => void): () => void;
  onNote(listener: (notice: TeleportNotice) => void): () => void;
  onGo(listener: (go: TeleportGoFrame) => void): () => void;
}

export function teleportNoteText(kind: TeleportNoteKind, name: string): TeleportNotice {
  switch (kind) {
    case 'asked':
      return { tone: 'teleport', title: t('Teleport request sent to {name}', { name }), detail: t('Waiting for them to accept') };
    case 'accepted':
      return { tone: 'teleport', title: t('{name} accepted your teleport', { name }) };
    case 'declined':
      return { tone: 'warn', title: t('{name} declined your teleport request', { name }) };
    case 'expired':
      return { tone: 'warn', title: t('Teleport request to {name} expired', { name }) };
    case 'opening':
      return { tone: 'teleport', title: t('Opening path to {name}...', { name }), detail: t('Joining their party copy') };
    case 'arriving':
      return { tone: 'teleport', title: t('{name} is teleporting to you', { name }) };
    case 'arrived':
      return { tone: 'teleport', title: t('Teleported to {name}', { name }) };
    case 'failed':
      return { tone: 'warn', title: t('Teleport with {name} could not be completed', { name }) };
  }
  return { tone: 'warn', title: t('Teleport with {name} could not be completed', { name }) };
}

export function teleportRefusalText(reason: TeleportRefusal, name: string | null): TeleportNotice {
  const who: string = name ?? t('That player');
  switch (reason) {
    case 'unsupported':
      return { tone: 'warn', title: t(TELEPORT_FLOW.unsupported) };
    case 'not_friends':
      return { tone: 'warn', title: t('Add {name} as a friend before requesting a teleport', { name: who }) };
    case 'no_such_player':
      return { tone: 'warn', title: t('No one is called {name}', { name: who }) };
    case 'offline':
      return { tone: 'warn', title: t('{name} is not online', { name: who }) };
    case 'self':
      return { tone: 'warn', title: t('That is you') };
    case 'ignored':
      return { tone: 'warn', title: t('{name} is not taking teleport requests', { name: who }) };
    case 'slow_down':
      return { tone: 'warn', title: t('Too fast. Wait a moment.') };
    case 'pending':
      return { tone: 'warn', title: t('Teleport request to {name} is already waiting', { name: who }) };
    case 'expired':
      return { tone: 'warn', title: t('That teleport request has expired') };
    case 'busy':
      return { tone: 'warn', title: t('{name} is busy right now', { name: who }) };
    case 'in_other_party':
      return { tone: 'warn', title: t('Leave your current party to teleport to {name}', { name: who }) };
    case 'party_full':
      return { tone: 'warn', title: t("{name}'s party is full", { name: who }) };
    case 'not_leader':
      return { tone: 'warn', title: t('Only the party leader can pull friends into that party') };
    case 'in_copy':
      return { tone: 'warn', title: t('Leave your current party copy before teleporting') };
    case 'name_needed':
      return { tone: 'warn', title: t('Choose a name first') };
  }
  return { tone: 'warn', title: t('Teleport could not be sent') };
}

function tell<T>(listeners: ReadonlySet<(value: T) => void>, value: T): void {
  for (const listener of listeners) {
    try {
      listener(value);
    } catch (error: unknown) {
      warnInConsole(`Teleport listener failed: ${String(error)}`);
    }
  }
}

export function createTeleportFlow(options: TeleportFlowOptions): TeleportFlow {
  const { live } = options;
  const askListeners: Set<(ask: TeleportAsk) => void> = new Set();
  const noteListeners: Set<(notice: TeleportNotice) => void> = new Set();
  const goListeners: Set<(go: TeleportGoFrame) => void> = new Set();

  const receive = (frame: TeleportFrame): void => {
    switch (frame.type) {
      case 'teleport_asked':
        tell(askListeners, { id: frame.id, from: frame.from, level: frame.level, zone: frame.zone, expiresAt: frame.expiresAt });
        return;
      case 'teleport_note':
        tell(noteListeners, teleportNoteText(frame.kind, frame.name));
        return;
      case 'teleport_refused':
        tell(noteListeners, teleportRefusalText(frame.reason, frame.name));
        return;
      case 'teleport_go':
        tell(goListeners, frame);
        return;
    }
  };

  live.subscribe((event: LiveEvent): void => {
    if (event.type === 'teleport') receive(event.frame);
  });

  return {
    available: (): boolean => live.canTeleport(),
    ask(name: string): boolean {
      if (!live.canTeleport()) {
        tell(noteListeners, { tone: 'warn', title: t(TELEPORT_FLOW.unsupported) });
        return false;
      }
      if (!live.teleport(teleportAskFrame(name))) {
        tell(noteListeners, { tone: 'warn', title: t(TELEPORT_FLOW.unsent) });
        return false;
      }
      return true;
    },
    answer(id: number, accept: boolean): boolean {
      if (!live.teleport(teleportAnswerFrame(id, accept))) {
        tell(noteListeners, { tone: 'warn', title: t(TELEPORT_FLOW.unsent) });
        return false;
      }
      return true;
    },
    cancel: (): boolean => live.teleport(teleportCancelFrame()),
    onAsked(listener: (ask: TeleportAsk) => void): () => void {
      askListeners.add(listener);
      return (): void => {
        askListeners.delete(listener);
      };
    },
    onNote(listener: (notice: TeleportNotice) => void): () => void {
      noteListeners.add(listener);
      return (): void => {
        noteListeners.delete(listener);
      };
    },
    onGo(listener: (go: TeleportGoFrame) => void): () => void {
      goListeners.add(listener);
      return (): void => {
        goListeners.delete(listener);
      };
    },
  };
}

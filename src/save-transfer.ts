import type { Content } from '../sim/content/types.ts';
import { parseSaveText, toSave } from '../sim/save.ts';
import type { SaveData } from '../sim/save.ts';
import type { Backend } from './backend/backend.ts';
import { reloadPage } from './gpu-release.ts';
import type { World } from '../sim/world/types.ts';

export interface SaveTransferOptions {
  readonly content: Content;
  readonly backend: Backend;
  readonly world: World;
  readonly save: () => void;
}

export interface SaveTransfer {
  saveState(): string;
  importCode(code: string): boolean;
}

function encodeHex(text: string): string {
  const bytes: Uint8Array = new TextEncoder().encode(text);
  let code: string = '';
  for (const byte of bytes) code += byte.toString(16).padStart(2, '0');
  return code.toUpperCase();
}

function decodeHex(code: string): string | null {
  const normalized: string = code.replace(/\s/g, '');
  if (normalized.length === 0 || normalized.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(normalized)) return null;
  const bytes: Uint8Array = new Uint8Array(normalized.length / 2);
  for (let index: number = 0; index < bytes.length; index += 1) {
    const pair: string = normalized.slice(index * 2, index * 2 + 2);
    const value: number = Number.parseInt(pair, 16);
    if (!Number.isFinite(value)) return null;
    bytes[index] = value;
  }
  try {
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function createSaveTransfer(options: SaveTransferOptions): SaveTransfer {
  return {
    saveState: (): string => {
      options.save();
      return encodeHex(JSON.stringify(toSave(options.world)));
    },
    importCode: (code: string): boolean => {
      const text: string | null = decodeHex(code);
      if (text === null) return false;
      let imported: SaveData | null;
      try {
        imported = parseSaveText(options.content, text);
      } catch {
        return false;
      }
      if (imported === null || !options.backend.save(imported, { urgent: true })) return false;
      options.backend.flush();
      reloadPage();
      return true;
    },
  };
}

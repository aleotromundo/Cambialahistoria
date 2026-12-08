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
  exportSave(): string;
  importSave(text: string): boolean;
}

export function createSaveTransfer(options: SaveTransferOptions): SaveTransfer {
  return {
    exportSave: (): string => {
      options.save();
      return JSON.stringify(toSave(options.world), null, 2);
    },
    importSave: (text: string): boolean => {
      const imported: SaveData | null = parseSaveText(options.content, text);
      if (imported === null || !options.backend.save(imported, { urgent: true })) return false;
      options.backend.flush();
      reloadPage();
      return true;
    },
  };
}

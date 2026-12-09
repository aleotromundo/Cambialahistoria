export interface SaleOffer {
  uids(): readonly number[];
  toggle(uid: number): void;
  set(uids: readonly number[]): void;
  clear(): void;
  watch(listener: (uids: readonly number[]) => void): void;
}

export function createSaleOffer(): SaleOffer {
  let current: number[] = [];
  const listeners: ((uids: readonly number[]) => void)[] = [];
  const set = (uids: readonly number[]): void => {
    const next: number[] = [...new Set<number>(uids)];
    if (next.length === current.length && next.every((uid: number, index: number): boolean => uid === current[index])) return;
    current = next;
    for (const listener of listeners) listener([...current]);
  };
  return {
    uids(): readonly number[] {
      return [...current];
    },
    toggle(uid: number): void {
      set(current.includes(uid) ? current.filter((selected: number): boolean => selected !== uid) : [...current, uid]);
    },
    set,
    clear(): void {
      set([]);
    },
    watch(listener: (uids: readonly number[]) => void): void {
      listeners.push(listener);
    },
  };
}

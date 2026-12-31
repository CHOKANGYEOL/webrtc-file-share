// Session-wide: an export can finish after its owning screen unmounts.
export const SAF_LIMIT = 2;
export interface SafCleanup {
  readonly name: string;
  retry(): Promise<void>;
}

let pending: readonly SafCleanup[] = [];
let active = 0;
const listeners = new Set<() => void>();

export function subscribeSaf(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function pendingSaf() { return pending; }

function publish(next: readonly SafCleanup[]) {
  pending = next;
  listeners.forEach(listener => listener());
}

export async function trackSaf(name: string, write: () => Promise<void>, checkAbsent: () => Promise<void>) {
  if (pending.length + active >= SAF_LIMIT) throw new Error('SAF 정리 후 다시 시도하세요.');
  active++;
  try {
    await write();
  } catch (error) {
    const item: SafCleanup = {
      name,
      async retry() {
        if (!pending.includes(item)) return;
        await checkAbsent();
        publish(pending.filter(entry => entry !== item));
      },
    };
    publish([...pending, item]);
    throw error;
  } finally {
    active--;
  }
}

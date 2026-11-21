// Avisos em tempo real: quem assina é avisado de que "algo mudou" e refaz o GET.
// Estado local de runtime (como os watchers das trilhas): nunca vai ao KV.

export const STUDY_GLOBAL = '*';

const watchers = new Map<string, Set<() => void>>();

export const watchStudy = (key: string, notify: () => void): () => void => {
  const set = watchers.get(key) ?? new Set<() => void>();
  set.add(notify);
  watchers.set(key, set);
  return () => {
    set.delete(notify);
    if (set.size === 0) watchers.delete(key);
  };
};

export const notifyStudy = (id: string): void => {
  for (const key of [id, STUDY_GLOBAL]) {
    for (const notify of [...(watchers.get(key) ?? [])]) notify();
  }
};

// Long-poll: resolve na próxima mudança ou quando o tempo acabar.
export const waitForNotify = (id: string, ms: number): Promise<void> =>
  new Promise((resolve) => {
    const off = watchStudy(id, () => {
      clearTimeout(timer);
      off();
      resolve();
    });
    const timer = setTimeout(() => {
      off();
      resolve();
    }, ms);
  });

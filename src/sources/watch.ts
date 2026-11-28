// Tempo real: quem assina é avisado de que "algo mudou" e refaz o GET.
// Estado local de runtime (como os watchers das trilhas/estudo): nunca vai
// ao KV. Chave = topicId, ou SOURCES_GLOBAL para qualquer tema.

export const SOURCES_GLOBAL = '*';

const watchers = new Map<string, Set<() => void>>();

export const watchSources = (key: string, notify: () => void): () => void => {
  const set = watchers.get(key) ?? new Set<() => void>();
  set.add(notify);
  watchers.set(key, set);
  return () => {
    set.delete(notify);
    if (set.size === 0) watchers.delete(key);
  };
};

export const notifySources = (topicId: string): void => {
  for (const key of [topicId, SOURCES_GLOBAL]) {
    for (const notify of [...(watchers.get(key) ?? [])]) notify();
  }
};

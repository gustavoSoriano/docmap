// Estado derivado da fonte — função pura, nunca persistido (como o
// `attention` das trilhas). Prioridade: erro > mudou > pendente > ok.

import { CHANGED_WINDOW_MS } from './limits.ts';
import type { Source, SourceState, SourceView } from './types.ts';
import { watchOrDefault } from './validate-watch.ts';

export const deriveSourceState = (
  source: Source,
  nowMs: number,
): SourceState => {
  if (source.lastError) return 'error';
  const changed = source.lastChangeAt ? Date.parse(source.lastChangeAt) : NaN;
  if (Number.isFinite(changed) && nowMs - changed <= CHANGED_WINDOW_MS) {
    return 'changed';
  }
  if (!source.lastSeenAt) return 'pending';
  return 'ok';
};

// Fonte antiga (sem watch/watchNote) sai com o default aplicado.
export const viewSource = (source: Source, nowMs: number): SourceView => {
  const { watchNote, ...rest } = source;
  return {
    ...rest,
    ...(watchNote ? { watchNote } : {}),
    watch: watchOrDefault(source.watch),
    state: deriveSourceState(source, nowMs),
  };
};

// Olhou e não mudou: atualiza lastSeenAt e limpa um erro anterior.
export const markSeen = (source: Source, at: string): Source => {
  const { lastError: _e, lastErrorAt: _ea, ...rest } = source;
  return { ...rest, lastSeenAt: at, updatedAt: at };
};

// Tentou olhar e falhou: guarda o erro sem fingir que viu.
export const markError = (
  source: Source,
  at: string,
  error: string,
): Source => ({
  ...source,
  lastError: error,
  lastErrorAt: at,
  updatedAt: at,
});

// Gravou um registro: viu e mudou no mesmo instante.
export const markChanged = (source: Source, at: string): Source => ({
  ...markSeen(source, at),
  lastChangeAt: at,
});

// Sinalização do registro (puro): quais estados pedem atenção, ordem de
// gravidade e resumo por tema. Nada aqui é persistido além do campo
// `attention` do registro; contagens são sempre derivadas.

import type { AttentionStatus, SourceEntry } from './types.ts';

export const ATTENTION_STATUSES: readonly AttentionStatus[] = [
  'info',
  'open',
  'question',
  'risk',
  'divergence',
  'blocker',
  'reviewing',
  'resolved',
  'dismissed',
];

// O que a IA registradora pode usar ao gravar. A triagem é do humano.
export const RECORDER_ATTENTION: readonly AttentionStatus[] = [
  'info',
  'open',
  'question',
  'risk',
  'divergence',
  'blocker',
];

// Do mais grave ao menos grave (entre os que pedem atenção).
const SEVERITY: readonly AttentionStatus[] = [
  'blocker',
  'divergence',
  'risk',
  'question',
  'open',
  'reviewing',
];

export const isAttentionStatus = (v: unknown): v is AttentionStatus =>
  typeof v === 'string' &&
  (ATTENTION_STATUSES as readonly string[]).includes(v);

export const attentionOf = (e: SourceEntry): AttentionStatus =>
  e.attention ?? 'info';

export const needsAttention = (status: AttentionStatus): boolean =>
  SEVERITY.includes(status);

// Só registro vigente pede atenção: o obsoleto já foi substituído.
export const entryNeedsAttention = (e: SourceEntry): boolean =>
  e.status === 'current' && needsAttention(attentionOf(e));

export type AttentionSummary = {
  readonly count: number;
  readonly top: AttentionStatus | null;
};

export const EMPTY_ATTENTION: AttentionSummary = { count: 0, top: null };

export const summarizeAttention = (
  entries: readonly SourceEntry[],
): AttentionSummary => {
  const open = entries.filter(entryNeedsAttention).map(attentionOf);
  const top = SEVERITY.find((s) => open.includes(s)) ?? null;
  return { count: open.length, top };
};

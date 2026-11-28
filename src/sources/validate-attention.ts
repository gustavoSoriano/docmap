// Validação pura do campo `attention`. Nunca lança: acumula `problems` (422).

import { isAttentionStatus, RECORDER_ATTENTION } from './attention.ts';
import type { AttentionStatus, Parsed } from './types.ts';
import { done, isRecord } from './validate-common.ts';

// Ao gravar um registro (IA): só os valores de abertura.
export const recorderAttention = (
  v: unknown,
  problems: string[],
): AttentionStatus | undefined => {
  if (v === undefined || v === null) return undefined;
  if (
    !isAttentionStatus(v) || !RECORDER_ATTENTION.includes(v)
  ) {
    problems.push(
      `attention deve ser um de: ${RECORDER_ATTENTION.join(', ')}`,
    );
    return undefined;
  }
  return v;
};

// Troca pelo humano (UI): qualquer um dos estados.
export const parseAttentionChange = (
  raw: unknown,
): Parsed<AttentionStatus> => {
  const problems: string[] = [];
  const value = isRecord(raw) ? raw.attention : undefined;
  if (!isAttentionStatus(value)) {
    problems.push('attention inválido');
    return done('info' as AttentionStatus, problems);
  }
  return done(value, problems);
};

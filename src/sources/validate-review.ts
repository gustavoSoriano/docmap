// Validação pura do parecer. Sem link obrigatório: é opinião humana.

import { LIMITS } from './limits.ts';
import type { Parsed, ReviewInput } from './types.ts';
import {
  done,
  isRecord,
  optionalText,
  requiredText,
} from './validate-common.ts';

const entryIdsOf = (v: unknown, problems: string[]): readonly string[] => {
  if (!Array.isArray(v) || v.length === 0) {
    problems.push('entryIds deve ser uma lista com ao menos 1 registro');
    return [];
  }
  if (v.length > LIMITS.reviewEntries) {
    problems.push(`entryIds passa de ${LIMITS.reviewEntries} registros`);
  }
  const ids = v.map((id, i) =>
    requiredText(id, 80, `entryIds[${i}]`, problems)
  );
  return [...new Set(ids.filter(Boolean))];
};

export const parseReviewInput = (raw: unknown): Parsed<ReviewInput> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const entryIds = entryIdsOf(raw.entryIds, problems);
  const verdict = requiredText(
    raw.verdict,
    LIMITS.verdict,
    'verdict',
    problems,
  );
  const comment = optionalText(
    raw.comment,
    LIMITS.comment,
    'comment',
    problems,
  );
  const supersedes = optionalText(raw.supersedes, 80, 'supersedes', problems);
  return done({
    entryIds,
    verdict,
    comment,
    ...(supersedes ? { supersedes } : {}),
  }, problems);
};

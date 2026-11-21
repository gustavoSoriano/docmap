// Validação pura do progresso que a UI grava. Nunca lança: devolve
// { ok:false, problems } para virar 422 legível.

import { LIMITS, PHASES } from './limits.ts';
import type { Parsed, ProgressPatch, StudyPhase } from './types.ts';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const done = <T>(value: T, problems: string[]): Parsed<T> =>
  problems.length ? { ok: false, problems } : { ok: true, value };

const text = (
  v: unknown,
  max: number,
  label: string,
  problems: string[],
): string | undefined => {
  if (typeof v !== 'string') {
    problems.push(`${label} deve ser texto`);
    return undefined;
  }
  if (v.length > max) problems.push(`${label} passa de ${max} caracteres`);
  return v;
};

export const parseProgress = (raw: unknown): Parsed<ProgressPatch> => {
  const problems: string[] = [];
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const patch: { -readonly [K in keyof ProgressPatch]: ProgressPatch[K] } = {};
  if (raw.phase !== undefined) {
    if (PHASES.includes(raw.phase as StudyPhase)) {
      patch.phase = raw.phase as StudyPhase;
    } else problems.push(`phase deve ser ${PHASES.join(' | ')}`);
  }
  const question = raw.question === undefined
    ? undefined
    : text(raw.question, LIMITS.question, 'question', problems);
  if (question !== undefined) patch.question = question;
  const explanation = raw.explanation === undefined
    ? undefined
    : text(raw.explanation, LIMITS.explanation, 'explanation', problems);
  if (explanation !== undefined) patch.explanation = explanation;
  for (const key of ['skipped', 'pasted'] as const) {
    if (raw[key] === undefined) continue;
    if (typeof raw[key] === 'boolean') patch[key] = raw[key] as boolean;
    else problems.push(`${key} deve ser booleano`);
  }
  if (raw.peeks !== undefined) {
    if (Number.isInteger(raw.peeks) && (raw.peeks as number) >= 0) {
      patch.peeks = raw.peeks as number;
    } else problems.push('peeks deve ser inteiro >= 0');
  }
  if (raw.covered !== undefined) {
    if (
      Array.isArray(raw.covered) &&
      raw.covered.every((n) => Number.isInteger(n) && n >= 0)
    ) patch.covered = raw.covered as number[];
    else problems.push('covered deve ser lista de inteiros >= 0');
  }
  return done(patch, problems);
};

// Validação pura do registro (entry) e dos filtros de leitura.
// refUrl é obrigatório: fato sem link não entra no histórico.

import { isIsoDate } from '../monitors/time.ts';
import { LIMITS } from './limits.ts';
import type {
  EntryInput,
  EntryQuery,
  EntryStatusFilter,
  Parsed,
} from './types.ts';
import { recorderAttention } from './validate-attention.ts';
import {
  done,
  httpUrl,
  isRecord,
  optionalText,
  requiredText,
} from './validate-common.ts';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const parseEntryInput = (raw: unknown): Parsed<EntryInput> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const sourceId = requiredText(raw.sourceId, 80, 'sourceId', problems);
  const summary = requiredText(
    raw.summary,
    LIMITS.summary,
    'summary',
    problems,
  );
  const refUrl = httpUrl(raw.refUrl, LIMITS.url, 'refUrl', problems);
  const supersedes = optionalText(raw.supersedes, 80, 'supersedes', problems);
  const attention = recorderAttention(raw.attention, problems);
  let rawText: string | undefined;
  if (raw.raw !== undefined && raw.raw !== null) {
    if (typeof raw.raw !== 'string') problems.push('raw deve ser texto');
    else if (raw.raw.length > LIMITS.raw) {
      problems.push(`raw passa de ${LIMITS.raw} caracteres`);
    } else if (raw.raw.trim()) rawText = raw.raw;
  }
  return done({
    sourceId,
    summary,
    refUrl,
    ...(supersedes ? { supersedes } : {}),
    ...(attention ? { attention } : {}),
    ...(rawText !== undefined ? { raw: rawText } : {}),
  }, problems);
};

const STATUSES: readonly EntryStatusFilter[] = ['current', 'obsolete', 'all'];

const limitOf = (v: string | null, problems: string[]): number => {
  if (v === null) return LIMITS.listDefault;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > LIMITS.listMax) {
    problems.push(`limit deve ser inteiro entre 1 e ${LIMITS.listMax}`);
    return LIMITS.listDefault;
  }
  return n;
};

// Filtros de GET .../entries e .../context. Parâmetro inválido = 422,
// nunca um filtro ignorado em silêncio.
export const parseEntryQuery = (
  params: URLSearchParams,
): Parsed<EntryQuery> => {
  const problems: string[] = [];
  const day = params.get('day') ?? undefined;
  if (day !== undefined && !DAY_RE.test(day)) {
    problems.push('day deve ser yyyy-mm-dd');
  }
  const sinceRaw = params.get('since') ?? undefined;
  const since = sinceRaw !== undefined && isIsoDate(sinceRaw)
    ? sinceRaw
    : undefined;
  if (sinceRaw !== undefined && !since) {
    problems.push(
      'since deve ser uma data ISO (ex.: 2026-11-25T10:00:00.000Z)',
    );
  }
  const statusRaw = params.get('status') ?? 'current';
  if (!STATUSES.includes(statusRaw as EntryStatusFilter)) {
    problems.push(`status deve ser um de: ${STATUSES.join(', ')}`);
  }
  const source = params.get('source') ?? undefined;
  return done({
    ...(day ? { day } : {}),
    ...(source ? { source } : {}),
    ...(since ? { since: new Date(since).toISOString() } : {}),
    status: STATUSES.includes(statusRaw as EntryStatusFilter)
      ? statusRaw as EntryStatusFilter
      : 'current',
    limit: limitOf(params.get('limit'), problems),
  }, problems);
};

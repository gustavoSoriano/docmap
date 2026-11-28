// Validação pura da fonte (item da lista do tema) e do "olhei" (/seen).

import { LIMITS, SOURCE_KINDS } from './limits.ts';
import type {
  Parsed,
  SeenInput,
  SourceInput,
  SourceKind,
  SourcePatch,
} from './types.ts';
import {
  done,
  httpUrl,
  isRecord,
  optionalText,
  requiredText,
} from './validate-common.ts';
import { watchNoteOf, watchOf } from './validate-watch.ts';

const isKind = (v: unknown): v is SourceKind =>
  typeof v === 'string' && (SOURCE_KINDS as readonly string[]).includes(v);

const kindOf = (v: unknown, problems: string[]): SourceKind => {
  if (isKind(v)) return v;
  problems.push(`kind deve ser um de: ${SOURCE_KINDS.join(', ')}`);
  return 'outro';
};

export const parseSourceInput = (raw: unknown): Parsed<SourceInput> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const value: SourceInput = {
    kind: kindOf(raw.kind, problems),
    title: requiredText(raw.title, LIMITS.sourceTitle, 'title', problems),
    url: httpUrl(raw.url, LIMITS.url, 'url', problems),
    watch: watchOf(raw.watch, problems),
  };
  const watchNote = watchNoteOf(raw.watchNote, problems);
  return done(watchNote ? { ...value, watchNote } : value, problems);
};

export const parseSourcePatch = (raw: unknown): Parsed<SourcePatch> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const patch: { -readonly [K in keyof SourcePatch]: SourcePatch[K] } = {};
  if (raw.kind !== undefined) patch.kind = kindOf(raw.kind, problems);
  if (raw.title !== undefined) {
    patch.title = requiredText(
      raw.title,
      LIMITS.sourceTitle,
      'title',
      problems,
    );
  }
  if (raw.url !== undefined) {
    patch.url = httpUrl(raw.url, LIMITS.url, 'url', problems);
  }
  if (raw.watch !== undefined) patch.watch = watchOf(raw.watch, problems);
  // watchNote '' limpa a nota.
  if (raw.watchNote !== undefined) {
    patch.watchNote = watchNoteOf(raw.watchNote, problems);
  }
  if (!Object.keys(patch).length && !problems.length) {
    problems.push(
      'nenhum campo para editar (kind, title, url, watch, watchNote)',
    );
  }
  return done(patch, problems);
};

export const parseSeenInput = (raw: unknown): Parsed<SeenInput> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const sourceId = requiredText(raw.sourceId, 80, 'sourceId', problems);
  const error = optionalText(raw.error, LIMITS.error, 'error', problems);
  return done({ sourceId, ...(error ? { error } : {}) }, problems);
};

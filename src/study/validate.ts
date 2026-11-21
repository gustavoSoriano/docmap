// Validação pura de tudo que entra no módulo (IA publica, UI grava progresso).
// Nunca lança: devolve { ok:false, problems } para virar 422 legível.

import { LIMITS } from './limits.ts';
import type {
  AddSectionsInput,
  Parsed,
  PublishInput,
  SectionInput,
  SectionPatch,
} from './types.ts';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

const str = (
  v: unknown,
  max: number,
  label: string,
  problems: string[],
): string => {
  if (typeof v !== 'string' || v.trim() === '') {
    problems.push(`${label} é obrigatório (texto não vazio)`);
    return '';
  }
  if (v.length > max) problems.push(`${label} passa de ${max} caracteres`);
  return v.trim();
};

const strList = (
  v: unknown,
  max: number,
  maxLen: number,
  label: string,
  problems: string[],
): readonly string[] => {
  if (!Array.isArray(v) || v.length === 0) {
    problems.push(`${label} deve ser uma lista com ao menos 1 item`);
    return [];
  }
  if (v.length > max) problems.push(`${label} passa de ${max} itens`);
  return v.map((item, i) => str(item, maxLen, `${label}[${i}]`, problems));
};

const parseSection = (
  raw: unknown,
  label: string,
  problems: string[],
): SectionInput => {
  if (!isRecord(raw)) {
    problems.push(`${label} deve ser um objeto`);
    return { heading: '', body: [], keyPoints: [] };
  }
  const id = raw.id;
  if (id !== undefined && (typeof id !== 'string' || !ID_RE.test(id))) {
    problems.push(`${label}.id deve casar ${ID_RE}`);
  }
  const reason = raw.reason;
  if (
    reason !== undefined &&
    (typeof reason !== 'string' || reason.length > LIMITS.reason)
  ) {
    problems.push(`${label}.reason deve ser texto até ${LIMITS.reason}`);
  }
  return {
    ...(typeof id === 'string' ? { id } : {}),
    heading: str(raw.heading, LIMITS.heading, `${label}.heading`, problems),
    body: strList(
      raw.body,
      LIMITS.bodyLines,
      LIMITS.bodyLine,
      `${label}.body`,
      problems,
    ),
    keyPoints: strList(
      raw.keyPoints,
      LIMITS.keyPoints,
      LIMITS.keyPoint,
      `${label}.keyPoints`,
      problems,
    ),
    ...(typeof reason === 'string' ? { reason: reason.trim() } : {}),
  };
};

const sectionList = (
  raw: unknown,
  label: string,
  problems: string[],
): readonly SectionInput[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    problems.push(`${label} deve ser uma lista com ao menos 1 seção`);
    return [];
  }
  if (raw.length > LIMITS.sections) {
    problems.push(`${label} passa de ${LIMITS.sections} seções`);
  }
  return raw.map((s, i) => parseSection(s, `${label}[${i}]`, problems));
};

const done = <T>(value: T, problems: string[]): Parsed<T> =>
  problems.length ? { ok: false, problems } : { ok: true, value };

export const parsePublish = (raw: unknown): Parsed<PublishInput> => {
  const problems: string[] = [];
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const title = str(raw.title, LIMITS.title, 'title', problems);
  const sections = sectionList(raw.sections, 'sections', problems);
  return done({ title, sections }, problems);
};

export const parseAddSections = (raw: unknown): Parsed<AddSectionsInput> => {
  const problems: string[] = [];
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const sections = sectionList(raw.sections, 'sections', problems);
  const afterId = raw.afterId;
  if (afterId !== undefined && typeof afterId !== 'string') {
    problems.push('afterId deve ser texto');
  }
  return done(
    { sections, ...(typeof afterId === 'string' ? { afterId } : {}) },
    problems,
  );
};

export const parseSectionPatch = (raw: unknown): Parsed<SectionPatch> => {
  const problems: string[] = [];
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const patch: { -readonly [K in keyof SectionPatch]: SectionPatch[K] } = {};
  if (raw.heading !== undefined) {
    patch.heading = str(raw.heading, LIMITS.heading, 'heading', problems);
  }
  if (raw.body !== undefined) {
    patch.body = strList(
      raw.body,
      LIMITS.bodyLines,
      LIMITS.bodyLine,
      'body',
      problems,
    );
  }
  if (raw.keyPoints !== undefined) {
    patch.keyPoints = strList(
      raw.keyPoints,
      LIMITS.keyPoints,
      LIMITS.keyPoint,
      'keyPoints',
      problems,
    );
  }
  if (raw.reason !== undefined) {
    patch.reason = str(raw.reason, LIMITS.reason, 'reason', problems);
  }
  if (Object.keys(patch).length === 0) {
    problems.push('nenhum campo para editar');
  }
  return done(patch, problems);
};

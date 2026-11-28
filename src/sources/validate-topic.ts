// Validação pura do tema (criar e editar).

import { normalizeTags } from '../tags/normalize.ts';
import { LIMITS } from './limits.ts';
import type { Parsed, TopicInput, TopicPatch } from './types.ts';
import {
  done,
  isRecord,
  optionalText,
  requiredText,
  textList,
} from './validate-common.ts';

const tagsOf = (v: unknown, problems: string[]): readonly string[] => {
  const raw = textList(v, LIMITS.tags, LIMITS.tag, 'tags', problems);
  return normalizeTags(raw);
};

export const parseTopicInput = (raw: unknown): Parsed<TopicInput> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const value: TopicInput = {
    title: requiredText(raw.title, LIMITS.title, 'title', problems),
    description: optionalText(
      raw.description,
      LIMITS.description,
      'description',
      problems,
    ),
    tags: tagsOf(raw.tags, problems),
    guardrails: textList(
      raw.guardrails,
      LIMITS.guardrails,
      LIMITS.guardrail,
      'guardrails',
      problems,
    ),
  };
  return done(value, problems);
};

export const parseTopicPatch = (raw: unknown): Parsed<TopicPatch> => {
  if (!isRecord(raw)) return { ok: false, problems: ['corpo deve ser objeto'] };
  const problems: string[] = [];
  const patch: { -readonly [K in keyof TopicPatch]: TopicPatch[K] } = {};
  if (raw.title !== undefined) {
    patch.title = requiredText(raw.title, LIMITS.title, 'title', problems);
  }
  if (raw.description !== undefined) {
    patch.description = optionalText(
      raw.description,
      LIMITS.description,
      'description',
      problems,
    );
  }
  if (raw.tags !== undefined) patch.tags = tagsOf(raw.tags, problems);
  if (raw.guardrails !== undefined) {
    patch.guardrails = textList(
      raw.guardrails,
      LIMITS.guardrails,
      LIMITS.guardrail,
      'guardrails',
      problems,
    );
  }
  if (!Object.keys(patch).length && !problems.length) {
    problems.push(
      'nenhum campo para editar (title, description, tags, guardrails)',
    );
  }
  return done(patch, problems);
};

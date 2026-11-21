// Transformações puras de sessão: cada função devolve uma sessão nova.
// O único lugar que guarda estado é sessions.ts.

import { blankProgress } from './progress.ts';
import type {
  PublishInput,
  SectionInput,
  SectionPatch,
  SectionProgress,
  StudySection,
  StudySession,
} from './types.ts';

export const slugify = (text: string): string =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 's';

export type IdResult =
  | { readonly ok: true; readonly ids: readonly string[] }
  | { readonly ok: false; readonly duplicate: string };

// Ids explícitos têm prioridade; os demais viram slug do título, sem colisão.
export const assignIds = (
  inputs: readonly SectionInput[],
  taken: ReadonlySet<string>,
): IdResult => {
  const used = new Set(taken);
  for (const { id } of inputs) {
    if (id === undefined) continue;
    if (used.has(id)) return { ok: false, duplicate: id };
    used.add(id);
  }
  const ids = inputs.map((input) => {
    if (input.id !== undefined) return input.id;
    const base = slugify(input.heading);
    let id = base;
    for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
    used.add(id);
    return id;
  });
  return { ok: true, ids };
};

const makeSection = (
  input: SectionInput,
  id: string,
  now: string,
): StudySection => ({
  id,
  heading: input.heading,
  body: input.body,
  keyPoints: input.keyPoints,
  kind: input.reason ? 'reinforcement' : 'base',
  ...(input.reason ? { reason: input.reason } : {}),
  addedAt: now,
  updatedAt: now,
});

const withSections = (
  base: Pick<StudySession, 'sections' | 'progress'>,
  inputs: readonly SectionInput[],
  ids: readonly string[],
  now: string,
): Pick<StudySession, 'sections' | 'progress'> => ({
  sections: {
    ...base.sections,
    ...Object.fromEntries(
      inputs.map((input, i) => [ids[i], makeSection(input, ids[i], now)]),
    ),
  },
  progress: {
    ...base.progress,
    ...Object.fromEntries(ids.map((id) => [id, blankProgress(now)])),
  },
});

export const newSession = (
  id: string,
  input: PublishInput,
  ids: readonly string[],
  now: string,
): StudySession => ({
  id,
  title: input.title,
  order: ids,
  ...withSections({ sections: {}, progress: {} }, input.sections, ids, now),
  createdAt: now,
  updatedAt: now,
  rev: 1,
  contentRev: 1,
});

export const insertSections = (
  session: StudySession,
  inputs: readonly SectionInput[],
  ids: readonly string[],
  afterId: string | undefined,
  now: string,
): StudySession => {
  const at = afterId === undefined
    ? session.order.length
    : session.order.indexOf(afterId) + 1;
  return {
    ...session,
    ...withSections(session, inputs, ids, now),
    order: [...session.order.slice(0, at), ...ids, ...session.order.slice(at)],
    updatedAt: now,
    rev: session.rev + 1,
    contentRev: session.contentRev + 1,
  };
};

export const editSection = (
  session: StudySession,
  sectionId: string,
  patch: SectionPatch,
  now: string,
): StudySession => ({
  ...session,
  sections: {
    ...session.sections,
    [sectionId]: { ...session.sections[sectionId], ...patch, updatedAt: now },
  },
  updatedAt: now,
  rev: session.rev + 1,
  contentRev: session.contentRev + 1,
});

export const withProgress = (
  session: StudySession,
  sectionId: string,
  next: SectionProgress,
): StudySession => ({
  ...session,
  progress: { ...session.progress, [sectionId]: next },
  updatedAt: next.updatedAt,
  rev: session.rev + 1,
});

export const withClearedProgress = (
  session: StudySession,
  now: string,
): StudySession => ({
  ...session,
  progress: Object.fromEntries(
    session.order.map((id) => [id, blankProgress(now)]),
  ),
  updatedAt: now,
  rev: session.rev + 1,
});

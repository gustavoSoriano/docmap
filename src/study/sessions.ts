// Única fonte de estado do módulo: as sessões vivem na memória do processo.
// Não há KV, não há backup. Sessão parada por 12 h some; o teto é de 20.

import { LIMITS } from './limits.ts';
import {
  assignIds,
  editSection,
  insertSections,
  newSession,
  withClearedProgress,
  withProgress,
} from './build.ts';
import { mergeProgress } from './progress.ts';
import { notifyStudy } from './watch.ts';
import type {
  AddSectionsInput,
  ProgressPatch,
  PublishInput,
  SectionPatch,
  SectionProgress,
  StudySession,
} from './types.ts';

export type StoreError =
  | 'not_found'
  | 'section_not_found'
  | 'duplicate_id'
  | 'bad_after'
  | 'too_many_sections';

export type StoreResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: StoreError; readonly detail?: string };

const store = new Map<string, StudySession>();

const fail = (code: StoreError, detail?: string) =>
  ({ ok: false, code, ...(detail ? { detail } : {}) }) as const;

const commit = (session: StudySession): StudySession => {
  store.set(session.id, session);
  notifyStudy(session.id);
  return session;
};

export const sweepIdle = (nowMs = Date.now()): number => {
  let removed = 0;
  for (const [id, s] of store) {
    if (nowMs - Date.parse(s.updatedAt) > LIMITS.idleMs) {
      store.delete(id);
      notifyStudy(id);
      removed += 1;
    }
  }
  return removed;
};

// Empates (mesmo milissegundo) seguem a ordem de criação: o mais novo primeiro.
const newest = (): StudySession[] =>
  [...store.values()].reverse().sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

const oldest = (): StudySession | undefined => {
  let found: StudySession | undefined;
  for (const s of store.values()) {
    if (!found || s.updatedAt < found.updatedAt) found = s;
  }
  return found;
};

export const listSessions = (): readonly StudySession[] => {
  sweepIdle();
  return newest();
};

export const getSession = (id: string): StudySession | undefined => {
  sweepIdle();
  return store.get(id);
};

export const publishSession = (
  input: PublishInput,
): StoreResult<StudySession> => {
  sweepIdle();
  const ids = assignIds(input.sections, new Set());
  if (!ids.ok) return fail('duplicate_id', ids.duplicate);
  if (store.size >= LIMITS.sessions) {
    const stale = oldest();
    if (stale) removeSession(stale.id);
  }
  const now = new Date().toISOString();
  return {
    ok: true,
    value: commit(newSession(crypto.randomUUID(), input, ids.ids, now)),
  };
};

export const appendSections = (
  id: string,
  input: AddSectionsInput,
): StoreResult<{ session: StudySession; ids: readonly string[] }> => {
  const session = getSession(id);
  if (!session) return fail('not_found');
  if (input.afterId !== undefined && !session.order.includes(input.afterId)) {
    return fail('bad_after', input.afterId);
  }
  if (session.order.length + input.sections.length > LIMITS.sections) {
    return fail('too_many_sections');
  }
  const ids = assignIds(input.sections, new Set(session.order));
  if (!ids.ok) return fail('duplicate_id', ids.duplicate);
  const now = new Date().toISOString();
  const next = insertSections(
    session,
    input.sections,
    ids.ids,
    input.afterId,
    now,
  );
  return { ok: true, value: { session: commit(next), ids: ids.ids } };
};

export const patchSection = (
  id: string,
  sectionId: string,
  patch: SectionPatch,
): StoreResult<StudySession> => {
  const session = getSession(id);
  if (!session) return fail('not_found');
  if (!session.sections[sectionId]) return fail('section_not_found');
  const next = editSection(
    session,
    sectionId,
    patch,
    new Date().toISOString(),
  );
  return { ok: true, value: commit(next) };
};

export const saveProgress = (
  id: string,
  sectionId: string,
  patch: ProgressPatch,
): StoreResult<{ session: StudySession; progress: SectionProgress }> => {
  const session = getSession(id);
  if (!session) return fail('not_found');
  const section = session.sections[sectionId];
  if (!section) return fail('section_not_found');
  const merged = mergeProgress(
    session.progress[sectionId],
    patch,
    section.keyPoints.length,
    new Date().toISOString(),
  );
  return {
    ok: true,
    value: {
      session: commit(withProgress(session, sectionId, merged)),
      progress: merged,
    },
  };
};

export const clearProgress = (id: string): StoreResult<StudySession> => {
  const session = getSession(id);
  if (!session) return fail('not_found');
  return {
    ok: true,
    value: commit(withClearedProgress(session, new Date().toISOString())),
  };
};

export const removeSession = (id: string): boolean => {
  const existed = store.delete(id);
  if (existed) notifyStudy(id);
  return existed;
};

// Só para testes: limpa o estado em memória.
export const resetStudyForTests = (): void => store.clear();

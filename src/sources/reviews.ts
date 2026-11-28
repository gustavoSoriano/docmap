// Regras puras do parecer: montagem, checagens e anotação dos registros.

import { dayKey } from '../monitors/time.ts';
import type {
  EntryStatusFilter,
  ReviewInput,
  SourceEntry,
  SourceReview,
} from './types.ts';

export const buildReview = (
  topicId: string,
  input: ReviewInput,
  id: string,
  nowMs: number,
): SourceReview => ({
  id,
  topicId,
  at: new Date(nowMs).toISOString(),
  day: dayKey(nowMs),
  entryIds: input.entryIds,
  verdict: input.verdict,
  comment: input.comment,
  status: 'current',
  ...(input.supersedes ? { supersedes: input.supersedes } : {}),
});

// Todo registro apontado precisa existir e ser do MESMO tema.
export const checkReviewEntries = (
  topicId: string,
  entryIds: readonly string[],
  found: readonly (SourceEntry | null)[],
): readonly string[] =>
  entryIds.flatMap((id, i) => {
    const entry = found[i];
    if (!entry) return [`entryIds: registro ${id} não existe`];
    if (entry.topicId !== topicId) {
      return [`entryIds: registro ${id} é de outro tema`];
    }
    return [];
  });

export const checkReviewSupersede = (
  topicId: string,
  targetId: string,
  target: SourceReview | null,
): string | null => {
  if (!target) return `supersedes: parecer ${targetId} não existe`;
  if (target.topicId !== topicId) {
    return `supersedes: parecer ${targetId} é de outro tema`;
  }
  if (target.status === 'obsolete') {
    return `supersedes: parecer ${targetId} já é obsoleto (substituído por ${
      target.supersededBy ?? '?'
    })`;
  }
  return null;
};

export const markReviewObsolete = (
  target: SourceReview,
  byId: string,
): SourceReview => ({ ...target, status: 'obsolete', supersededBy: byId });

export const filterReviews = (
  reviews: readonly SourceReview[],
  status: EntryStatusFilter,
  since?: string,
): readonly SourceReview[] =>
  reviews
    .filter((r) => status === 'all' || r.status === status)
    .filter((r) => !since || r.at > since)
    .slice()
    .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));

// entryId → pareceres VIGENTES que o citam (o parecer só anota).
export const reviewsByEntry = (
  reviews: readonly SourceReview[],
): ReadonlyMap<string, readonly SourceReview[]> => {
  const map = new Map<string, SourceReview[]>();
  for (const r of reviews) {
    if (r.status !== 'current') continue;
    for (const id of r.entryIds) map.set(id, [...(map.get(id) ?? []), r]);
  }
  return map;
};

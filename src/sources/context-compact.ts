// Formas compactas usadas pelo contexto (puro).

import { attentionOf } from './attention.ts';
import type { SourceEntry, SourceReview } from './types.ts';

export type ReviewNote = { readonly id: string; readonly verdict: string };

// `withAttention` = false para a IA registradora (a triagem é do humano).
export const compactEntry = (
  e: SourceEntry,
  notes?: readonly ReviewNote[],
  withAttention = true,
) => ({
  id: e.id,
  sourceId: e.sourceId,
  at: e.at,
  summary: e.summary,
  refUrl: e.refUrl,
  status: e.status,
  ...(withAttention && attentionOf(e) !== 'info'
    ? { attention: attentionOf(e) }
    : {}),
  ...(e.supersedes ? { supersedes: e.supersedes } : {}),
  ...(e.supersededBy ? { supersededBy: e.supersededBy } : {}),
  hasRaw: e.hasRaw,
  // Pareceres vigentes que citam este registro (veredito humano).
  ...(notes?.length ? { reviews: notes } : {}),
});

export const compactReview = (r: SourceReview) => ({
  id: r.id,
  at: r.at,
  entryIds: r.entryIds,
  verdict: r.verdict,
  comment: r.comment,
  status: r.status,
  ...(r.supersedes ? { supersedes: r.supersedes } : {}),
  ...(r.supersededBy ? { supersededBy: r.supersededBy } : {}),
});

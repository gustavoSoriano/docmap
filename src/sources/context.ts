// Contexto compacto que cada sessão lê — função pura.
// Vigentes por fonte + o que mudou desde um cursor (`since`), com recorte
// opcional por dia ou por fonte. `cursor` é o `since` da próxima leitura.
// `role` filtra os guardrails pelo papel (sem prefixo; sem role = todos,
// como gravados). Pareceres entram para o consumo (e sem role), nunca para
// a registradora: ela não lê nem considera pareceres.

import { entryNeedsAttention } from './attention.ts';
import { compactEntry, compactReview } from './context-compact.ts';
import { guardrailsFor, LOCKED_GUARDRAILS } from './defaults.ts';
import type { PromptRole } from './defaults.ts';
import { LIMITS } from './limits.ts';
import { filterReviews, reviewsByEntry } from './reviews.ts';
import { viewSource } from './state.ts';
import type {
  EntryQuery,
  Source,
  SourceEntry,
  SourceReview,
  SourceTopic,
} from './types.ts';

export type ContextQuery = Pick<EntryQuery, 'day' | 'source' | 'since'> & {
  readonly role?: PromptRole;
};

const newestFirst = (a: SourceEntry, b: SourceEntry): number =>
  b.at.localeCompare(a.at) || b.id.localeCompare(a.id);

const inScope = (e: SourceEntry, q: ContextQuery) =>
  (!q.day || e.day === q.day) && (!q.source || e.sourceId === q.source);

const guardrailsOf = (topic: SourceTopic, role?: PromptRole) =>
  role
    ? {
      guardrails: guardrailsFor(role, topic.guardrails),
      lockedGuardrails: LOCKED_GUARDRAILS[role],
    }
    : { guardrails: topic.guardrails, lockedGuardrails: LOCKED_GUARDRAILS };

export const buildContext = (
  topic: SourceTopic,
  sources: readonly Source[],
  entries: readonly SourceEntry[],
  reviews: readonly SourceReview[],
  query: ContextQuery,
  nowMs: number,
) => {
  const scoped = entries.filter((e) => inScope(e, query)).sort(newestFirst);
  const current = scoped.filter((e) => e.status === 'current');
  const changes = query.since
    ? scoped.filter((e) => e.at > (query.since ?? ''))
    : [];
  const withReviews = query.role !== 'recorder';
  const ids = new Set(scoped.map((e) => e.id));
  const relevant = reviews.filter((r) =>
    !(query.day || query.source) || r.entryIds.some((id) => ids.has(id))
  );
  const byEntry = reviewsByEntry(relevant);
  const notesOf = (e: SourceEntry) =>
    withReviews
      ? (byEntry.get(e.id) ?? []).map((r) => ({ id: r.id, verdict: r.verdict }))
      : undefined;
  const compact = (e: SourceEntry) => compactEntry(e, notesOf(e), withReviews);
  return {
    topic: {
      id: topic.id,
      title: topic.title,
      description: topic.description,
      tags: topic.tags,
      ...guardrailsOf(topic, query.role),
    },
    generatedAt: new Date(nowMs).toISOString(),
    cursor: new Date(nowMs).toISOString(),
    filters: { ...query },
    sources: sources
      .filter((s) => !query.source || s.id === query.source)
      .map((s) => {
        const view = viewSource(s, nowMs);
        const mine = current.filter((e) => e.sourceId === s.id);
        return {
          id: s.id,
          kind: s.kind,
          title: s.title,
          url: s.url,
          watch: view.watch,
          ...(view.watchNote ? { watchNote: view.watchNote } : {}),
          state: view.state,
          lastSeenAt: s.lastSeenAt,
          lastChangeAt: s.lastChangeAt,
          ...(s.lastError ? { lastError: s.lastError } : {}),
          current: mine.slice(0, LIMITS.contextPerSource).map(compact),
          currentTotal: mine.length,
        };
      }),
    // O que o humano marcou ou a IA sinalizou como pendente de atenção.
    ...(withReviews
      ? { attention: scoped.filter(entryNeedsAttention).map(compact) }
      : {}),
    changes: changes.slice(0, LIMITS.contextChanges).map(compact),
    changesTotal: changes.length,
    ...(withReviews
      ? {
        reviews: filterReviews(relevant, 'current').map(compactReview),
        ...(query.since
          ? {
            reviewChanges: filterReviews(relevant, 'all', query.since).map(
              compactReview,
            ),
          }
          : {}),
      }
      : {}),
    totals: {
      current: current.length,
      obsolete: scoped.length - current.length,
    },
  };
};

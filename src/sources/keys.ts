// Chaves do Deno KV do módulo (documentadas no CLAUDE.md).
//
// O registro principal é particionado por DIA dentro do tema:
//   ["source_entries", topicId, day, at, entryId] → SourceEntry
// Ler um dia é um prefixo; o `at` na chave mantém a ordem cronológica.
// Índices leves (só EntryRef) evitam varrer todos os dias:
//   por id, por fonte (ordenado por at) e por tema (ordenado por at, p/ since).

const GLOBAL = '_global_';

export const TOPIC_PREFIX = ['source_topics', GLOBAL] as const;
export const topicKey = (id: string) => ['source_topics', GLOBAL, id] as const;

export const SOURCE_ALL_PREFIX = ['source_items'] as const;
export const sourcePrefix = (topicId: string) =>
  ['source_items', topicId] as const;
export const sourceKey = (topicId: string, sourceId: string) =>
  ['source_items', topicId, sourceId] as const;

export const entriesPrefix = (topicId: string) =>
  ['source_entries', topicId] as const;
export const entriesDayPrefix = (topicId: string, day: string) =>
  ['source_entries', topicId, day] as const;
export const entryKey = (
  topicId: string,
  day: string,
  at: string,
  entryId: string,
) => ['source_entries', topicId, day, at, entryId] as const;

export const entryIdKey = (entryId: string) =>
  ['source_entry_ids', entryId] as const;

export const bySourceTopicPrefix = (topicId: string) =>
  ['source_entries_by_source', topicId] as const;
export const bySourcePrefix = (topicId: string, sourceId: string) =>
  ['source_entries_by_source', topicId, sourceId] as const;
export const bySourceKey = (
  topicId: string,
  sourceId: string,
  at: string,
  entryId: string,
) => ['source_entries_by_source', topicId, sourceId, at, entryId] as const;

export const byTopicPrefix = (topicId: string) =>
  ['source_entries_by_topic', topicId] as const;
export const byTopicKey = (topicId: string, at: string, entryId: string) =>
  ['source_entries_by_topic', topicId, at, entryId] as const;

// ════ Pareceres (review humana) — mesmo princípio dos registros ════
//   ["source_reviews", topicId, day, at, reviewId] → SourceReview
//   índices leves (ReviewRef): por id, por registro apontado e por tema.
export const reviewsPrefix = (topicId: string) =>
  ['source_reviews', topicId] as const;
export const reviewKey = (
  topicId: string,
  day: string,
  at: string,
  reviewId: string,
) => ['source_reviews', topicId, day, at, reviewId] as const;
export const reviewIdKey = (reviewId: string) =>
  ['source_review_ids', reviewId] as const;
export const reviewsByEntryTopicPrefix = (topicId: string) =>
  ['source_reviews_by_entry', topicId] as const;
export const reviewByEntryKey = (
  topicId: string,
  entryId: string,
  at: string,
  reviewId: string,
) => ['source_reviews_by_entry', topicId, entryId, at, reviewId] as const;
export const reviewsByTopicPrefix = (topicId: string) =>
  ['source_reviews_by_topic', topicId] as const;
export const reviewByTopicKey = (topicId: string, at: string, id: string) =>
  ['source_reviews_by_topic', topicId, at, id] as const;

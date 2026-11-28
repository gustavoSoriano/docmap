// CRUD do tema (KV). Fontes ficam em chaves próprias (store-sources.ts) e
// o histórico em store-entries.ts — o tema não cresce com eles.

import {
  bySourceTopicPrefix,
  byTopicPrefix,
  entriesPrefix,
  entryIdKey,
  reviewIdKey,
  reviewsByEntryTopicPrefix,
  reviewsByTopicPrefix,
  reviewsPrefix,
  sourcePrefix,
  TOPIC_PREFIX,
  topicKey,
} from './keys.ts';
import type {
  SourceEntry,
  SourceReview,
  SourceTopic,
  TopicInput,
  TopicPatch,
} from './types.ts';

export const listValues = async <T>(
  kv: Deno.Kv,
  prefix: Deno.KvKey,
): Promise<T[]> => {
  const out: T[] = [];
  for await (const entry of kv.list<T>({ prefix })) out.push(entry.value);
  return out;
};

export const listTopics = async (kv: Deno.Kv): Promise<SourceTopic[]> =>
  (await listValues<SourceTopic>(kv, TOPIC_PREFIX))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export const getTopic = async (
  kv: Deno.Kv,
  id: string,
): Promise<SourceTopic | null> =>
  (await kv.get<SourceTopic>(topicKey(id))).value;

export const createTopic = async (
  kv: Deno.Kv,
  input: TopicInput,
  nowMs: number,
): Promise<SourceTopic> => {
  const stamp = new Date(nowMs).toISOString();
  const topic: SourceTopic = {
    id: crypto.randomUUID(),
    ...input,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await kv.set(topicKey(topic.id), topic);
  return topic;
};

export const updateTopic = async (
  kv: Deno.Kv,
  existing: SourceTopic,
  patch: TopicPatch,
  nowMs: number,
): Promise<SourceTopic> => {
  const updated: SourceTopic = {
    ...existing,
    ...patch,
    updatedAt: new Date(nowMs).toISOString(),
  };
  await kv.set(topicKey(existing.id), updated);
  return updated;
};

// Remove o tema inteiro: fontes, registros e índices (arquivos raw: handler).
export const deleteTopic = async (kv: Deno.Kv, id: string): Promise<void> => {
  for await (const e of kv.list<SourceEntry>({ prefix: entriesPrefix(id) })) {
    await kv.delete(entryIdKey(e.value.id));
    await kv.delete(e.key);
  }
  for await (const r of kv.list<SourceReview>({ prefix: reviewsPrefix(id) })) {
    await kv.delete(reviewIdKey(r.value.id));
    await kv.delete(r.key);
  }
  const prefixes = [
    sourcePrefix(id),
    byTopicPrefix(id),
    bySourceTopicPrefix(id),
    reviewsByTopicPrefix(id),
    reviewsByEntryTopicPrefix(id),
  ];
  for (const prefix of prefixes) {
    for await (const e of kv.list({ prefix })) await kv.delete(e.key);
  }
  await kv.delete(topicKey(id));
};

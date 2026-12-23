// Leitura do histórico escolhendo o caminho mais barato:
//   day    → prefixo da partição do dia
//   source → índice por fonte (a partir de since, se houver)
//   since  → índice por tema a partir do cursor
//   nada   → todas as partições do tema
// Os filtros finais (status, limite, ordem) ficam em entries.ts (puro).

import {
  bySourcePrefix,
  byTopicPrefix,
  entriesDayPrefix,
  entriesPrefix,
  entryKey,
  reviewsByTopicPrefix,
  sourcePrefix,
} from './keys.ts';
import { listValues } from './store-topics.ts';
import type {
  EntryQuery,
  EntryRef,
  ReviewRef,
  Source,
  SourceEntry,
} from './types.ts';

// Stamp de mudança do tema: o mais recente entre o próprio tema, o último
// registro, o último parecer e a última alteração de fonte. É o que as
// trilhas usam para dizer "esta fonte referenciada mudou".
export const topicChangeStamp = async (
  kv: Deno.Kv,
  topicId: string,
  topicUpdatedAt: string,
): Promise<string> => {
  let latest = topicUpdatedAt;
  const bump = (at: string | undefined) => {
    if (at && at > latest) latest = at;
  };
  for await (
    const e of kv.list<EntryRef>({ prefix: byTopicPrefix(topicId) }, {
      reverse: true,
      limit: 1,
    })
  ) bump(e.value?.at);
  for await (
    const e of kv.list<ReviewRef>({ prefix: reviewsByTopicPrefix(topicId) }, {
      reverse: true,
      limit: 1,
    })
  ) bump(e.value?.at);
  for await (const e of kv.list<Source>({ prefix: sourcePrefix(topicId) })) {
    bump(e.value?.updatedAt);
  }
  return latest;
};

type Scope = Pick<EntryQuery, 'day' | 'source' | 'since'>;

const refsFrom = async (
  kv: Deno.Kv,
  prefix: Deno.KvKey,
  since?: string,
): Promise<{ id: string; ref: EntryRef }[]> => {
  const selector = since ? { prefix, start: [...prefix, since] } : { prefix };
  const out: { id: string; ref: EntryRef }[] = [];
  for await (const e of kv.list<EntryRef>(selector)) {
    out.push({ id: String(e.key[e.key.length - 1]), ref: e.value });
  }
  return out;
};

// getMany aceita no máximo 10 chaves por chamada.
const resolveRefs = async (
  kv: Deno.Kv,
  refs: readonly { id: string; ref: EntryRef }[],
): Promise<SourceEntry[]> => {
  const out: SourceEntry[] = [];
  for (let i = 0; i < refs.length; i += 10) {
    const keys = refs.slice(i, i + 10).map(({ id, ref }) =>
      entryKey(ref.topicId, ref.day, ref.at, id)
    );
    const found = await kv.getMany<SourceEntry[]>(keys);
    found.forEach((f, j) => {
      if (!f.value) {
        throw new Error(
          `índice aponta para registro ausente: ${String(keys[j])}`,
        );
      }
      out.push(f.value);
    });
  }
  return out;
};

export const loadEntries = async (
  kv: Deno.Kv,
  topicId: string,
  scope: Scope,
): Promise<SourceEntry[]> => {
  if (scope.day) {
    return await listValues<SourceEntry>(
      kv,
      entriesDayPrefix(topicId, scope.day),
    );
  }
  if (scope.source) {
    const prefix = bySourcePrefix(topicId, scope.source);
    return await resolveRefs(kv, await refsFrom(kv, prefix, scope.since));
  }
  if (scope.since) {
    const prefix = byTopicPrefix(topicId);
    return await resolveRefs(kv, await refsFrom(kv, prefix, scope.since));
  }
  return await listValues<SourceEntry>(kv, entriesPrefix(topicId));
};

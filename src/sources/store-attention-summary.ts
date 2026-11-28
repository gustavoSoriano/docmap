// Resumo de atenção por tema, derivado dos registros (nada é gravado).

import { summarizeAttention } from './attention.ts';
import type { AttentionSummary } from './attention.ts';
import { loadEntries } from './store-read.ts';
import type { SourceTopic } from './types.ts';

export const attentionOfTopic = async (
  kv: Deno.Kv,
  topicId: string,
): Promise<AttentionSummary> =>
  summarizeAttention(await loadEntries(kv, topicId, {}));

export const attentionByTopic = async (
  kv: Deno.Kv,
  topics: readonly SourceTopic[],
): Promise<ReadonlyMap<string, AttentionSummary>> =>
  new Map(
    await Promise.all(
      topics.map(async (t) =>
        [t.id, await attentionOfTopic(kv, t.id)] as const
      ),
    ),
  );

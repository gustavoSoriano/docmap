// Onde tags aparecem — tabela única de prefixos com tags, usada pela
// contagem de uso (derivada, nunca persistida) e pela gestão (reescrita em
// massa). Um domínio novo com tags exige UMA linha aqui.
import type { TagUsage, TagUsageKind } from './types.ts';

export type TaggedPrefix = {
  readonly prefix: Deno.KvKey;
  readonly kind: TagUsageKind;
  /** Posição do id do registro na chave (2 = depois de "_global_"; 1 = direto). */
  readonly idIndex: 1 | 2;
};

export const TAGGED_PREFIXES: readonly TaggedPrefix[] = [
  { prefix: ['notes', '_global_'], kind: 'note', idIndex: 2 },
  { prefix: ['tasks', '_global_'], kind: 'task', idIndex: 2 },
  { prefix: ['macros', '_global_'], kind: 'macro', idIndex: 2 },
  { prefix: ['podcasts', '_global_'], kind: 'podcast', idIndex: 2 },
  { prefix: ['favorites'], kind: 'favorite', idIndex: 1 },
  { prefix: ['skills', '_global_'], kind: 'skill', idIndex: 2 },
  { prefix: ['trilhas', '_global_'], kind: 'trilha', idIndex: 2 },
  { prefix: ['monitors', '_global_'], kind: 'monitor', idIndex: 2 },
  { prefix: ['agentchats', '_global_'], kind: 'agentchat', idIndex: 2 },
  { prefix: ['mock_collections'], kind: 'mock_collection', idIndex: 1 },
  { prefix: ['mocks_data'], kind: 'mock', idIndex: 2 },
  { prefix: ['source_topics', '_global_'], kind: 'source_topic', idIndex: 2 },
];

// Só confia em array de strings: registro restaurado de backup pode trazer
// qualquer coisa; dado ruim conta como "sem tags" em vez de quebrar.
export const tagsOfRaw = (value: unknown): readonly string[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === 'string' && !!t);
};

export type TagUsageIndex = Map<string, TagUsage>;

// Contagem de uso por slug. Custo proporcional ao tamanho do KV — igual ao
// que o grafo já faz a cada chamada.
export const collectTagUsage = async (kv: Deno.Kv): Promise<TagUsageIndex> => {
  const index: TagUsageIndex = new Map();
  const bump = (slug: string, kind: TagUsageKind) => {
    const current = index.get(slug) ?? { total: 0, byKind: {} };
    const byKind = {
      ...current.byKind,
      [kind]: (current.byKind[kind] ?? 0) + 1,
    };
    index.set(slug, { total: current.total + 1, byKind });
  };
  for (const { prefix, kind } of TAGGED_PREFIXES) {
    for await (const entry of kv.list<unknown>({ prefix })) {
      const value = entry.value as { tags?: unknown } | null;
      if (!value) continue;
      for (const slug of tagsOfRaw(value.tags)) bump(slug, kind);
    }
  }
  return index;
};

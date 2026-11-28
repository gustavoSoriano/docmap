// Regras puras do histórico: montagem do registro, supersede e filtros.
// Histórico é só-acrescentar: a única mutação é marcar o antigo obsoleto.

import { dayKey } from '../monitors/time.ts';
import type {
  EntryInput,
  EntryQuery,
  SourceEntry,
  SourceTopic,
} from './types.ts';

export const buildEntry = (
  topic: SourceTopic,
  input: EntryInput,
  id: string,
  nowMs: number,
): SourceEntry => ({
  id,
  topicId: topic.id,
  sourceId: input.sourceId,
  at: new Date(nowMs).toISOString(),
  day: dayKey(nowMs),
  summary: input.summary,
  refUrl: input.refUrl,
  status: 'current',
  attention: input.attention ?? 'info',
  ...(input.supersedes ? { supersedes: input.supersedes } : {}),
  hasRaw: input.raw !== undefined,
});

export type SupersedeCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly problem: string };

// O alvo precisa existir, ser do MESMO tema e ainda estar vigente.
export const checkSupersede = (
  topicId: string,
  targetId: string,
  target: SourceEntry | null,
): SupersedeCheck => {
  if (!target) {
    return {
      ok: false,
      problem: `supersedes: registro ${targetId} não existe`,
    };
  }
  if (target.topicId !== topicId) {
    return {
      ok: false,
      problem: `supersedes: registro ${targetId} é de outro tema`,
    };
  }
  if (target.status === 'obsolete') {
    return {
      ok: false,
      problem:
        `supersedes: registro ${targetId} já é obsoleto (substituído por ${
          target.supersededBy ?? '?'
        })`,
    };
  }
  return { ok: true };
};

export const markObsolete = (
  target: SourceEntry,
  byId: string,
): SourceEntry => ({ ...target, status: 'obsolete', supersededBy: byId });

const newestFirst = (a: SourceEntry, b: SourceEntry): number =>
  b.at.localeCompare(a.at) || b.id.localeCompare(a.id);

export const filterEntries = (
  entries: readonly SourceEntry[],
  query: EntryQuery,
): readonly SourceEntry[] =>
  entries
    .filter((e) => query.status === 'all' || e.status === query.status)
    .filter((e) => !query.day || e.day === query.day)
    .filter((e) => !query.source || e.sourceId === query.source)
    .filter((e) => !query.since || e.at > query.since)
    .slice()
    .sort(newestFirst)
    .slice(0, query.limit);

// Agrupa por dia (mais recente primeiro) — mesma ordem da linha do tempo.
export const groupByDay = (
  entries: readonly SourceEntry[],
): readonly {
  readonly day: string;
  readonly entries: readonly SourceEntry[];
}[] => {
  const days = new Map<string, SourceEntry[]>();
  for (const entry of entries.slice().sort(newestFirst)) {
    const list = days.get(entry.day) ?? [];
    list.push(entry);
    days.set(entry.day, list);
  }
  return [...days.entries()].map(([day, list]) => ({ day, entries: list }));
};

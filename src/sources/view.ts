// Montagem das respostas (puro): tema + fontes com estado derivado +
// guardrails travados + deep link + resumo para a sidebar.

import { DEFAULT_GUARDRAILS, LOCKED_GUARDRAILS } from './defaults.ts';
import { LIMITS, SOURCE_KINDS } from './limits.ts';
import { UI } from './prompt-common.ts';
import { viewSource } from './state.ts';
import { EMPTY_ATTENTION } from './attention.ts';
import type { AttentionSummary } from './attention.ts';
import type { Source, SourceTopic } from './types.ts';

export const deepLink = (topicId: string): string => `${UI}/#source/${topicId}`;

const latest = (values: readonly (string | null)[]): string | null =>
  values.filter((v): v is string => !!v).sort().at(-1) ?? null;

export const topicView = (
  topic: SourceTopic,
  sources: readonly Source[],
  nowMs: number,
  attention: AttentionSummary = EMPTY_ATTENTION,
) => {
  const views = sources.map((s) => viewSource(s, nowMs));
  const count = (state: string) =>
    views.filter((s) => s.state === state).length;
  return {
    ...topic,
    sources: views,
    lockedGuardrails: LOCKED_GUARDRAILS,
    deepLink: deepLink(topic.id),
    summary: {
      sources: views.length,
      changed: count('changed'),
      error: count('error'),
      pending: count('pending'),
      attention,
      lastChangeAt: latest(views.map((s) => s.lastChangeAt)),
      lastSeenAt: latest(views.map((s) => s.lastSeenAt)),
    },
  };
};

export const topicsView = (
  topics: readonly SourceTopic[],
  sources: readonly Source[],
  nowMs: number,
  attention: ReadonlyMap<string, AttentionSummary> = new Map(),
) =>
  topics
    .map((t) =>
      topicView(
        t,
        sources.filter((s) => s.topicId === t.id),
        nowMs,
        attention.get(t.id),
      )
    )
    // Mais ativo primeiro: última mudança numa fonte ou edição do tema.
    .sort((a, b) =>
      (latest([b.updatedAt, b.summary.lastChangeAt]) ?? '').localeCompare(
        latest([a.updatedAt, a.summary.lastChangeAt]) ?? '',
      )
    );

// O que a UI (e qualquer IA) precisa para montar um tema novo.
export const defaultsView = () => ({
  defaultGuardrails: DEFAULT_GUARDRAILS,
  lockedGuardrails: LOCKED_GUARDRAILS,
  kinds: SOURCE_KINDS,
  limits: { summary: LIMITS.summary, guardrails: LIMITS.guardrails },
});

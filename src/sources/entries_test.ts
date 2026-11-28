import { buildContext } from './context.ts';
import { guardrailsFor, withDefaultGuardrails } from './defaults.ts';
import {
  buildEntry,
  checkSupersede,
  filterEntries,
  groupByDay,
  markObsolete,
} from './entries.ts';
import { deriveSourceState } from './state.ts';
import type { Source, SourceEntry, SourceTopic } from './types.ts';
import { assert, assertEquals } from './test_helpers.ts';

const topic: SourceTopic = {
  id: 't1',
  title: 'contrato',
  description: '',
  tags: [],
  guardrails: withDefaultGuardrails([]),
  createdAt: '',
  updatedAt: '',
};

const source = (id: string, extra: Partial<Source> = {}): Source => ({
  id,
  topicId: 't1',
  kind: 'slack',
  title: id,
  url: 'https://x.com',
  lastSeenAt: null,
  lastChangeAt: null,
  createdAt: '',
  updatedAt: '',
  ...extra,
});

const at = (d: number, h: number) => new Date(2026, 10, d, h, 0).getTime();

const entry = (id: string, ms: number, sourceId = 's1'): SourceEntry =>
  buildEntry(
    topic,
    {
      sourceId,
      summary: id,
      refUrl: `https://x.com/${id}`,
    },
    id,
    ms,
  );

Deno.test('sources/entries: partição usa o dia local de `at`', () => {
  const late = entry('e1', new Date(2026, 10, 24, 23, 59).getTime());
  const early = entry('e2', new Date(2026, 10, 25, 0, 1).getTime());
  assertEquals([late.day, early.day], ['2026-11-24', '2026-11-25']);
  const days = groupByDay([late, early]).map((g) => g.day);
  assertEquals(days, ['2026-11-25', '2026-11-24'], 'mais recente primeiro');
});

Deno.test('sources/entries: supersede valida existência, tema e vigência', () => {
  const e1 = entry('e1', at(24, 10));
  assert(!checkSupersede('t1', 'nada', null).ok, 'inexistente');
  const other = { ...e1, topicId: 't2' };
  const cross = checkSupersede('t1', 'e1', other);
  assert(!cross.ok && cross.problem.includes('outro tema'), 'outro tema');
  const old = markObsolete(e1, 'e2');
  assertEquals([old.status, old.supersededBy], ['obsolete', 'e2']);
  const again = checkSupersede('t1', 'e1', old);
  assert(!again.ok && again.problem.includes('já é obsoleto'), 'já obsoleto');
  assert(checkSupersede('t1', 'e1', e1).ok, 'vigente do mesmo tema');
});

Deno.test('sources/entries: vigentes por padrão, all mostra tudo, since corta', () => {
  const e1 = markObsolete(entry('e1', at(24, 10)), 'e2');
  const e2 = entry('e2', at(25, 9));
  const e3 = entry('e3', at(25, 11), 's2');
  const all = [e1, e2, e3];
  const base = { status: 'current' as const, limit: 50 };
  assertEquals(filterEntries(all, base).map((e) => e.id), ['e3', 'e2']);
  assertEquals(
    filterEntries(all, { ...base, status: 'all' }).map((e) => e.id),
    ['e3', 'e2', 'e1'],
  );
  const since = new Date(at(25, 9)).toISOString();
  assertEquals(
    filterEntries(all, { ...base, since }).map((e) => e.id),
    ['e3'],
    'since é estritamente depois',
  );
  assertEquals(
    filterEntries(all, { ...base, status: 'all', day: '2026-11-24' }).map((e) =>
      e.id
    ),
    ['e1'],
  );
});

Deno.test('sources/context: vigentes por fonte + mudanças desde o cursor', () => {
  const e1 = markObsolete(entry('e1', at(24, 10)), 'e2');
  const e2 = { ...entry('e2', at(25, 9)), supersedes: 'e1' };
  const e3 = entry('e3', at(25, 11), 's2');
  const now = at(25, 12);
  const ctx = buildContext(
    topic,
    [source('s1'), source('s2')],
    [e1, e2, e3],
    [],
    {
      since: new Date(at(25, 10)).toISOString(),
      role: 'consumer',
    },
    now,
  );
  assertEquals(ctx.sources.map((s) => s.current.map((c) => c.id)), [
    ['e2'],
    ['e3'],
  ]);
  assertEquals(ctx.changes.map((c) => c.id), ['e3']);
  assertEquals(ctx.totals, { current: 2, obsolete: 1 });
  assertEquals(ctx.cursor, new Date(now).toISOString());
  assert(
    ctx.topic.guardrails.some((g) => g.startsWith('Contradição')),
    'consumo recebe o guardrail de contradição sem o prefixo',
  );
  const bySource = buildContext(topic, [source('s1'), source('s2')], [e3], [], {
    source: 's2',
  }, now);
  assertEquals(bySource.sources.map((s) => s.id), ['s2']);
});

Deno.test('sources/defaults: guardrails por papel e sem duplicar', () => {
  const merged = withDefaultGuardrails(['minha regra', 'minha regra']);
  assertEquals(merged.filter((g) => g === 'minha regra').length, 1);
  const recorder = guardrailsFor('recorder', merged);
  assert(
    !recorder.some((g) => g.startsWith('Contradição')),
    'não vai ao registro',
  );
  assert(recorder.includes('minha regra'), 'sem prefixo vale para os dois');
});

Deno.test('sources/state: erro > mudou (24 h) > pendente > ok', () => {
  const now = at(25, 12);
  assertEquals(deriveSourceState(source('a'), now), 'pending');
  const seen = new Date(at(25, 11)).toISOString();
  assertEquals(deriveSourceState(source('a', { lastSeenAt: seen }), now), 'ok');
  const changed = source('a', { lastSeenAt: seen, lastChangeAt: seen });
  assertEquals(deriveSourceState(changed, now), 'changed');
  assertEquals(deriveSourceState(changed, at(27, 12)), 'ok', 'janela passou');
  const failed = { ...changed, lastError: 'timeout', lastErrorAt: seen };
  assertEquals(deriveSourceState(failed, now), 'error');
});

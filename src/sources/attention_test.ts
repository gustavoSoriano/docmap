import { summarizeAttention } from './attention.ts';
import {
  assert,
  assertEquals,
  type Json,
  seedTopic,
  withHarness,
} from './test_helpers.ts';
import type { SourceEntry } from './types.ts';

const entry = (over: Partial<SourceEntry>): SourceEntry => ({
  id: 'e',
  topicId: 't',
  sourceId: 's',
  at: '2026-11-24T10:00:00.000Z',
  day: '2026-11-24',
  summary: 'x',
  refUrl: 'https://x.com',
  status: 'current',
  hasRaw: false,
  ...over,
});

Deno.test('sources/attention: resumo conta só vigentes que pedem atenção', () => {
  const summary = summarizeAttention([
    entry({ id: '1', attention: 'risk' }),
    entry({ id: '2', attention: 'blocker' }),
    entry({ id: '3', attention: 'resolved' }),
    entry({ id: '4' }), // antigo, sem campo = info
    entry({ id: '5', attention: 'blocker', status: 'obsolete' }),
  ]);
  assertEquals(summary, { count: 2, top: 'blocker' });
  assertEquals(summarizeAttention([]), { count: 0, top: null });
});

Deno.test('sources/http: IA abre com attention, humano muda, IA não muda', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const base = `/sources/topics/${topicId}`;

    const bad = await h.callApi('POST', `${base}/entries`, {
      sourceId,
      summary: 'x',
      refUrl: 'https://x.com',
      attention: 'resolved', // triagem é do humano
    });
    assertEquals(bad.status, 422, bad.text);

    const created = await h.callApi('POST', `${base}/entries`, {
      sourceId,
      summary: 'acesso negado ao repo',
      refUrl: 'https://x.com/1',
      attention: 'blocker',
    });
    assertEquals(created.status, 201, created.text);
    const id = String((created.json.entry as Json).id);
    assertEquals((created.json.entry as Json).attention, 'blocker');

    const forbidden = await h.callApi(
      'PUT',
      `${base}/entries/${id}/attention`,
      { attention: 'resolved' },
    );
    assertEquals(forbidden.status, 403);

    const invalid = await h.call('PUT', `${base}/entries/${id}/attention`, {
      attention: 'qualquer',
    });
    assertEquals(invalid.status, 422);

    const changed = await h.call('PUT', `${base}/entries/${id}/attention`, {
      attention: 'reviewing',
    });
    assertEquals(changed.status, 200, changed.text);
    const after = await h.call('GET', `${base}/entries/${id}`);
    assertEquals(after.json.attention, 'reviewing');
    assertEquals(after.json.summary, 'acesso negado ao repo');
  });
});

Deno.test('sources/http: lista de temas e contexto destacam o que pede atenção', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const base = `/sources/topics/${topicId}`;
    const post = (summary: string, attention?: string) =>
      h.call('POST', `${base}/entries`, {
        sourceId,
        summary,
        refUrl: 'https://x.com/a',
        ...(attention ? { attention } : {}),
      });
    await post('só informação');
    const blocker = await post('travou o deploy', 'blocker');
    await post('pode atrasar', 'risk');

    const topics = await h.call('GET', '/sources/topics');
    const summary = ((topics.json as unknown as Json[])[0].summary) as Json;
    assertEquals(summary.attention, { count: 2, top: 'blocker' });

    const consumer = await h.call('GET', `${base}/context?role=consumer`);
    const list = consumer.json.attention as Json[];
    assertEquals(list.length, 2);
    assert(list.every((e) => e.attention !== 'info'), 'só pede atenção');

    const recorder = await h.call('GET', `${base}/context?role=recorder`);
    assert(
      recorder.json.attention === undefined,
      'registradora não vê triagem',
    );

    const id = String((blocker.json.entry as Json).id);
    await h.call('PUT', `${base}/entries/${id}/attention`, {
      attention: 'dismissed',
    });
    const after = await h.call('GET', '/sources/topics');
    const s2 = ((after.json as unknown as Json[])[0].summary) as Json;
    assertEquals(s2.attention, { count: 1, top: 'risk' });
  });
});

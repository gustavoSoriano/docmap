import { DEFAULT_GUARDRAILS } from './defaults.ts';
import { entriesDayPrefix } from './keys.ts';
import {
  assert,
  assertEquals,
  type Json,
  seedTopic,
  withHarness,
} from './test_helpers.ts';

const HOUR = 3_600_000;

Deno.test('sources/http: tema nasce com guardrails padrão (opt-out explícito)', async () => {
  await withHarness(async (h) => {
    const t = await h.call('POST', '/sources/topics', { title: 'a' });
    assertEquals(t.json.guardrails, DEFAULT_GUARDRAILS);
    const locked = t.json.lockedGuardrails as Json;
    assert((locked.recorder as string[]).length === 1, 'travado do registro');
    const plain = await h.call('POST', '/sources/topics', {
      title: 'b',
      guardrails: ['só esta'],
      defaultGuardrails: false,
    });
    assertEquals(plain.json.guardrails, ['só esta']);
  });
});

Deno.test('sources/http: entry sem refUrl é 422 com problems', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const res = await h.call('POST', `/sources/topics/${topicId}/entries`, {
      sourceId,
      summary: 'algo mudou',
    });
    assertEquals(res.status, 422);
    assert(
      (res.json.problems as string[]).some((p) => p.startsWith('refUrl')),
      res.text,
    );
    const ghost = await h.call('POST', `/sources/topics/${topicId}/entries`, {
      sourceId: 'nao-existe',
      summary: 'x',
      refUrl: 'https://x.com',
    });
    assertEquals(ghost.status, 422, 'sourceId inexistente');
  });
});

Deno.test('sources/http: supersede, partição por dia, filtros e raw', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const base = `/sources/topics/${topicId}`;
    const v1 = await h.call('POST', `${base}/entries`, {
      sourceId,
      summary: 'contrato v1',
      refUrl: 'https://x.com/v1',
      raw: 'texto bruto v1',
    });
    assertEquals(v1.status, 201, v1.text);
    const v1Id = String((v1.json.entry as Json).id);
    h.clock.ms += 24 * HOUR;
    const v2 = await h.call('POST', `${base}/entries`, {
      sourceId,
      summary: 'contrato v2',
      refUrl: 'https://x.com/v2',
      supersedes: v1Id,
    });
    assertEquals(v2.status, 201, v2.text);
    assertEquals(
      (v2.json.superseded as Json).supersededBy,
      (v2.json.entry as Json).id,
    );

    const again = await h.call('POST', `${base}/entries`, {
      sourceId,
      summary: 'v3',
      refUrl: 'https://x.com/v3',
      supersedes: v1Id,
    });
    assertEquals(again.status, 422, 'alvo já obsoleto');

    const current = await h.call('GET', `${base}/entries`);
    assertEquals((current.json.entries as Json[]).map((e) => e.summary), [
      'contrato v2',
    ]);
    const all = await h.call('GET', `${base}/entries?status=all`);
    assertEquals((all.json.entries as Json[]).length, 2);
    const day = await h.call(
      'GET',
      `${base}/entries?status=all&day=2026-11-24`,
    );
    assertEquals((day.json.entries as Json[]).map((e) => e.summary), [
      'contrato v1',
    ]);

    let inPartition = 0;
    for await (
      const _ of h.kv.list({ prefix: entriesDayPrefix(topicId, '2026-11-25') })
    ) {
      inPartition += 1;
    }
    assertEquals(inPartition, 1, 'v2 gravado na partição do dia 25');

    const raw = await h.call('GET', `${base}/entries/${v1Id}/raw`);
    assertEquals([raw.status, raw.text], [200, 'texto bruto v1']);
    const del = await h.call('DELETE', `${base}/entries/${v1Id}`);
    assertEquals(del.status, 405, 'histórico não se apaga');
  });
});

Deno.test('sources/http: supersede de outro tema é recusado', async () => {
  await withHarness(async (h) => {
    const a = await seedTopic(h, 'a');
    const b = await seedTopic(h, 'b');
    const e = await h.call('POST', `/sources/topics/${a.topicId}/entries`, {
      sourceId: a.sourceId,
      summary: 'fato de A',
      refUrl: 'https://x.com/a',
    });
    const res = await h.call('POST', `/sources/topics/${b.topicId}/entries`, {
      sourceId: b.sourceId,
      summary: 'tenta substituir A',
      refUrl: 'https://x.com/b',
      supersedes: (e.json.entry as Json).id,
    });
    assertEquals(res.status, 422);
    assert(res.text.includes('outro tema'), res.text);
  });
});

Deno.test('sources/http: seen, context com since e fonte com histórico', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const base = `/sources/topics/${topicId}`;
    const seen = await h.call('POST', `${base}/seen`, { sourceId });
    assertEquals([seen.json.state, seen.json.lastChangeAt], ['ok', null]);
    const cursor = String((await h.call('GET', `${base}/context`)).json.cursor);
    h.clock.ms += HOUR;
    await h.call('POST', `${base}/entries`, {
      sourceId,
      summary: 'novo fato',
      refUrl: 'https://x.com/n',
    });
    const ctx = await h.call('GET', `${base}/context?since=${cursor}`);
    assertEquals((ctx.json.changes as Json[]).map((c) => c.summary), [
      'novo fato',
    ]);
    const src = (ctx.json.sources as Json[])[0];
    assertEquals(src.state, 'changed');
    const err = await h.call('POST', `${base}/seen`, {
      sourceId,
      error: 'timeout',
    });
    assertEquals(err.json.state, 'error');
    const del = await h.call('DELETE', `${base}/sources/${sourceId}`);
    assertEquals(del.status, 409, 'fonte com histórico fica');
    const prompt = await h.call('GET', `${base}/prompt?role=consumer`);
    assert(prompt.text.includes('CONTRADIÇÃO'), 'prompt de consumo');
    const bad = await h.call('GET', `${base}/prompt?role=x`);
    assertEquals(bad.status, 422);
  });
});

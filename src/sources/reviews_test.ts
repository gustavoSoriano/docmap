import { type Json, seedTopic, withHarness } from './test_helpers.ts';
import { assert, assertEquals } from './test_helpers.ts';

const addEntry = async (
  h: Parameters<Parameters<typeof withHarness>[0]>[0],
  topicId: string,
  sourceId: string,
  summary: string,
) => {
  const res = await h.call('POST', `/sources/topics/${topicId}/entries`, {
    sourceId,
    summary,
    refUrl: `https://x.com/${encodeURIComponent(summary)}`,
  });
  assertEquals(res.status, 201, res.text);
  return String((res.json.entry as Json).id);
};

Deno.test('sources/reviews: só o humano grava; IA recebe 403, mas lê', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const e1 = await addEntry(h, topicId, sourceId, 'contrato do RFC');
    const body = { entryIds: [e1], verdict: 'vale o contrato do back' };
    const ai = await h.callApi(
      'POST',
      `/sources/topics/${topicId}/reviews`,
      body,
    );
    assertEquals(ai.status, 403, 'AI API não grava parecer');
    const ui = await h.call('POST', `/sources/topics/${topicId}/reviews`, body);
    assertEquals(ui.status, 201, ui.text);
    const read = await h.callApi('GET', `/sources/topics/${topicId}/reviews`);
    assertEquals((read.json.reviews as Json[]).length, 1, 'IA lê');
    const del = await h.call(
      'DELETE',
      `/sources/topics/${topicId}/reviews/${(ui.json.review as Json).id}`,
    );
    assertEquals(del.status, 405, 'parecer não se apaga');
  });
});

Deno.test('sources/reviews: entryIds vazio, inexistente ou de outro tema = 422', async () => {
  await withHarness(async (h) => {
    const a = await seedTopic(h, 'a');
    const b = await seedTopic(h, 'b');
    const eb = await addEntry(h, b.topicId, b.sourceId, 'fato de B');
    const path = `/sources/topics/${a.topicId}/reviews`;
    for (const entryIds of [[], ['nao-existe'], [eb]]) {
      const res = await h.call('POST', path, { entryIds, verdict: 'x' });
      assertEquals(res.status, 422, `${JSON.stringify(entryIds)}: ${res.text}`);
    }
    const other = await h.call('POST', path, { entryIds: [eb], verdict: 'x' });
    assert(other.text.includes('outro tema'), other.text);
  });
});

Deno.test('sources/reviews: supersede marca o antigo e o contexto anota registros', async () => {
  await withHarness(async (h) => {
    const { topicId, sourceId } = await seedTopic(h);
    const base = `/sources/topics/${topicId}`;
    const e1 = await addEntry(h, topicId, sourceId, 'RFC diz A');
    const e2 = await addEntry(h, topicId, sourceId, 'back propôs B');
    const r1 = await h.call('POST', `${base}/reviews`, {
      entryIds: [e1, e2],
      verdict: 'vale A',
      comment: 'decisão da reunião',
    });
    const r1Id = String((r1.json.review as Json).id);
    const r2 = await h.call('POST', `${base}/reviews`, {
      entryIds: [e2],
      verdict: 'vale B',
      supersedes: r1Id,
    });
    assertEquals(r2.status, 201, r2.text);
    assertEquals((r2.json.superseded as Json).status, 'obsolete');
    const again = await h.call('POST', `${base}/reviews`, {
      entryIds: [e1],
      verdict: 'vale C',
      supersedes: r1Id,
    });
    assertEquals(again.status, 422, 'parecer já obsoleto');

    const ctx = await h.call('GET', `${base}/context?role=consumer`);
    assertEquals((ctx.json.reviews as Json[]).map((r) => r.verdict), [
      'vale B',
    ]);
    const current = (ctx.json.sources as Json[])[0].current as Json[];
    const notes: Record<string, Json[]> = Object.fromEntries(
      current.map((e) => [e.summary, (e.reviews as Json[] | undefined) ?? []]),
    );
    assertEquals(notes['back propôs B'].map((n) => n.verdict), ['vale B']);
    assertEquals(notes['RFC diz A'].length, 0, 'parecer obsoleto não anota');
    const all = await h.call('GET', `${base}/reviews?status=all`);
    assertEquals((all.json.reviews as Json[]).length, 2);

    const rec = await h.call('GET', `${base}/context?role=recorder`);
    assert(!('reviews' in rec.json), 'registradora não vê pareceres');
    assert(!rec.text.includes('vale B'), 'nem anotados nos registros');
  });
});

import { DEFAULT_GUARDRAILS } from './defaults.ts';
import { entryKey, sourceKey, topicKey } from './keys.ts';
import {
  assert,
  assertEquals,
  type Json,
  withHarness,
} from './test_helpers.ts';

Deno.test('sources/context: role filtra guardrails; sem role = todos', async () => {
  await withHarness(async (h) => {
    const t = await h.call('POST', '/sources/topics', {
      title: 't',
      guardrails: ['vale para ambos'],
    });
    const base = `/sources/topics/${t.json.id}`;
    const guards = async (q: string) =>
      ((await h.call('GET', `${base}/context${q}`)).json.topic as Json)
        .guardrails as string[];
    const all = await guards('');
    assertEquals(all, [...DEFAULT_GUARDRAILS, 'vale para ambos'], 'sem role');
    const rec = await guards('?role=recorder');
    assert(!rec.some((g) => g.startsWith('Contradição')), 'sem consumo');
    assert(rec.some((g) => g.startsWith('Só registre fatos')), 'sem prefixo');
    assert(rec.includes('vale para ambos'), 'sem prefixo vale para os dois');
    const con = await guards('?role=consumer');
    assert(!con.some((g) => g.startsWith('Só registre')), 'sem registro');
    const bad = await h.call('GET', `${base}/context?role=chefe`);
    assertEquals(bad.status, 422);
  });
});

// Dados gravados pelo código do primeiro passo: fonte sem watch/watchNote,
// registro sem nenhum campo novo, tema sem nada de parecer.
Deno.test('sources/retrocompat: tema/fonte/registro no formato antigo', async () => {
  await withHarness(async (h) => {
    const at = '2026-11-20T12:00:00.000Z';
    const topic = {
      id: 'old-topic',
      title: 'Teste',
      description: '',
      tags: [],
      guardrails: [],
      createdAt: at,
      updatedAt: at,
    };
    const source = {
      id: 'old-source',
      topicId: 'old-topic',
      kind: 'slack',
      title: '#antigo',
      url: 'https://slack.example.com/a',
      lastSeenAt: at,
      lastChangeAt: at,
      createdAt: at,
      updatedAt: at,
    };
    const entry = {
      id: 'old-entry',
      topicId: 'old-topic',
      sourceId: 'old-source',
      at,
      day: '2026-11-20',
      summary: 'fato antigo',
      refUrl: 'https://slack.example.com/p1',
      status: 'current',
      hasRaw: false,
    };
    const ref = {
      topicId: 'old-topic',
      sourceId: 'old-source',
      day: '2026-11-20',
      at,
    };
    await h.kv.atomic()
      .set(topicKey('old-topic'), topic)
      .set(sourceKey('old-topic', 'old-source'), source)
      .set(entryKey('old-topic', '2026-11-20', at, 'old-entry'), entry)
      .set(['source_entry_ids', 'old-entry'], ref)
      .set([
        'source_entries_by_source',
        'old-topic',
        'old-source',
        at,
        'old-entry',
      ], ref)
      .set(['source_entries_by_topic', 'old-topic', at, 'old-entry'], ref)
      .commit();

    const got = await h.call('GET', '/sources/topics/old-topic');
    assertEquals((got.json.sources as Json[])[0].watch, ['conteudo']);
    const ctx = await h.call('GET', '/sources/topics/old-topic/context');
    assertEquals((ctx.json.reviews as Json[]).length, 0, 'sem pareceres');
    assertEquals((ctx.json.sources as Json[])[0].watch, ['conteudo']);
    const prompt = await h.call('GET', '/sources/topics/old-topic/prompt');
    assert(prompt.text.includes('observe SÓ: conteúdo'), 'prompt com default');
    const review = await h.call('POST', '/sources/topics/old-topic/reviews', {
      entryIds: ['old-entry'],
      verdict: 'ok assim',
    });
    assertEquals(review.status, 201, 'parecer sobre registro antigo');
    const put = await h.call(
      'PUT',
      '/sources/topics/old-topic/sources/old-source',
      {
        watch: ['comentarios'],
      },
    );
    assertEquals([put.status, put.json.watch], [200, ['comentarios']]);
    const deleted = await h.call('DELETE', '/sources/topics/old-topic');
    assertEquals(deleted.status, 200);
    let left = 0;
    for await (const _ of h.kv.list({ prefix: [] })) left += 1;
    assertEquals(
      left,
      0,
      'excluir o tema limpa registros, pareceres e índices',
    );
  });
});

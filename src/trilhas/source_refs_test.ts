import { createTrilha } from './store.ts';
import { trilhasHandler } from './handler.ts';
import { createTopic } from '../sources/store-topics.ts';

const assertEquals = (a: unknown, b: unknown): void => {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(
      `assertEquals falhou: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`,
    );
  }
};

const withKv = async (run: (kv: Deno.Kv) => Promise<void>): Promise<void> => {
  const dir = await Deno.makeTempDir({ prefix: 'docmap-trilha-src-' });
  const kv = await Deno.openKv(`${dir}/test.sqlite3`);
  try {
    await run(kv);
  } finally {
    kv.close();
    await Deno.remove(dir, { recursive: true });
  }
};

Deno.test('trilha vincula um tema de Fontes e o contexto aponta para ele', async () => {
  await withKv(async (kv) => {
    const topic = await createTopic(kv, {
      title: 'Radar de cupons',
      description: 'Threads e docs de cupom',
      tags: ['cupons'],
      guardrails: [],
    }, Date.now());
    const trilha = await createTrilha(kv, { title: 'T', objective: 'O' });
    const handler = trilhasHandler(kv);
    const call = (method: string, path: string, body?: unknown) =>
      handler(
        new Request(`http://127.0.0.1${path}`, {
          method,
          ...(body
            ? {
              body: JSON.stringify(body),
              headers: { 'Content-Type': 'application/json' },
            }
            : {}),
        }),
        new URL(`http://127.0.0.1${path}`),
      );

    const added = await call('POST', `/trilhas/${trilha.id}/refs`, {
      kind: 'source',
      targetId: topic.id,
    });
    assertEquals(added.status, 201);
    const ref = await added.json();
    assertEquals(ref.title, 'Radar de cupons');

    const missing = await call('POST', `/trilhas/${trilha.id}/refs`, {
      kind: 'source',
      targetId: 'nao-existe',
    });
    assertEquals(missing.status, 400);
    await missing.body?.cancel();

    const arsenal = await (await call(
      'GET',
      `/trilhas/${trilha.id}/arsenal?q=cupons`,
    )).json();
    assertEquals(arsenal.sources.map((s: { id: string }) => s.id), [topic.id]);

    const context = await (await call(
      'GET',
      `/trilhas/${trilha.id}/context`,
    )).text();
    const hint = `GET /sources/topics/${topic.id}/context?role=consumer`;
    assertEquals(context.includes(hint), true);
  });
});

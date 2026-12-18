import { runMigrations } from '../kv/migrate.ts';
import { createNote } from '../notes/store.ts';
import { checkRecordTags, tagsHandler } from './handler.ts';
import { getTagById } from './store.ts';

const assert: (
  condition: unknown,
  message: string,
) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(message);
};

const withKv = async (run: (kv: Deno.Kv) => Promise<void>): Promise<void> => {
  const dir = await Deno.makeTempDir({ prefix: 'docmap-tags-' });
  const kv = await Deno.openKv(`${dir}/test.sqlite3`);
  try {
    await run(kv);
  } finally {
    kv.close();
    await Deno.remove(dir, { recursive: true });
  }
};

const request = async (
  kv: Deno.Kv,
  side: 'ui' | 'api',
  method: string,
  path: string,
  body?: Record<string, unknown>,
): Promise<Response> => {
  const url = new URL(`http://127.0.0.1:3334${path}`);
  const req = new Request(url, {
    method,
    ...(body
      ? {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
      : {}),
  });
  return await tagsHandler(kv, side)(req, url);
};

const jsonBody = async (response: Response): Promise<Record<string, unknown>> =>
  await response.json() as Record<string, unknown>;

Deno.test('tags: cria pelo rótulo, slugifica e marca origem pela porta', async () => {
  await withKv(async (kv) => {
    const created = await request(kv, 'api', 'POST', '/tags', {
      name: 'Machine Learning',
      description: 'temas de ML',
    });
    assert(created.status === 201, 'tag deveria ser criada (201)');
    const tag = await jsonBody(created);
    assert(tag.id === 'machine-learning', 'id deveria ser slug');
    assert(tag.origin === 'ia', 'porta :3334 deveria marcar origem ia');

    const duplicated = await request(kv, 'api', 'POST', '/tags', {
      name: 'machine learning',
    });
    assert(duplicated.status === 409, 'slug repetido deveria virar 409');

    const byHuman = await request(kv, 'ui', 'POST', '/tags', { name: 'API' });
    assert(byHuman.status === 201, 'tag humana deveria ser criada');
    assert(
      (await jsonBody(byHuman)).origin === 'human',
      'porta :3333 deveria marcar origem humano',
    );

    const withoutName = await request(kv, 'ui', 'POST', '/tags', {});
    assert(withoutName.status === 400, 'POST sem name deveria virar 400');
  });
});

Deno.test('tags: GET lista vocabulário com uso derivado, ?q= e 404', async () => {
  await withKv(async (kv) => {
    const p = await request(kv, 'ui', 'POST', '/tags', { name: 'produto' });
    assert(p.status === 201, 'produto deveria ser criada');
    await request(kv, 'ui', 'POST', '/tags', { name: 'api' });

    await createNote(kv, {
      title: 'Nota 1',
      content: 'conteúdo',
      tags: ['produto', 'api'],
    });
    await createNote(kv, {
      title: 'Nota 2',
      content: 'conteúdo',
      tags: ['produto'],
    });

    const list = await request(kv, 'ui', 'GET', '/tags');
    assert(list.status === 200, 'GET /tags deveria listar');
    const items = await list.json() as Record<string, unknown>[];
    assert(items.length === 2, 'deveria ter exatamente 2 tags');
    const produto = items.find((t) => t.id === 'produto') as Record<
      string,
      unknown
    >;
    const uses = produto.uses as {
      total: number;
      byKind: Record<string, number>;
    };
    assert(uses.total === 2, 'produto deveria ter 2 usos');
    assert(uses.byKind.note === 2, 'usos deveriam ser do tipo note');
    assert(
      String(list.headers.get('X-Total-Count')) === '2',
      'X-Total-Count deveria refletir o total',
    );

    const filtered = await request(kv, 'ui', 'GET', '/tags?q=api');
    assert(
      ((await filtered.json()) as unknown[]).length === 1,
      '?q= deveria filtrar',
    );

    const one = await request(kv, 'ui', 'GET', '/tags/api');
    assert(one.status === 200, 'GET /tags/:id deveria existir');
    const missing = await request(kv, 'ui', 'GET', '/tags/nao-existe');
    assert(
      missing.status === 404,
      'GET de id fora do vocabulário deveria 404',
    );
  });
});

Deno.test('checkRecordTags: recusa desconhecida com sugestões e aceita cadastrada', async () => {
  await withKv(async (kv) => {
    const ok = await request(kv, 'ui', 'POST', '/tags', {
      name: 'machine learning',
    });
    assert(ok.status === 201, 'tag de referência deveria ser criada');

    const unknown = await checkRecordTags(kv, ['ml']);
    assert(!!unknown, 'tag fora do vocabulário deveria virar 422');
    assert(unknown!.status === 422, 'status deveria ser 422');
    const body = await unknown!.json() as Record<string, unknown>;
    assert(body.error === 'unknown_tags', 'erro deveria ser unknown_tags');
    const suggestions = body.suggestions as Record<string, string[]>;
    assert(
      suggestions['ml']?.includes('machine-learning'),
      'sugestão deveria casar pelas iniciais (ml ↔ machine-learning)',
    );

    assert(
      await checkRecordTags(kv, ['machine-learning']) === null,
      'tag cadastrada deveria passar',
    );
    assert(
      await checkRecordTags(kv, undefined) === null,
      'campo ausente deveria passar (não mexeu em tags)',
    );
    assert(
      await checkRecordTags(kv, []) === null,
      'lista vazia deveria passar (limpar tags)',
    );
  });
});

Deno.test('checkRecordTags: limites de tamanho e tipo viram 422', async () => {
  await withKv(async (kv) => {
    const notArray = await checkRecordTags(kv, 'abc');
    assert(notArray?.status === 422, 'tags como string deveria virar 422');
    const body = await notArray!.json() as Record<string, unknown>;
    assert(body.error === 'invalid_tags', 'erro deveria ser invalid_tags');

    const tooMany = await checkRecordTags(
      kv,
      Array.from({ length: 21 }, (_, i) => `t${i}`),
    );
    assert(tooMany?.status === 422, 'mais de 20 tags deveria virar 422');

    const tooLong = await checkRecordTags(kv, ['a'.repeat(61)]);
    assert(tooLong?.status === 422, 'tag com 61 chars deveria virar 422');

    assert(
      await checkRecordTags(kv, ['', '']) === null,
      'só vazios deveria passar (nada sobra)',
    );
    const mixed = await checkRecordTags(kv, ['desconhecida', '']);
    assert(mixed?.status === 422, 'deveria recusar a tag desconhecida');
    const mixedBody = await mixed!.json() as Record<string, unknown>;
    assert(
      mixedBody.error === 'unknown_tags',
      'vazio não deveria mascarar a desconhecida',
    );
  });
});

Deno.test('gestão: renomear reescreve registros, merge funde, 403 na API', async () => {
  await withKv(async (kv) => {
    await request(kv, 'ui', 'POST', '/tags', { name: 'Old' });
    await request(kv, 'ui', 'POST', '/tags', {
      name: 'target',
      description: 'alvo do merge',
    });
    await request(kv, 'ui', 'POST', '/tags', { name: 'i-guardrail' });
    await createNote(kv, { title: 'A', content: 'x', tags: ['old', 'api'] });
    await createNote(kv, {
      title: 'B',
      content: 'x',
      tags: ['old', 'target'],
    });

    const apiPut = await request(kv, 'api', 'PUT', '/tags/old', {
      name: 'Novo',
    });
    assert(apiPut.status === 403, 'PUT na :3334 deveria virar 403');
    const apiDel = await request(kv, 'api', 'DELETE', '/tags/old');
    assert(apiDel.status === 403, 'DELETE na :3334 deveria virar 403');

    const renamed = await request(kv, 'ui', 'PUT', '/tags/old', {
      name: 'Novo Nome',
    });
    assert(renamed.status === 200, `renomear falhou: ${renamed.status}`);
    const renamedBody = await jsonBody(renamed);
    assert(renamedBody.id === 'novo-nome', 'id deveria virar o slug novo');
    assert(renamedBody.records === 2, '2 notas deveriam ser reescritas');
    assert(
      (await getTagById(kv, 'old')) === null,
      'entrada antiga deveria sair do vocabulário',
    );

    const merged = await request(kv, 'ui', 'PUT', '/tags/novo-nome', {
      name: 'target',
    });
    assert(merged.status === 200, 'merge deveria ser 200');
    const mergedBody = await jsonBody(merged);
    assert(mergedBody.merged === true, 'deveria marcar como merge');
    assert(mergedBody.records === 2, 'merge deveria reescrever 2 notas');
    assert(
      (await getTagById(kv, 'novo-nome')) === null,
      'entrada da fonte deveria sumir no merge',
    );
    const target = await getTagById(kv, 'target');
    assert(target?.description === 'alvo do merge', 'alvo mantém descrição');

    const prot = await request(kv, 'ui', 'PUT', '/tags/i-guardrail', {
      name: 'outra',
    });
    assert(prot.status === 409, 'renomear protegida deveria virar 409');
    const protMerge = await request(kv, 'ui', 'PUT', '/tags/target', {
      name: 'i-guardrail',
    });
    assert(protMerge.status === 409, 'merge em protegida deveria virar 409');
    const protDel = await request(kv, 'ui', 'DELETE', '/tags/i-guardrail');
    assert(protDel.status === 409, 'apagar protegida deveria virar 409');

    const inUse = await request(kv, 'ui', 'DELETE', '/tags/target');
    assert(inUse.status === 409, 'apagar tag em uso deveria virar 409');
    await request(kv, 'ui', 'POST', '/tags', { name: 'sobrando' });
    const unused = await request(kv, 'ui', 'DELETE', '/tags/sobrando');
    assert(unused.status === 200, 'apagar sem uso deveria ser 200');
  });
});

Deno.test('migração v24: registra vocabulário em uso e é idempotente', async () => {
  await withKv(async (kv) => {
    await kv.set(['notes', '_global_', 'n1'], {
      id: 'n1',
      title: 'Nota',
      content: 'x',
      tags: ['Machine Learning', 'ml'],
      category: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await kv.set(['favorites', 'f1'], {
      id: 'f1',
      title: 'Fav',
      url: 'https://example.com',
      type: 'site',
      category: 'docs',
      tags: ['api', 'API'],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await runMigrations(kv);

    const ml = await getTagById(kv, 'machine-learning');
    assert(!!ml, 'tag de nota deveria estar no vocabulário');
    assert(
      ml!.name === 'machine-learning',
      'rótulo migrado nasce como slug (a v5 normaliza antes da v24); o humano renomeia depois',
    );
    const mlShort = await getTagById(kv, 'ml');
    assert(
      !!mlShort,
      'variação em uso deveria estar no vocabulário (retrocompatível)',
    );
    const api = await getTagById(kv, 'api');
    assert(!!api, 'tag de favorito deveria estar no vocabulário');
    assert(
      (await getTagById(kv, 'API')) === null,
      'API deveria ter convergido para o slug api',
    );
    assert(ml!.origin === 'human', 'vocabulário migrado é de origem humano');

    await runMigrations(kv);
    const again = await getTagById(kv, 'machine-learning');
    assert(again!.name === 'machine-learning', 'rótulo deveria permanecer');
  });
});

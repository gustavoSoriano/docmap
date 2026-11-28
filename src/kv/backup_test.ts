import { type Backup, exportKv, importKv } from './backup.ts';
import { sourcesHandler } from '../sources/handler.ts';
import { readRaw, saveRaw, sourcesDir } from '../sources/raw.ts';

const assert: (c: unknown, msg: string) => asserts c = (c, msg) => {
  if (!c) throw new Error(msg);
};

type Env = { readonly kv: Deno.Kv; readonly dir: string };

// KV + diretório de brutos isolados; `fresh` simula "outra instância limpa".
const withEnv = async (
  fn: (env: Env, fresh: () => Promise<Env>) => Promise<void>,
) => {
  const dir = await Deno.makeTempDir({ prefix: 'docmap-backup-' });
  const previous = Deno.env.get('DOCMAP_SOURCES_DIR');
  Deno.env.set('DOCMAP_SOURCES_DIR', `${dir}/raw-a`);
  const opened: Deno.Kv[] = [];
  const open = async (name: string): Promise<Deno.Kv> => {
    const kv = await Deno.openKv(`${dir}/${name}.sqlite3`);
    opened.push(kv);
    return kv;
  };
  const fresh = async (): Promise<Env> => {
    Deno.env.set('DOCMAP_SOURCES_DIR', `${dir}/raw-b`);
    return { kv: await open('b'), dir: `${dir}/raw-b` };
  };
  try {
    await fn({ kv: await open('a'), dir: `${dir}/raw-a` }, fresh);
  } finally {
    opened.forEach((kv) => kv.close());
    if (previous === undefined) Deno.env.delete('DOCMAP_SOURCES_DIR');
    else Deno.env.set('DOCMAP_SOURCES_DIR', previous);
    await Deno.remove(dir, { recursive: true });
  }
};

const post = async (kv: Deno.Kv, path: string, body: unknown) => {
  const url = new URL(`http://127.0.0.1${path}`);
  const res = await sourcesHandler(kv, 'ui')(
    new Request(url, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    }),
    url,
  );
  const json = await res.json();
  assert(res.ok, `${path}: ${JSON.stringify(json)}`);
  return json;
};

// Tema com fonte grid (watch), registro com bruto e parecer.
const seed = async (kv: Deno.Kv) => {
  const topic = await post(kv, '/sources/topics', { title: 'Teste' });
  const source = await post(kv, `/sources/topics/${topic.id}/sources`, {
    kind: 'grid',
    title: 'spec',
    url: 'https://grid.example.com/f/1',
    watch: ['conteudo', 'comentarios'],
  });
  const created = await post(kv, `/sources/topics/${topic.id}/entries`, {
    sourceId: source.id,
    summary: 'spec v2',
    refUrl: 'https://grid.example.com/f/1?v=2',
    raw: 'conteúdo bruto ção\nlinha 2',
  });
  await post(kv, `/sources/topics/${topic.id}/reviews`, {
    entryIds: [created.entry.id],
    verdict: 'vale a v2',
  });
  return { topicId: topic.id as string, entryId: created.entry.id as string };
};

Deno.test('backup: export → instância limpa → import mantém bruto, watch, grid e parecer', async () => {
  await withEnv(async ({ kv }, fresh) => {
    const { topicId, entryId } = await seed(kv);
    const backup = JSON.parse(JSON.stringify(await exportKv(kv))) as Backup;
    assert(backup.files?.length === 1, 'um bruto exportado');
    assert(!backup.warnings, 'sem avisos');
    const b = await fresh();
    const result = await importKv(b.kv, backup);
    assert(result.files === 1, 'um bruto importado');
    const raw = await readRaw(topicId, entryId);
    assert(raw === 'conteúdo bruto ção\nlinha 2', `bruto igual: ${raw}`);
    const keys: string[] = [];
    for await (const e of b.kv.list({ prefix: [] })) {
      keys.push(String(e.key[0]));
    }
    assert(keys.includes('source_reviews'), 'parecer restaurado');
    const src = keys.includes('source_items');
    assert(src, 'fonte restaurada');
  });
});

Deno.test('backup: formato antigo (sem files) importa sem erro', async () => {
  await withEnv(async ({ kv }) => {
    const old = {
      app: 'docmap',
      version: '1.0.0',
      exportedAt: '2026-11-20T00:00:00.000Z',
      entries: [{ key: ['notes', '_global_', 'n1'], value: { id: 'n1' } }],
    } as Backup;
    const result = await importKv(kv, old);
    assert(result.entries === 1 && result.files === 0, JSON.stringify(result));
  });
});

Deno.test('backup: caminho malicioso recusa o backup inteiro, sem gravar nada', async () => {
  await withEnv(async ({ kv, dir }) => {
    for (
      const path of ['sources/../../etc/x.txt', '/tmp/x.txt', 'sources/a/b.md']
    ) {
      const evil = {
        app: 'docmap',
        version: '1',
        exportedAt: '',
        entries: [{ key: ['notes', '_global_', 'n1'], value: { id: 'n1' } }],
        files: [{ path, content: 'x' }],
      } as Backup;
      let error = '';
      try {
        await importKv(kv, evil);
      } catch (err) {
        error = String(err);
      }
      assert(error.includes('Backup recusado'), `${path}: ${error}`);
    }
    let left = 0;
    for await (const _ of kv.list({ prefix: [] })) left += 1;
    assert(left === 0, 'nada gravado no KV');
    const stat = await Deno.stat(dir).then(() => 'existe', (err) => {
      if (err instanceof Deno.errors.NotFound) return 'ausente';
      throw err;
    });
    assert(stat === 'ausente', 'nenhum arquivo bruto criado');
  });
});

Deno.test('backup: replace=true limpa brutos antigos (sem órfãos)', async () => {
  await withEnv(async ({ kv }) => {
    await saveRaw('orfao-topic', 'orfao-entry', 'sobra');
    const backup = await exportKv(kv);
    await importKv(kv, { ...backup, files: [] }, true);
    assert(
      (await readRaw('orfao-topic', 'orfao-entry')) === null,
      `órfão sobrou em ${sourcesDir()}`,
    );
  });
});

Deno.test('backup: bruto referenciado ausente vira aviso explícito', async () => {
  await withEnv(async ({ kv, dir }) => {
    const { topicId, entryId } = await seed(kv);
    await Deno.remove(`${dir}/${topicId}/${entryId}.txt`);
    const backup = await exportKv(kv);
    assert(backup.files?.length === 0, 'nada exportado');
    assert(
      backup.warnings?.[0]?.includes(entryId) ?? false,
      `aviso: ${JSON.stringify(backup.warnings)}`,
    );
  });
});

Deno.test('backup: replace=true com backup antigo (sem files) mantém os brutos', async () => {
  await withEnv(async ({ kv }) => {
    await saveRaw('t-antigo', 'e-antigo', 'bruto que o backup antigo não traz');
    const { files: _files, ...old } = await exportKv(kv);
    await importKv(kv, old as Backup, true);
    assert(
      (await readRaw('t-antigo', 'e-antigo')) !== null,
      'bruto preservado: backup antigo não teria como repor',
    );
  });
});

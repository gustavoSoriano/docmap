// Utilitários dos testes de Fontes: asserts mínimos e um handler com KV e
// diretório raw temporários + relógio controlável.

import { sourcesHandler } from './handler.ts';
import { ensureTags } from '../tags/store.ts';

export const assert: (c: unknown, msg: string) => asserts c = (c, msg) => {
  if (!c) throw new Error(msg);
};

export const assertEquals = (a: unknown, b: unknown, msg = ''): void => {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${msg} ${JSON.stringify(a)} !== ${JSON.stringify(b)}`);
  }
};

export type Json = Record<string, unknown>;

export type Harness = {
  readonly kv: Deno.Kv;
  readonly clock: { ms: number };
  readonly call: Caller; // lado humano (:3333)
  readonly callApi: Caller; // lado das IAs (:3334)
};

type Caller = (
  method: string,
  path: string,
  body?: unknown,
) => Promise<{ status: number; json: Json; text: string }>;

export const withHarness = async (
  fn: (h: Harness) => Promise<void>,
): Promise<void> => {
  const dir = await Deno.makeTempDir({ prefix: 'docmap-sources-' });
  const previous = Deno.env.get('DOCMAP_SOURCES_DIR');
  Deno.env.set('DOCMAP_SOURCES_DIR', `${dir}/raw`);
  const kv = await Deno.openKv(`${dir}/test.sqlite3`);
  const clock = { ms: new Date(2026, 10, 24, 10, 0, 0).getTime() };
  const caller = (side: 'ui' | 'api'): Caller => {
    const handler = sourcesHandler(kv, side, () => clock.ms);
    return (method, path, body) => send(handler, method, path, body);
  };
  const send = async (
    handler: ReturnType<typeof sourcesHandler>,
    method: string,
    path: string,
    body?: unknown,
  ) => {
    const init: RequestInit = { method };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers = { 'Content-Type': 'application/json' };
    }
    const url = new URL(`http://127.0.0.1${path}`);
    const res = await handler(new Request(url, init), url);
    const text = await res.text();
    const isJson = res.headers.get('content-type')?.includes('json');
    return {
      status: res.status,
      json: isJson ? JSON.parse(text) as Json : {},
      text,
    };
  };
  try {
    await fn({ kv, clock, call: caller('ui'), callApi: caller('api') });
  } finally {
    kv.close();
    if (previous === undefined) Deno.env.delete('DOCMAP_SOURCES_DIR');
    else Deno.env.set('DOCMAP_SOURCES_DIR', previous);
    await Deno.remove(dir, { recursive: true });
  }
};

// Cria tema + uma fonte e devolve os ids.
export const seedTopic = async (h: Harness, title = 'contrato-cupons') => {
  // O vocabulário de tags é gerenciado: registra antes de criar o tema.
  await ensureTags(h.kv, ['Contrato Cupons'], 'human');
  const topic = await h.call('POST', '/sources/topics', {
    title,
    tags: ['Contrato Cupons'],
  });
  assert(topic.status === 201, `criar tema: ${topic.text}`);
  const topicId = String(topic.json.id);
  const source = await h.call('POST', `/sources/topics/${topicId}/sources`, {
    kind: 'slack',
    title: '#thread-x',
    url: 'https://slack.example.com/archives/C1/p1',
  });
  assert(source.status === 201, `criar fonte: ${source.text}`);
  return { topicId, sourceId: String(source.json.id) };
};

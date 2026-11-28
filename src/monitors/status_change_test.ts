import { monitorsHandler, type MonitorsSide } from './handler.ts';
import { parseStatusChange } from './status-change.ts';

const assertEquals = (a: unknown, b: unknown): void => {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(
      `assertEquals falhou: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`,
    );
  }
};

const withKv = async (
  fn: (kv: Deno.Kv, dir: string) => Promise<void>,
): Promise<void> => {
  const dir = await Deno.makeTempDir({ prefix: 'docmap-mon-status-' });
  const kv = await Deno.openKv(`${dir}/test.sqlite3`);
  try {
    await fn(kv, dir);
  } finally {
    kv.close();
    await Deno.remove(dir, { recursive: true });
  }
};

const call = (
  kv: Deno.Kv,
  side: MonitorsSide,
  method: string,
  path: string,
  body?: unknown,
) => {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  return monitorsHandler(kv, side)(
    new Request(`http://127.0.0.1${path}`, init),
    new URL(`http://127.0.0.1${path}`),
  );
};

Deno.test('status-change: aceita só active, paused e done', () => {
  assertEquals(parseStatusChange({ status: 'active' }).ok, true);
  assertEquals(parseStatusChange({ status: 'done' }).ok, true);
  assertEquals(parseStatusChange({ status: 'halted' }).ok, false);
  assertEquals(parseStatusChange({ status: 'review' }).ok, false);
  assertEquals(parseStatusChange({}).ok, false);
});

Deno.test('monitors: humano reabre um monitor concluído pela UI', async () => {
  await withKv(async (kv) => {
    const created = await call(kv, 'api', 'POST', '/monitors', {
      title: 'Teste',
      objective: 'Vigiar',
    });
    const id = (await created.json()).id as string;

    const done = await call(kv, 'ui', 'POST', `/monitors/${id}/status`, {
      status: 'done',
    });
    assertEquals((await done.json()).status, 'done');

    const reopened = await call(kv, 'ui', 'POST', `/monitors/${id}/status`, {
      status: 'active',
    });
    const monitor = await reopened.json();
    assertEquals(monitor.status, 'active');
    assertEquals(typeof monitor.nextRunAt, 'string');
    assertEquals(monitor.haltReason, undefined);
  });
});

Deno.test('monitors: AI API não troca status (403) e status inválido dá 400', async () => {
  await withKv(async (kv) => {
    const created = await call(kv, 'api', 'POST', '/monitors', {
      title: 'Teste',
      objective: 'Vigiar',
    });
    const id = (await created.json()).id as string;

    const forbidden = await call(kv, 'api', 'POST', `/monitors/${id}/status`, {
      status: 'active',
    });
    assertEquals(forbidden.status, 403);
    await forbidden.body?.cancel();

    const invalid = await call(kv, 'ui', 'POST', `/monitors/${id}/status`, {
      status: 'halted',
    });
    assertEquals(invalid.status, 400);
    await invalid.body?.cancel();
  });
});

Deno.test('monitors: prazo vencido barra a reativação manual', async () => {
  await withKv(async (kv) => {
    const created = await call(kv, 'api', 'POST', '/monitors', {
      title: 'Teste',
      objective: 'Vigiar',
      limits: { expiresAt: new Date(Date.now() - 60_000).toISOString() },
    });
    const id = (await created.json()).id as string;
    const res = await call(kv, 'ui', 'POST', `/monitors/${id}/status`, {
      status: 'active',
    });
    assertEquals(res.status, 409);
    await res.body?.cancel();
  });
});

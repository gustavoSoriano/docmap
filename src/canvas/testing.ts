// Ajudantes só dos testes do canvas: um canvas isolado numa pasta temporária
// (boot real das abas) e sockets falsos que registram o que receberam.

import { flushAll, resetPersistForTests } from './board-persist.ts';
import { resetFramesForTests } from './frames.ts';
import { createCanvasHandler } from './handler.ts';
import { addConn, resetPresenceForTests, updatePresence } from './presence.ts';
import { resetRegistryForTests } from './tab-registry.ts';
import { resetTabStateForTests } from './tab-state.ts';
import { bootCanvasTabs } from './tabs-boot.ts';

export const assert: (c: unknown, m?: string) => asserts c = (c, m = 'falhou') => {
  if (!c) throw new Error(m);
};

export const eq = (a: unknown, e: unknown, m = ''): void => {
  if (JSON.stringify(a) !== JSON.stringify(e)) {
    throw new Error(`${m} esperado ${JSON.stringify(e)}, recebido ${JSON.stringify(a)}`);
  }
};

type Handler = ReturnType<typeof createCanvasHandler>;

export interface CanvasCtx {
  readonly dir: string;
  readonly main: string;
  readonly kv: Deno.Kv;
  readonly ui: Handler;
  readonly api: Handler;
  readonly problems: readonly string[];
  readonly reboot: () => Promise<readonly string[]>;
}

const resetAll = (): void => {
  resetRegistryForTests();
  resetPersistForTests();
  resetPresenceForTests();
  resetFramesForTests();
  resetTabStateForTests();
};

export const withCanvas = async (
  fn: (ctx: CanvasCtx) => Promise<void>,
  prepare?: (canvasDir: string) => Promise<void>,
): Promise<void> => {
  const dir = await Deno.makeTempDir({ prefix: 'canvas-tabs-' });
  const main = `${dir}/canvas/board.json`;
  await Deno.mkdir(`${dir}/canvas`, { recursive: true });
  if (prepare) await prepare(`${dir}/canvas`);
  resetAll();
  const kv = await Deno.openKv(':memory:');
  const reboot = async () => {
    await flushAll();
    resetAll();
    return await bootCanvasTabs(main);
  };
  try {
    const problems = await bootCanvasTabs(main);
    const ui = createCanvasHandler({ kv }, 'ui');
    const api = createCanvasHandler({ kv }, 'api');
    await fn({ dir, main, kv, ui, api, problems, reboot });
  } finally {
    await flushAll();
    resetAll();
    kv.close();
    await Deno.remove(dir, { recursive: true });
  }
};

export interface Reply {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;
}

/** Lê um campo por caminho (`tab.id`, `tabs.0.title`) de um JSON qualquer. */
export const pick = (v: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((cur, key) => {
    if (cur === null || typeof cur !== 'object') return undefined;
    return (cur as Record<string, unknown>)[key];
  }, v);

export const call = async (
  h: Handler,
  method: string,
  path: string,
  body?: unknown,
): Promise<Reply> => {
  const url = new URL(`http://127.0.0.1${path}`);
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = typeof body === 'string' || body instanceof Uint8Array
      ? body as BodyInit
      : JSON.stringify(body);
  }
  const res = await h(new Request(url, init), url);
  const type = res.headers.get('content-type') ?? '';
  const parsed = type.includes('json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, headers: res.headers, body: parsed };
};

/** Socket falso: aberto, guarda cada mensagem recebida. */
export const fakeScreen = (tabId: string, shown = true, lastInputAt = Date.now()) => {
  const got: Record<string, unknown>[] = [];
  const ws = {
    readyState: WebSocket.OPEN,
    send: (data: string) => got.push(JSON.parse(data)),
  } as unknown as WebSocket;
  addConn(ws, Date.now());
  updatePresence(ws, { tabId, shown, lastInputAt });
  return { ws, got };
};

export const textSnapshot = (ids: readonly string[]) => ({
  document: {
    store: Object.fromEntries(ids.map((id) => [id, {
      id,
      typeName: 'shape',
      type: 'text',
      x: 0,
      y: 0,
      props: { text: id },
    }])),
  },
});

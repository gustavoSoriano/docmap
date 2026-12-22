import {
  clearBoardDocument,
  readBoardDocument,
  writeBoardDocument,
} from './board-file.ts';
import {
  flushAll,
  resetPersistForTests,
  schedulePersist,
} from './board-persist.ts';
import { createBoardHub } from './hub.ts';
import type { BoardSnapshot, ServerMessage } from './types.ts';

const assert: (condition: unknown, message?: string) => asserts condition = (
  condition,
  message = 'assert falhou',
) => {
  if (!condition) throw new Error(message);
};

const assertEquals = (actual: unknown, expected: unknown): void => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`esperado ${e}, recebido ${a}`);
};

const snap = (ids: string[]): BoardSnapshot => ({
  document: {
    store: Object.fromEntries(
      ids.map((id) => [id, {
        id,
        typeName: 'shape',
        type: 'text',
        x: 1,
        y: 2,
        props: { text: 'oi' },
      }]),
    ),
  },
});

const withDir = async (fn: (path: string) => Promise<void>): Promise<void> => {
  const dir = await Deno.makeTempDir({ prefix: 'canvas-test-' });
  resetPersistForTests();
  try {
    await fn(`${dir}/board.json`);
  } finally {
    resetPersistForTests();
    await Deno.remove(dir, { recursive: true });
  }
};

Deno.test('board-file: ausente é missing (não erro)', () =>
  withDir(async (path) => {
    assertEquals(await readBoardDocument(path), { kind: 'missing' });
  }));

Deno.test('board-file: write/read roundtrip', () =>
  withDir(async (path) => {
    const updatedAt = await writeBoardDocument(path, snap(['a', 'b']));
    const read = await readBoardDocument(path);
    assert(read.kind === 'ok', 'documento deveria existir');
    assertEquals(read.doc.updatedAt, updatedAt);
    assertEquals(Object.keys(read.doc.snapshot.document.store), ['a', 'b']);
  }));

Deno.test('board-file: rejeita snapshot inválido sem gravar', () =>
  withDir(async (path) => {
    let threw = false;
    try {
      await writeBoardDocument(path, {
        document: { store: { a: { id: 'b' } } },
      } as unknown as BoardSnapshot);
    } catch {
      threw = true;
    }
    assert(threw, 'snapshot inválido deveria lançar');
    assertEquals(await readBoardDocument(path), { kind: 'missing' });
  }));

Deno.test('board-file: arquivo corrompido é erro com motivo (nunca lousa vazia)', () =>
  withDir(async (path) => {
    await Deno.writeTextFile(path, '{nao-json');
    const read = await readBoardDocument(path);
    assert(read.kind === 'error', 'corrompido deveria ser erro');
    assert(read.reason.includes('JSON'), `motivo: ${read.reason}`);
  }));

Deno.test('board-file: arquivo acima de 20MB é erro', () =>
  withDir(async (path) => {
    await Deno.writeTextFile(path, 'x'.repeat(20 * 1024 * 1024 + 1));
    const read = await readBoardDocument(path);
    assert(read.kind === 'error' && read.reason.includes('20MB'), 'grande demais');
  }));

Deno.test('board-file: clear apaga e tolera ausente', () =>
  withDir(async (path) => {
    await writeBoardDocument(path, snap(['a']));
    await clearBoardDocument(path);
    await clearBoardDocument(path);
    assertEquals(await readBoardDocument(path), { kind: 'missing' });
  }));

Deno.test('board-persist: coalesce por aba e flush grava a última', () =>
  withDir(async (path) => {
    let current = snap(['a']);
    schedulePersist('main', path, () => current);
    current = snap(['a', 'b']);
    schedulePersist('main', path, () => current);
    await flushAll();
    const read = await readBoardDocument(path);
    assert(read.kind === 'ok', 'deveria gravar');
    assertEquals(Object.keys(read.doc.snapshot.document.store), ['a', 'b']);
  }));

const hubFor = (sent: ServerMessage[], broken: string | null = null) =>
  createBoardHub({
    tabId: 't-00000001',
    broken,
    persist: () => {},
    broadcast: (msg) => sent.push(msg),
  });

Deno.test('hub: shapes, clear e broadcast marcados com a aba', () => {
  const sent: ServerMessage[] = [];
  const hub = hubFor(sent);
  const r = hub.insertShapes([{ kind: 'text', text: 'da IA' }]);
  assert('ok' in r && r.ok.length === 1, 'insere');
  assertEquals(hub.shapeCount(), 1);
  assert(sent[0].type === 'diff' && sent[0].tabId === 't-00000001', 'diff com tabId');
  assert('ok' in hub.clearBoard(), 'limpa');
  assert(
    sent[1].type === 'snapshot' && sent[1].reason === 'clear',
    'snapshot de limpeza',
  );
  assertEquals(hub.shapeCount(), 0);
});

Deno.test('hub: aba quebrada recusa toda escrita', () => {
  const hub = hubFor([], 'JSON inválido');
  assertEquals(hub.insertShapes([{ kind: 'text', text: 'x' }]), { error: 'tab_broken' });
  assertEquals(hub.clearBoard(), { error: 'tab_broken' });
  assertEquals(hub.replaceBoard(snap(['a'])), { error: 'tab_broken' });
});

Deno.test('hub: recusa o que passaria de 20MB antes de aceitar', () => {
  const hub = hubFor([]);
  const big = 'x'.repeat(6 * 1024 * 1024);
  const rec = (id: string) => ({ id, typeName: 'asset', src: big });
  const ws = {} as WebSocket;
  for (const id of ['a', 'b', 'c']) {
    assert('ok' in hub.applyUserDiff({ added: { [id]: rec(id) } }, ws), id);
  }
  assertEquals(hub.applyUserDiff({ added: { d: rec('d') } }, ws), { error: 'tab_too_large' });
  assertEquals(hub.shapeCount(), 3);
  // Trocar um record grande por um pequeno libera espaço.
  const small = { id: 'a', typeName: 'asset', src: 'y' };
  assert('ok' in hub.applyUserDiff({ updated: { a: [rec('a'), small] } }, ws), 'update');
  assert('ok' in hub.applyUserDiff({ added: { d: rec('d') } }, ws), 'cabe de novo');
});

Deno.test('hub: restore carrega sem broadcast e mantém updatedAt', () => {
  const sent: ServerMessage[] = [];
  const hub = hubFor(sent);
  hub.restore(snap(['x']), '2026-01-01T00:00:00.000Z');
  assertEquals(hub.shapeCount(), 1);
  assertEquals(hub.updatedAt(), '2026-01-01T00:00:00.000Z');
  assertEquals(sent.length, 0);
});

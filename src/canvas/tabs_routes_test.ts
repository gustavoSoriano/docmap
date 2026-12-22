// Rotas das abas com boot real numa pasta temporária: migração do board.json
// antigo, resolução por foco/explícito, erros acionáveis, limite, aba
// quebrada, isolamento do broadcast, frame por aba e restart.

import { readBoardDocument } from './board-file.ts';
import { MAX_TABS } from './tabs-index.ts';
import { assert, call, eq, fakeScreen, pick, textSnapshot, withCanvas } from './testing.ts';

const oldBoard = (dir: string) =>
  Deno.writeTextFile(
    `${dir}/board.json`,
    JSON.stringify({ version: 1, snapshot: textSnapshot(['shape:a', 'shape:b']), updatedAt: '2026-01-01T00:00:00.000Z' }),
  );

const note = (text: string) => ({ shapes: [{ kind: 'note', text }] });

Deno.test('migração: board.json antigo vira a aba main sem perder nada', async () => {
  let before = '';
  await withCanvas(async ({ api, main, problems, dir }) => {
    eq(problems, []);
    const r = await call(api, 'GET', '/canvas/tabs');
    eq(r.status, 200);
    eq(pick(r.body, 'tabs.0.id'), 'main');
    eq(pick(r.body, 'tabs.0.title'), 'Principal');
    eq(pick(r.body, 'tabs.0.shapes'), 2);
    eq(pick(r.body, 'focus.tabId'), 'main');
    eq(pick(r.body, 'focus.source'), 'last');
    eq(await Deno.readTextFile(main), before, 'board.json intocado');
    const index = JSON.parse(await Deno.readTextFile(`${dir}/canvas/tabs.json`));
    eq(index.tabs.map((t: { id: string }) => t.id), ['main']);
  }, async (dir) => {
    await oldBoard(dir);
    before = await Deno.readTextFile(`${dir}/board.json`);
  });
});

Deno.test('abas: criar, renomear, erros de título e excluir só pela tela', async () => {
  await withCanvas(async ({ ui, api, dir }) => {
    const created = await call(api, 'POST', '/canvas/tabs', { title: 'Pagamentos' });
    eq(created.status, 201);
    const id = String(pick(created.body, 'tab.id'));
    assert(/^t-[a-f0-9]{8}$/.test(id), id);
    eq((await call(api, 'POST', '/canvas/tabs', { title: 'pagamentos' })).status, 409);
    const bad = await call(api, 'POST', '/canvas/tabs', { title: '' });
    eq([bad.status, pick(bad.body, 'error')], [422, 'invalid_title']);
    const renamed = await call(api, 'PUT', `/canvas/tabs/${id}`, { title: 'Cobrança' });
    eq(pick(renamed.body, 'tab.title'), 'Cobrança');
    await call(api, 'POST', '/canvas/shapes', { tab: id, ...note('x') });
    const forbidden = await call(api, 'DELETE', `/canvas/tabs/${id}`);
    eq(forbidden.status, 403);
    const removed = await call(ui, 'DELETE', `/canvas/tabs/${id}`);
    eq(removed.status, 200);
    const trash = String(pick(removed.body, 'trash'));
    assert(trash.startsWith(`${dir}/canvas/trash/${id}-`), trash);
    const kept = await readBoardDocument(trash);
    assert(kept.kind === 'ok' && Object.keys(kept.doc.snapshot.document.store).length === 1, 'conteúdo vai para a lixeira');
    const last = await call(ui, 'DELETE', '/canvas/tabs/main');
    eq([last.status, pick(last.body, 'error')], [409, 'last_tab']);
    const gone = await call(api, 'GET', `/canvas/snapshot?tab=${id}`);
    eq([gone.status, pick(gone.body, 'error')], [404, 'tab_not_found']);
  });
});

Deno.test('abas: limite de 30', async () => {
  await withCanvas(async ({ api }) => {
    for (let i = 1; i < MAX_TABS; i++) {
      eq((await call(api, 'POST', '/canvas/tabs', { title: `Aba ${i}` })).status, 201);
    }
    const over = await call(api, 'POST', '/canvas/tabs', { title: 'Demais' });
    eq([over.status, pick(over.body, 'error')], [409, 'tab_limit']);
  });
});

Deno.test('resolução: sem tab vai para a aba em foco; explícito vence; eco sempre', async () => {
  await withCanvas(async ({ api }) => {
    const id = String(pick((await call(api, 'POST', '/canvas/tabs', { title: 'Pagamentos' })).body, 'tab.id'));
    const idle = await call(api, 'POST', '/canvas/shapes', note('sem tela'));
    eq([pick(idle.body, 'tab.id'), pick(idle.body, 'resolvedBy')], ['main', 'focus']);
    const screen = fakeScreen(id);
    const byFocus = await call(api, 'POST', '/canvas/shapes', note('na tela'));
    eq([pick(byFocus.body, 'tab.id'), pick(byFocus.body, 'resolvedBy'), pick(byFocus.body, 'focusTabId')], [id, 'focus', id]);
    const explicit = await call(api, 'POST', '/canvas/shapes?tab=main', note('fixada'));
    eq([pick(explicit.body, 'tab.id'), pick(explicit.body, 'resolvedBy')], ['main', 'param']);
    eq(pick((await call(api, 'GET', '/canvas/snapshot?tab=main')).body, 'shapes'), 2);
    eq(pick((await call(api, 'GET', `/canvas/info?tab=${id}`)).body, 'peers'), 1);
    const tabs = await call(api, 'GET', '/canvas/tabs');
    eq([pick(tabs.body, 'focus.tabId'), pick(tabs.body, 'focus.source'), pick(tabs.body, 'tabs.1.focused')], [id, 'screen', true]);
    // Só quem assina a aba recebe o diff dela.
    eq(screen.got.filter((m) => m.type === 'diff').length, 1);
    const conflict = await call(api, 'POST', '/canvas/shapes?tab=main', { tab: id, ...note('?') });
    eq(pick(conflict.body, 'error'), 'tab_conflict');
  });
});

Deno.test('erros acionáveis: tab_not_found lista as abas; clear exige tab', async () => {
  await withCanvas(async ({ api }) => {
    const missing = await call(api, 'GET', '/canvas/snapshot?tab=t-1234abcd');
    eq(missing.status, 404);
    assert(String(pick(missing.body, 'message')).includes('main (Principal)'), 'mensagem lista abas');
    eq(pick(missing.body, 'tabs.0.id'), 'main');
    const clear = await call(api, 'POST', '/canvas/clear');
    eq([clear.status, pick(clear.body, 'error')], [400, 'tab_required']);
    await call(api, 'POST', '/canvas/shapes', note('x'));
    const ok = await call(api, 'POST', '/canvas/clear?tab=main');
    eq([ok.status, pick(ok.body, 'tab.id')], [200, 'main']);
    eq(pick((await call(api, 'GET', '/canvas/info?tab=main')).body, 'shapes'), 0);
  });
});

Deno.test('broadcast isolado: telas em abas diferentes não veem frames uma da outra', async () => {
  await withCanvas(async ({ api }) => {
    const id = String(pick((await call(api, 'POST', '/canvas/tabs', { title: 'B' })).body, 'tab.id'));
    const a = fakeScreen('main');
    const b = fakeScreen(id);
    await call(api, 'POST', `/canvas/shapes?tab=${id}`, note('só B'));
    await call(api, 'POST', '/canvas/clear?tab=main');
    const board = (got: Record<string, unknown>[]) =>
      got.filter((m) => m.type !== 'tabs').map((m) => [m.type, m.tabId]);
    eq(board(b.got), [['diff', id]]);
    eq(board(a.got), [['snapshot', 'main']]);
  });
});

Deno.test('frame por aba: só a tela envia; eco nos headers; stale após mudança', async () => {
  await withCanvas(async ({ ui, api }) => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
    const post = (h: typeof ui, q: string) => {
      const url = new URL(`http://127.0.0.1/canvas/frame${q}`);
      return h(new Request(url, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: png }), url);
    };
    eq((await post(api, '?tab=main')).status, 403);
    eq((await post(ui, '')).status, 400);
    eq((await post(ui, '?tab=main')).status, 200);
    const frame = await call(api, 'GET', '/canvas/frame.png?tab=main');
    eq([frame.status, frame.headers.get('x-canvas-tab'), frame.headers.get('x-canvas-stale')], [200, 'main', '0']);
    await new Promise((r) => setTimeout(r, 5));
    await call(api, 'POST', '/canvas/shapes?tab=main', note('depois'));
    eq((await call(api, 'GET', '/canvas/frame.png?tab=main')).headers.get('x-canvas-stale'), '1');
    const id = String(pick((await call(api, 'POST', '/canvas/tabs', { title: 'Sem tela' })).body, 'tab.id'));
    const none = await call(api, 'GET', `/canvas/frame.png?tab=${id}`);
    eq([none.status, pick(none.body, 'error'), pick(none.body, 'tab.id')], [404, 'no_frame_yet', id]);
  });
});

Deno.test('lados: a AI API não serve página, WS nem diálogo; show só avisa a tela', async () => {
  await withCanvas(async ({ api }) => {
    eq((await call(api, 'GET', '/canvas')).status, 403);
    eq((await call(api, 'GET', '/canvas/ws')).status, 403);
    eq((await call(api, 'POST', '/canvas/import-pick')).status, 403);
    const screen = fakeScreen('main');
    const id = String(pick((await call(api, 'POST', '/canvas/tabs', { title: 'Abrir' })).body, 'tab.id'));
    eq((await call(api, 'POST', `/canvas/tabs/${id}/show`)).status, 200);
    eq(screen.got.find((m) => m.type === 'show'), { type: 'show', tabId: id, title: 'Abrir' });
  });
});

Deno.test('aba ilegível fica somente leitura e o arquivo é preservado', async () => {
  const broken = '{quebrado';
  await withCanvas(async ({ api, problems, dir }) => {
    eq(problems.length, 1);
    assert(problems[0].includes('t-0000000b'), problems[0]);
    const snap = await call(api, 'GET', '/canvas/snapshot?tab=t-0000000b');
    eq([snap.status, pick(snap.body, 'error')], [409, 'tab_broken']);
    const write = await call(api, 'POST', '/canvas/shapes?tab=t-0000000b', note('x'));
    eq(write.status, 409);
    eq(pick((await call(api, 'GET', '/canvas/tabs')).body, 'tabs.1.broken'), true);
    eq(await Deno.readTextFile(`${dir}/canvas/tabs/t-0000000b.json`), broken);
  }, async (dir) => {
    await Deno.mkdir(`${dir}/tabs`);
    await Deno.writeTextFile(`${dir}/tabs/t-0000000b.json`, broken);
    await Deno.writeTextFile(`${dir}/tabs.json`, JSON.stringify({
      version: 1,
      tabs: [
        { id: 'main', title: 'Principal', createdAt: 'x' },
        { id: 't-0000000b', title: 'Quebrada', createdAt: 'x' },
      ],
      lastFocusedTabId: 'main',
    }));
  });
});

Deno.test('tabs.json corrompido: cópia preservada e índice reconstruído com as órfãs', async () => {
  await withCanvas(async ({ api, problems, dir }) => {
    eq(problems.length, 1);
    const names = [...Deno.readDirSync(`${dir}/canvas`)].map((e) => e.name);
    assert(names.some((n) => n.startsWith('tabs.json.corrupt-')), names.join(','));
    const r = await call(api, 'GET', '/canvas/tabs');
    eq((r.body as { tabs: { id: string; title: string; shapes: number }[] }).tabs.map((t) => [t.id, t.title, t.shapes]), [
      ['main', 'Principal', 2],
      ['t-0000000c', 'Recuperada t-0000000c', 1],
    ]);
  }, async (dir) => {
    await oldBoard(dir);
    await Deno.mkdir(`${dir}/tabs`);
    await Deno.writeTextFile(`${dir}/tabs/t-0000000c.json`, JSON.stringify({ version: 1, snapshot: textSnapshot(['shape:c']), updatedAt: 'x' }));
    await Deno.writeTextFile(`${dir}/tabs.json`, '{lixo');
  });
});

Deno.test('import replace grande demais: 413 tab_too_large sem tocar na aba', async () => {
  await withCanvas(async ({ api }) => {
    await call(api, 'POST', '/canvas/shapes', note('fica'));
    const big = { 'asset:x': { id: 'asset:x', typeName: 'asset', src: 'x'.repeat(20 * 1024 * 1024 - 40 * 1024) } };
    const r = await call(api, 'POST', '/canvas/import?mode=replace&tab=main', { version: 1, snapshot: { document: { store: big } } });
    eq([r.status, pick(r.body, 'error')], [413, 'tab_too_large']);
    eq(pick((await call(api, 'GET', '/canvas/info?tab=main')).body, 'shapes'), 1);
    const noTab = await call(api, 'POST', '/canvas/import?mode=replace', { version: 1, snapshot: textSnapshot(['a']) });
    eq(pick(noTab.body, 'error'), 'tab_required');
  });
});

Deno.test('restart restaura todas as abas (títulos, ordem e conteúdo)', async () => {
  await withCanvas(async ({ api, reboot }) => {
    const id = String(pick((await call(api, 'POST', '/canvas/tabs', { title: 'Segunda' })).body, 'tab.id'));
    await call(api, 'POST', '/canvas/shapes?tab=main', note('um'));
    await call(api, 'POST', `/canvas/shapes?tab=${id}`, { shapes: [{ kind: 'note', text: 'a' }, { kind: 'note', text: 'b' }] });
    eq(await reboot(), []);
    const r = await call(api, 'GET', '/canvas/tabs');
    eq((r.body as { tabs: { id: string; title: string; shapes: number }[] }).tabs.map((t) => [t.id, t.title, t.shapes]), [
      ['main', 'Principal', 1],
      [id, 'Segunda', 2],
    ]);
  });
});

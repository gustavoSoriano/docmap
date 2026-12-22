import {
  importedNames,
  linkedMacroIds,
  remapMacroIds,
  uniqueName,
} from './bundle.ts';
import { parseBundle } from './bundle-parse.ts';
import type { ImportBundle } from './bundle.ts';
import type { BoardHub } from './hub.ts';
import { hubOf } from './tab-registry.ts';
import {
  type CanvasImportResult,
  exportAll,
  exportTab,
  importBundle,
  isImportFailure,
} from './transfer.ts';
import { createMacro, getMacroById, listMacros } from '../macros/store.ts';
import { createNote, getNoteById, updateNote } from '../notes/store.ts';
import { readAttachment, saveAttachment } from '../notes/attachments.ts';
import { call, pick, textSnapshot, withCanvas } from './testing.ts';
import type { BoardSnapshot } from './types.ts';

const assertEquals = (actual: unknown, expected: unknown): void => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`esperado ${e}, recebido ${a}`);
};

const geo = (id: string, extra: Record<string, unknown>) => ({
  id,
  typeName: 'shape',
  type: 'geo',
  x: 0,
  y: 0,
  props: { label: id },
  ...extra,
});

const board = (): BoardSnapshot => ({
  document: {
    store: {
      'shape:a': geo('shape:a', { macroId: 'm-1' }),
      'shape:b': geo('shape:b', { macroId: 'm-1' }),
      'shape:c': geo('shape:c', { url: 'https://exemplo.com' }),
    },
  },
});

/** Canvas isolado + pasta de anexos de notas temporária. */
const withTempBoard = (fn: (main: BoardHub) => Promise<void>): Promise<void> =>
  withCanvas(async ({ dir }) => {
    Deno.env.set('DOCMAP_NOTES_DIR', `${dir}/notes`);
    try {
      await fn(hubOf('main')!);
    } finally {
      Deno.env.delete('DOCMAP_NOTES_DIR');
    }
  });

const parsed = (v: unknown): ImportBundle => {
  const r = parseBundle(JSON.parse(JSON.stringify(v)));
  if ('error' in r) throw new Error(r.error);
  return r.bundle;
};

const ok = (r: Awaited<ReturnType<typeof importBundle>>): CanvasImportResult => {
  if (isImportFailure(r)) throw new Error(`${r.error}: ${r.message}`);
  return r;
};

const refCounts = (r: CanvasImportResult) => ({
  shapes: r.shapes,
  macrosCreated: r.macrosCreated,
  macrosReused: r.macrosReused,
  notesCreated: r.notesCreated,
  notesReused: r.notesReused,
});

Deno.test('bundle: linkedMacroIds sem repetição', () => {
  assertEquals(linkedMacroIds(board()), ['m-1']);
});

Deno.test('bundle: remapMacroIds troca só o que está no mapa', () => {
  const out = remapMacroIds(board(), new Map([['m-1', 'm-9']]));
  assertEquals(out.document.store['shape:a'].macroId, 'm-9');
  assertEquals(out.document.store['shape:c'].url, 'https://exemplo.com');
});

Deno.test('bundle: uniqueName evita colisão', () => {
  assertEquals(uniqueName('x', new Set()), 'x');
  assertEquals(uniqueName('x', new Set(['x'])), 'x-importada');
  assertEquals(
    uniqueName('x', new Set(['x', 'x-importada'])),
    'x-importada-2',
  );
});

Deno.test('bundle: importedNames acha só as variantes geradas', () => {
  const taken = new Set([
    'x',
    'x-importada',
    'x-importada-3',
    'x-importada-a',
    'xy',
  ]);
  assertEquals(importedNames('x', taken), [
    'x',
    'x-importada',
    'x-importada-3',
  ]);
});

Deno.test('bundle: parseBundle rejeita lixo e aceita board.json, v1 e v2', () => {
  assertEquals('error' in parseBundle({ kind: 'outro', version: 1 }), true);
  assertEquals('error' in parseBundle({ version: 1, snapshot: {} }), true);
  assertEquals('error' in parseBundle({ version: 3, snapshot: board() }), true);
  assertEquals('error' in parseBundle({ version: 2, tabs: [] }), true);
  const raw = parseBundle({ version: 1, snapshot: board() });
  assertEquals('bundle' in raw && raw.bundle.macros.length, 0);
  assertEquals('bundle' in raw && raw.bundle.tabs[0].title, null);
  const legacy = parseBundle({ kind: 'docmap-canvas', version: 1, snapshot: board(), tab: { title: '  Antiga ' } });
  assertEquals('bundle' in legacy && legacy.bundle.tabs[0].title, 'Antiga');
  const v2 = parseBundle({ kind: 'docmap-blueprint', version: 2, tabs: [{ title: 'A', snapshot: board() }, { title: 'B', snapshot: board() }] });
  assertEquals('bundle' in v2 && v2.bundle.tabs.map((t) => t.title), ['A', 'B']);
});

Deno.test('transfer: exporta e importa em outra máquina (replace na aba)', async () => {
  await withTempBoard(async (main) => {
    const src = await Deno.openKv(':memory:');
    const dst = await Deno.openKv(':memory:');
    try {
      const m = await createMacro(src, {
        name: 'deploy',
        title: 'Deploy',
        script: 'echo oi',
      });
      // Na máquina de destino já existe outra macro com o mesmo nome.
      await createMacro(dst, { name: 'deploy', title: 'X', script: 'ls' });
      main.restore(remapMacroIds(board(), new Map([['m-1', m.id]])), null);

      const bundle = await exportTab(src, main, 'Principal');
      assertEquals(bundle.macros.map((x) => x.id), [m.id]);
      assertEquals(bundle.tab, { title: 'Principal' });

      const res = ok(await importBundle(dst, parsed(bundle), { mode: 'replace', hub: main }));
      assertEquals(refCounts(res), {
        shapes: 3,
        macrosCreated: 1,
        macrosReused: 0,
        notesCreated: 0,
        notesReused: 0,
      });
      const newId = main.getSnapshot().document.store['shape:a'].macroId;
      const created = await getMacroById(dst, String(newId));
      assertEquals(created?.script, 'echo oi');
      assertEquals(created?.name, 'deploy-importada');

      // Reimportar o MESMO arquivo acha a cópia 'deploy-importada'.
      const twice = ok(await importBundle(dst, parsed(bundle), { mode: 'replace', hub: main }));
      assertEquals(twice.macrosCreated, 0);
      assertEquals(twice.macrosReused, 1);
      assertEquals((await listMacros(dst)).length, 2);

      // Reimportar o próprio export no destino reaproveita pelo id.
      const again = ok(await importBundle(dst, parsed(await exportTab(dst, main, 'Principal')), { mode: 'replace', hub: main }));
      assertEquals(again.macrosReused, 1);
      assertEquals((await listMacros(dst)).length, 2);
    } finally {
      src.close();
      dst.close();
    }
  });
});

Deno.test('transfer: notas e imagens sobrevivem à importação e reimportação', async () => {
  await withTempBoard(async (main) => {
    const src = await Deno.openKv(':memory:');
    const dst = await Deno.openKv(':memory:');
    try {
      const note = await createNote(src, {
        title: 'Guia',
        content: 'Inicial',
        tags: ['guia'],
        category: '',
      });
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
      const image = await saveAttachment(note.id, png, 'image/png');
      if (!image) throw new Error('falha ao criar anexo');
      await updateNote(src, note.id, {
        content: `## Guia\n![imagem](${image.url})`,
      });
      main.restore({
        document: {
          store: { 'shape:note': geo('shape:note', { noteId: note.id }) },
        },
      }, null);
      const bundle = await exportTab(src, main, 'Principal');
      assertEquals(bundle.notes.length, 1);
      assertEquals(bundle.notes[0].attachments.length, 1);
      const first = ok(await importBundle(dst, parsed(bundle), { mode: 'replace', hub: main }));
      assertEquals(first.notesCreated, 1);
      const importedId = String(
        main.getSnapshot().document.store['shape:note'].noteId,
      );
      const imported = await getNoteById(dst, importedId);
      if (!imported) throw new Error('nota importada ausente');
      assertEquals(imported.title, 'Guia');
      const filename = imported.content.match(/\/attachments\/([^)]*)/)?.[1];
      if (!filename) throw new Error('anexo não remapeado');
      const attached = await readAttachment(importedId, filename);
      assertEquals(Array.from(attached?.bytes ?? []), Array.from(png));
      await updateNote(dst, importedId, { content: 'Alteração local' });
      const second = ok(await importBundle(dst, parsed(bundle), { mode: 'replace', hub: main }));
      assertEquals(second.notesReused, 1);
      assertEquals(
        main.getSnapshot().document.store['shape:note'].noteId,
        importedId,
      );
      assertEquals(
        (await getNoteById(dst, importedId))?.content,
        'Alteração local',
      );
    } finally {
      src.close();
      dst.close();
    }
  });
});

Deno.test('transfer: v1 antigo (sem tab) importa como aba nova "Importada <data>"', async () => {
  await withCanvas(async ({ api }) => {
    const old = { kind: 'docmap-blueprint', version: 1, exportedAt: 'x', snapshot: textSnapshot(['shape:z']), macros: [], notes: [] };
    const r = await call(api, 'POST', '/canvas/import', old);
    assertEquals(r.status, 200);
    assertEquals(pick(r.body, 'mode'), 'new');
    const title = String(pick(r.body, 'tabs.0.title'));
    assertEquals(title.startsWith('Importada '), true);
    const id = String(pick(r.body, 'tabs.0.id'));
    assertEquals(pick((await call(api, 'GET', `/canvas/info?tab=${id}`)).body, 'shapes'), 1);
    assertEquals(pick((await call(api, 'GET', '/canvas/info?tab=main')).body, 'shapes'), 0);
    // board.json cru também vira aba nova.
    const rawBoard = await call(api, 'POST', '/canvas/import', { version: 1, snapshot: textSnapshot(['a', 'b']) });
    assertEquals(pick(rawBoard.body, 'tabs.0.shapes'), 2);
  });
});

Deno.test('transfer: export v2 de todas as abas e import recria cada aba', async () => {
  await withCanvas(async ({ api, kv }) => {
    const id = String(pick((await call(api, 'POST', '/canvas/tabs', { title: 'Pagamentos' })).body, 'tab.id'));
    await call(api, 'POST', '/canvas/shapes?tab=main', { shapes: [{ kind: 'note', text: 'm' }] });
    await call(api, 'POST', `/canvas/shapes?tab=${id}`, { shapes: [{ kind: 'note', text: 'p1' }, { kind: 'note', text: 'p2' }] });
    const v2 = await exportAll(kv);
    assertEquals(v2.version, 2);
    assertEquals(v2.tabs.map((t) => [t.title, Object.keys(t.snapshot.document.store).length]), [['Principal', 1], ['Pagamentos', 2]]);
    const viaHttp = await call(api, 'GET', '/canvas/export?all=1');
    assertEquals(pick(viaHttp.body, 'version'), 2);
    const one = await call(api, 'GET', `/canvas/export?tab=${id}`);
    assertEquals([pick(one.body, 'version'), pick(one.body, 'tab.title')], [1, 'Pagamentos']);
    const r = await call(api, 'POST', '/canvas/import?mode=new', v2);
    assertEquals(r.status, 200);
    assertEquals((r.body as { tabs: { title: string; shapes: number }[] }).tabs.map((t) => [t.title, t.shapes]), [['Principal 2', 1], ['Pagamentos 2', 2]]);
    const replaceV2 = await call(api, 'POST', '/canvas/import?mode=replace&tab=main', v2);
    assertEquals(pick(replaceV2.body, 'error'), 'replace_needs_one_tab');
  });
});

Deno.test('bundle rejeita anexos de notas inválidos', () => {
  const note = {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'x',
    content: '',
    tags: [],
    category: '',
    createdAt: '',
    updatedAt: '',
  };
  const parsed = parseBundle({
    version: 1,
    snapshot: board(),
    notes: [{
      note,
      attachments: [{
        filename: '../x.png',
        contentType: 'image/png',
        data: 'AAAA',
      }],
    }],
  });
  assertEquals('error' in parsed, true);
});

// Rotas de exportar/importar. Como o backup do sistema: o webview não baixa
// via <a download> nem abre <input type=file>, então exportar grava direto em
// ~/Downloads e importar abre o diálogo nativo (osascript).
//
//   GET  /canvas/export[?tab=|?all=1]  → pacote JSON (v1 de uma aba, v2 de todas)
//   POST /canvas/export[?tab=|?all=1]  → grava em ~/Downloads/docmap-blueprint-…
//   POST /canvas/import?mode=new|replace[&tab=]  → body = pacote JSON
//   POST /canvas/import-pick?mode=…    → diálogo nativo (só na tela)

import { openFileDialog } from '../window/dialog.ts';
import { json } from '../server/response.ts';
import { parseBundle } from './bundle-parse.ts';
import { type CanvasSide, uiOnly } from './side.ts';
import { getIndex } from './tab-registry.ts';
import { tabRequired } from './tab-resolve.ts';
import { notifyTabs } from './tab-state.ts';
import { tabErrorResponse, targetOf } from './tab-target.ts';
import { exportAll, exportTab, importBundle, isImportFailure } from './transfer.ts';
import { dropFrame } from './frames.ts';

/** Inclui o desenho e as imagens das notas, codificadas no pacote JSON. */
const MAX_FILE_BYTES = 128 * 1024 * 1024;

const stampOf = (iso: string): string =>
  iso.slice(0, 16).replace('T', '-').replace(':', '');

export const slugOf = (title: string): string =>
  title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** Pacote pedido: todas as abas (v2) ou uma (v1, `?tab=` ou foco). */
const bundleFor = async (kv: Deno.Kv, url: URL) => {
  if (url.searchParams.get('all') === '1') {
    return { bundle: await exportAll(kv), name: 'todas', extra: {} };
  }
  const t = targetOf(url.searchParams.get('tab'));
  if (t instanceof Response) return t;
  const bundle = await exportTab(kv, t.hub, t.echo.tab.title);
  return { bundle, name: slugOf(t.echo.tab.title) || t.echo.tab.id, extra: t.echo };
};

const getExport = async (kv: Deno.Kv, url: URL): Promise<Response> => {
  const found = await bundleFor(kv, url);
  return found instanceof Response ? found : json(found.bundle);
};

const saveToDownloads = async (kv: Deno.Kv, url: URL): Promise<Response> => {
  const found = await bundleFor(kv, url);
  if (found instanceof Response) return found;
  const contents = JSON.stringify(found.bundle, null, 2);
  if (new TextEncoder().encode(contents).length > MAX_FILE_BYTES) {
    return json({ error: 'bundle_too_large', message: 'O blueprint ultrapassa o limite de 128 MB.' }, 413);
  }
  const filename = `docmap-blueprint-${found.name}-${stampOf(found.bundle.exportedAt)}.json`;
  const path = `${Deno.env.get('HOME') ?? '.'}/Downloads/${filename}`;
  await Deno.writeTextFile(path, contents);
  const b = found.bundle;
  return json({
    ok: true,
    path,
    filename,
    tabs: b.version === 2 ? b.tabs.length : 1,
    shapes: b.version === 2
      ? b.tabs.reduce((n, t) => n + Object.keys(t.snapshot.document.store).length, 0)
      : Object.keys(b.snapshot.document.store).length,
    macros: b.macros.length,
    notes: b.notes.length,
    ...found.extra,
  });
};

const importBody = async (kv: Deno.Kv, url: URL, body: unknown): Promise<Response> => {
  const mode = url.searchParams.get('mode') ?? 'new';
  if (mode !== 'new' && mode !== 'replace') {
    return json({ error: 'invalid_mode', message: 'mode deve ser new ou replace' }, 400);
  }
  const parsed = parseBundle(body);
  if ('error' in parsed) return json({ error: 'invalid_bundle', message: parsed.error }, 400);
  let target: Parameters<typeof importBundle>[2] = { mode: 'new' };
  if (mode === 'replace') {
    const param = url.searchParams.get('tab');
    if (!param) return tabErrorResponse(tabRequired('replace substitui uma aba inteira', getIndex()));
    const t = targetOf(param);
    if (t instanceof Response) return t;
    target = { mode: 'replace', hub: t.hub };
  }
  const result = await importBundle(kv, parsed.bundle, target);
  if (isImportFailure(result)) {
    return json({ error: result.error, message: result.message }, result.status);
  }
  if (result.mode === 'replace') dropFrame(result.tabs[0].id);
  notifyTabs();
  return json({ ok: true, ...result });
};

const readPicked = async (path: string): Promise<unknown> => {
  const stat = await Deno.stat(path);
  if (!stat.isFile || stat.size > MAX_FILE_BYTES) {
    throw new Error('arquivo grande demais');
  }
  return JSON.parse(await Deno.readTextFile(path));
};

const importPicked = async (kv: Deno.Kv, url: URL): Promise<Response> => {
  const path = await openFileDialog('Selecionar blueprint do docmap');
  if (!path) return json({ cancelled: true });
  let body: unknown;
  try {
    body = await readPicked(path);
  } catch (err) {
    console.warn('canvas import: arquivo escolhido inválido', path, err);
    const message = err instanceof Error ? err.message : 'arquivo inválido';
    return json({ error: 'invalid_file', message }, 400);
  }
  return importBody(kv, url, body);
};

const importPosted = async (kv: Deno.Kv, req: Request, url: URL): Promise<Response> => {
  let body: unknown;
  try {
    body = await req.json();
  } catch (err) {
    return json({ error: 'invalid_json', message: String(err) }, 400);
  }
  return importBody(kv, url, body);
};

const exportFailed = (err: unknown): Response => {
  console.error('canvas: falha ao exportar', err);
  return json({ error: 'export_failed', message: err instanceof Error ? err.message : 'Falha ao exportar' }, 500);
};

/** Responde as rotas de transferência; null se a rota não é daqui. */
export const routeCanvasTransfer = (
  kv: Deno.Kv,
  req: Request,
  url: URL,
  side: CanvasSide,
): Promise<Response> | Response | null => {
  const { pathname } = url;
  if (pathname === '/canvas/export') {
    if (req.method === 'GET') return getExport(kv, url).catch(exportFailed);
    if (req.method === 'POST') return saveToDownloads(kv, url).catch(exportFailed);
  }
  if (req.method !== 'POST') return null;
  if (pathname === '/canvas/import') return importPosted(kv, req, url);
  if (pathname === '/canvas/import-pick') {
    return side === 'ui' ? importPicked(kv, url) : uiOnly('o diálogo de arquivo é da tela');
  }
  return null;
};

// Rotas de exportar/importar o canvas. Como o backup do sistema: o webview
// não baixa via <a download> nem abre <input type=file>, então exportar
// grava direto em ~/Downloads e importar abre o diálogo nativo (osascript).
//
//   GET  /canvas/export       → pacote JSON bruto (curl / IA)
//   POST /canvas/export       → grava ~/Downloads/docmap-blueprint-<data>.json
//   POST /canvas/import       → body = pacote JSON
//   POST /canvas/import-pick  → diálogo nativo de arquivo

import { openFileDialog } from '../window/dialog.ts';
import { json } from '../server/response.ts';
import { parseBundle } from './bundle.ts';
import { exportCanvas, importCanvas } from './transfer.ts';

/** Inclui o desenho e as imagens das notas, codificadas no pacote JSON. */
const MAX_FILE_BYTES = 128 * 1024 * 1024;

const stampOf = (iso: string): string =>
  iso.slice(0, 16).replace('T', '-').replace(':', '');

const saveToDownloads = async (kv: Deno.Kv): Promise<Response> => {
  const bundle = await exportCanvas(kv);
  const contents = JSON.stringify(bundle, null, 2);
  if (new TextEncoder().encode(contents).length > MAX_FILE_BYTES) {
    return json({
      error: 'bundle_too_large',
      message: 'O blueprint ultrapassa o limite de 128 MB.',
    }, 413);
  }
  const filename = `docmap-blueprint-${stampOf(bundle.exportedAt)}.json`;
  const path = `${Deno.env.get('HOME') ?? '.'}/Downloads/${filename}`;
  await Deno.writeTextFile(path, contents);
  return json({
    ok: true,
    path,
    filename,
    shapes: Object.keys(bundle.snapshot.document.store).length,
    macros: bundle.macros.length,
    notes: bundle.notes.length,
  });
};

const importBody = async (kv: Deno.Kv, body: unknown): Promise<Response> => {
  const parsed = parseBundle(body);
  if ('error' in parsed) {
    return json({ error: 'invalid_bundle', message: parsed.error }, 400);
  }
  return json({ ok: true, ...await importCanvas(kv, parsed.bundle) });
};

const readPicked = async (path: string): Promise<unknown> => {
  const stat = await Deno.stat(path);
  if (!stat.isFile || stat.size > MAX_FILE_BYTES) {
    throw new Error('arquivo grande demais');
  }
  return JSON.parse(await Deno.readTextFile(path));
};

const importPicked = async (kv: Deno.Kv): Promise<Response> => {
  const path = await openFileDialog('Selecionar blueprint do docmap');
  if (!path) return json({ cancelled: true });
  let body: unknown;
  try {
    body = await readPicked(path);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'arquivo inválido';
    return json({ error: 'invalid_file', message }, 400);
  }
  return importBody(kv, body);
};

const importPosted = async (kv: Deno.Kv, req: Request): Promise<Response> => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  return importBody(kv, body);
};

/** Responde as rotas de transferência; null se a rota não é daqui. */
export const routeCanvasTransfer = (
  kv: Deno.Kv,
  req: Request,
  pathname: string,
): Promise<Response> | null => {
  if (pathname === '/canvas/export') {
    if (req.method === 'GET') return exportCanvas(kv).then((b) => json(b));
    if (req.method === 'POST') {
      return saveToDownloads(kv).catch((err) =>
        json({
          error: 'export_failed',
          message: err instanceof Error ? err.message : 'Falha ao exportar',
        }, 500)
      );
    }
  }
  if (req.method !== 'POST') return null;
  if (pathname === '/canvas/import') return importPosted(kv, req);
  if (pathname === '/canvas/import-pick') return importPicked(kv);
  return null;
};

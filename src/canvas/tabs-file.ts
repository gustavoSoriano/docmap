// I/O do índice e dos arquivos das abas. Escritas atômicas (tmp + rename) e
// em fila: duas gravações do tabs.json nunca disputam o mesmo tmp.

import { parseIndex } from './tabs-index-parse.ts';
import type { TabsIndex } from './tabs-index.ts';
import {
  type CanvasPaths,
  dirOf,
  tabIdFromFileName,
  tabsDir,
  tabsIndexPath,
} from './tab-path.ts';

export type IndexRead =
  | { readonly kind: 'ok'; readonly index: TabsIndex }
  | { readonly kind: 'missing' }
  | { readonly kind: 'error'; readonly reason: string };

export const readTabsIndex = async (paths: CanvasPaths): Promise<IndexRead> => {
  let raw: string;
  try {
    raw = await Deno.readTextFile(tabsIndexPath(paths));
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return { kind: 'missing' };
    throw err;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    return { kind: 'error', reason: `JSON inválido: ${String(err)}` };
  }
  const parsed = parseIndex(data);
  return 'error' in parsed
    ? { kind: 'error', reason: parsed.error }
    : { kind: 'ok', index: parsed.index };
};

let chain: Promise<void> = Promise.resolve();

const writeAtomic = async (path: string, body: string): Promise<void> => {
  await Deno.mkdir(dirOf(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await Deno.writeTextFile(tmp, body);
  await Deno.rename(tmp, path);
};

/** Grava o índice; erros propagam para quem pediu a mudança. */
export const writeTabsIndex = (
  paths: CanvasPaths,
  index: TabsIndex,
): Promise<void> => {
  const body = JSON.stringify(index, null, 2);
  const run = chain.then(() => writeAtomic(tabsIndexPath(paths), body));
  // A fila segue mesmo se esta escrita falhar; o erro vai para quem chamou.
  chain = run.then(
    () => undefined,
    (err) => console.error('canvas: falha ao gravar tabs.json', err),
  );
  return run;
};

/** Ids das abas com arquivo em tabs/ (só nomes válidos). */
export const listTabFiles = async (paths: CanvasPaths): Promise<string[]> => {
  const ids: string[] = [];
  try {
    for await (const entry of Deno.readDir(tabsDir(paths))) {
      const id = entry.isFile ? tabIdFromFileName(entry.name) : null;
      if (id) ids.push(id);
    }
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return [];
    throw err;
  }
  return ids.sort();
};

export const fileExists = async (path: string): Promise<boolean> => {
  try {
    return (await Deno.stat(path)).isFile;
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return false;
    throw err;
  }
};

/** Move um arquivo (aba excluída → lixeira; índice corrompido → cópia). */
export const moveFile = async (from: string, to: string): Promise<boolean> => {
  if (!await fileExists(from)) return false;
  await Deno.mkdir(dirOf(to), { recursive: true });
  await Deno.rename(from, to);
  return true;
};

export const copyFile = async (from: string, to: string): Promise<void> => {
  await Deno.mkdir(dirOf(to), { recursive: true });
  await Deno.copyFile(from, to);
};

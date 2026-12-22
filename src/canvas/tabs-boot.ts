// Boot das abas: lê (ou cria) o tabs.json, recupera abas órfãs e carrega
// cada aba no seu hub. Migração sem cópia: o board.json de sempre É a aba
// `main`. Nada ilegível vira lousa vazia: a aba fica `broken` (somente
// leitura, arquivo preservado) e o problema volta na lista para ser logado.

import { canvasFile } from '../config.ts';
import { readBoardDocument } from './board-file.ts';
import { validateSnapshot } from './board-validate.ts';
import type { BoardHub } from './hub.ts';
import { initRegistry, makeHub } from './tab-registry.ts';
import {
  type CanvasPaths,
  canvasPaths,
  corruptIndexPath,
  MAIN_TAB,
  tabFilePath,
  tabsIndexPath,
} from './tab-path.ts';
import {
  copyFile,
  fileExists,
  listTabFiles,
  readTabsIndex,
  writeTabsIndex,
} from './tabs-file.ts';
import { defaultIndex, type TabsIndex } from './tabs-index.ts';
import { withOrphans } from './tabs-index-parse.ts';

const loadIndex = async (
  paths: CanvasPaths,
  problems: string[],
): Promise<{ index: TabsIndex; dirty: boolean }> => {
  const now = new Date().toISOString();
  const read = await readTabsIndex(paths);
  if (read.kind === 'ok') return { index: read.index, dirty: false };
  if (read.kind === 'error') {
    const copy = corruptIndexPath(paths, now);
    await copyFile(tabsIndexPath(paths), copy);
    problems.push(
      `tabs.json ilegível (${read.reason}); cópia em ${copy}, índice reconstruído a partir dos arquivos`,
    );
  }
  return { index: defaultIndex(now), dirty: true };
};

const withRecovered = async (
  paths: CanvasPaths,
  index: TabsIndex,
): Promise<TabsIndex> => {
  const ids = await listTabFiles(paths);
  const hasMain = await fileExists(paths.mainFile);
  return withOrphans(
    index,
    hasMain ? [MAIN_TAB, ...ids] : ids,
    new Date().toISOString(),
  );
};

const loadHub = async (
  paths: CanvasPaths,
  id: string,
  problems: string[],
): Promise<BoardHub> => {
  const path = tabFilePath(paths, id);
  const broken = (reason: string): BoardHub => {
    problems.push(`aba ${id} somente leitura: ${reason} (${path})`);
    return makeHub(paths, id, `${reason} (${path})`);
  };
  let read;
  try {
    read = await readBoardDocument(path);
  } catch (err) {
    return broken(`falha ao ler: ${err instanceof Error ? err.message : err}`);
  }
  if (read.kind === 'missing') return makeHub(paths, id, null);
  if (read.kind === 'error') return broken(read.reason);
  const invalid = validateSnapshot(read.doc.snapshot);
  if (invalid) return broken(invalid);
  const hub = makeHub(paths, id, null);
  hub.restore(read.doc.snapshot, read.doc.updatedAt);
  return hub;
};

/** Carrega todas as abas. Devolve os problemas encontrados (para log). */
export const bootCanvasTabs = async (
  mainFile: string = canvasFile(),
): Promise<string[]> => {
  const paths = canvasPaths(mainFile);
  const problems: string[] = [];
  const loaded = await loadIndex(paths, problems);
  const index = await withRecovered(paths, loaded.index);
  if (loaded.dirty || index !== loaded.index) {
    await writeTabsIndex(paths, index);
  }
  const hubs = new Map<string, BoardHub>();
  for (const tab of index.tabs) {
    hubs.set(tab.id, await loadHub(paths, tab.id, problems));
  }
  initRegistry(paths, index, hubs);
  return problems;
};

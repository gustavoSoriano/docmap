// Registro das abas: índice + um BoardHub por aba. Estado de runtime
// declarado (como o hub único era). Mudanças no índice são serializadas e
// gravadas no disco ANTES de valerem em memória; criar aba grava primeiro o
// arquivo da aba e depois o índice (se cair no meio, o boot recupera a órfã).

import { writeBoardDocument } from './board-file.ts';
import { cancelTab, flushTab, schedulePersist } from './board-persist.ts';
import { emptySnapshot } from './board-validate.ts';
import { dropFrame } from './frames.ts';
import { type BoardHub, createBoardHub } from './hub.ts';
import { broadcastTab } from './presence.ts';
import {
  type CanvasPaths,
  newTabId,
  tabFilePath,
  trashPath,
} from './tab-path.ts';
import { moveFile, writeTabsIndex } from './tabs-file.ts';
import {
  addTab,
  findTab,
  type IndexError,
  removeTab,
  renameTab as renameInIndex,
  setLastFocused as focusInIndex,
  type TabMeta,
  type TabsIndex,
} from './tabs-index.ts';

interface Registry {
  readonly paths: CanvasPaths;
  index: TabsIndex;
  readonly hubs: Map<string, BoardHub>;
}

let state: Registry | null = null;
let queue: Promise<unknown> = Promise.resolve();

// O handler confere `isCanvasReady()` antes (503); chegar aqui sem boot é bug.
const reg = (): Registry => {
  if (!state) throw new Error('canvas ainda não inicializado (bootCanvasTabs)');
  return state;
};

/** Hub de uma aba: persiste no arquivo dela e difunde só aos assinantes. */
export const makeHub = (
  paths: CanvasPaths,
  tabId: string,
  broken: string | null,
): BoardHub => {
  const path = tabFilePath(paths, tabId);
  const hub: BoardHub = createBoardHub({
    tabId,
    broken,
    persist: () => schedulePersist(tabId, path, () => hub.getSnapshot()),
    broadcast: (msg, except) => broadcastTab(tabId, msg, except),
  });
  return hub;
};

export const initRegistry = (
  paths: CanvasPaths,
  index: TabsIndex,
  hubs: Map<string, BoardHub>,
): void => {
  state = { paths, index, hubs };
};

export const isCanvasReady = (): boolean => state !== null;
export const canvasPathsNow = (): CanvasPaths => reg().paths;
export const getIndex = (): TabsIndex => reg().index;
export const hubOf = (id: string): BoardHub | undefined => reg().hubs.get(id);

/** Mudanças no índice em fila: nunca duas leem o mesmo índice velho. */
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn);
  queue = run.then(
    () => undefined,
    (err) => console.error('canvas: mudança de abas falhou', err),
  );
  return run;
};

const commit = async (index: TabsIndex): Promise<void> => {
  const r = reg();
  await writeTabsIndex(r.paths, index);
  r.index = index;
};

export const createTab = (
  title: unknown,
): Promise<{ readonly tab: TabMeta } | IndexError> =>
  serial(async () => {
    const r = reg();
    const meta = {
      id: newTabId(),
      title: String(title ?? ''),
      createdAt: new Date().toISOString(),
    };
    const next = addTab(r.index, meta);
    if ('error' in next) return next;
    const tab = findTab(next.index, meta.id)!;
    await writeBoardDocument(tabFilePath(r.paths, tab.id), emptySnapshot());
    await commit(next.index);
    r.hubs.set(tab.id, makeHub(r.paths, tab.id, null));
    return { tab };
  });

export const renameTab = (
  id: string,
  title: unknown,
): Promise<{ readonly tab: TabMeta } | IndexError> =>
  serial(async () => {
    const next = renameInIndex(reg().index, id, title);
    if ('error' in next) return next;
    await commit(next.index);
    return { tab: findTab(next.index, id)! };
  });

/** Exclui: grava o pendente, move o arquivo para a lixeira e tira do índice. */
export const deleteTab = (
  id: string,
): Promise<{ readonly fallbackTabId: string; readonly trash: string | null } | IndexError> =>
  serial(async () => {
    const r = reg();
    const next = removeTab(r.index, id);
    if ('error' in next) return next;
    // Tira o hub antes de mexer no disco: um diff que chegue durante a
    // exclusão recebe tab_not_found em vez de recriar o arquivo da aba.
    const hub = r.hubs.get(id);
    r.hubs.delete(id);
    const to = trashPath(r.paths, id, new Date().toISOString());
    let moved: boolean;
    try {
      await flushTab(id);
      moved = await moveFile(tabFilePath(r.paths, id), to);
      await commit(next.index);
    } catch (err) {
      if (hub) r.hubs.set(id, hub); // falhou: a aba continua como estava
      throw err;
    }
    cancelTab(id);
    dropFrame(id);
    return { fallbackTabId: next.index.lastFocusedTabId, trash: moved ? to : null };
  });

/** Guarda o último foco (fallback quando nenhuma tela mostra o canvas). */
export const rememberFocus = (id: string): Promise<void> =>
  serial(async () => {
    const r = reg();
    if (r.index.lastFocusedTabId === id || !findTab(r.index, id)) return;
    await commit(focusInIndex(r.index, id));
  });

/** Uso em testes — esquece o estado (o boot inicializa de novo). */
export const resetRegistryForTests = (): void => {
  state = null;
};

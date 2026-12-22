// Auto-save com debounce POR ABA: uma rajada de traços vira uma escrita só,
// e um traço numa aba só reescreve o arquivo daquela aba. O snapshot é lido
// na hora da escrita (getter), não a cada diff. Estado de runtime declarado.

import { writeBoardDocument } from './board-file.ts';
import type { BoardSnapshot } from './types.ts';

const SAVE_DEBOUNCE_MS = 400;

interface Pending {
  readonly path: string;
  readonly read: () => BoardSnapshot;
  readonly timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, Pending>();

const writeNow = async (job: Pending): Promise<void> => {
  await writeBoardDocument(job.path, job.read());
};

/** Agenda a persistência da aba (coalesce rajadas de diffs). */
export const schedulePersist = (
  tabId: string,
  path: string,
  read: () => BoardSnapshot,
): void => {
  if (pending.has(tabId)) return;
  const timer = setTimeout(() => {
    const job = pending.get(tabId);
    pending.delete(tabId);
    if (!job) return;
    writeNow(job).catch((err) =>
      console.error(`canvas: falha ao persistir a aba ${tabId}`, err)
    );
  }, SAVE_DEBOUNCE_MS);
  pending.set(tabId, { path, read, timer });
};

/** Grava agora o que estiver pendente na aba (antes de mover/excluir). */
export const flushTab = async (tabId: string): Promise<void> => {
  const job = pending.get(tabId);
  if (!job) return;
  clearTimeout(job.timer);
  pending.delete(tabId);
  await writeNow(job);
};

/** Descarta a pendência da aba sem gravar (aba excluída). */
export const cancelTab = (tabId: string): void => {
  const job = pending.get(tabId);
  if (!job) return;
  clearTimeout(job.timer);
  pending.delete(tabId);
};

/** Grava todas as pendências (testes e desligamento). */
export const flushAll = async (): Promise<void> => {
  for (const tabId of [...pending.keys()]) await flushTab(tabId);
};

/** Uso em testes — descarta pendências sem gravar. */
export const resetPersistForTests = (): void => {
  for (const tabId of [...pending.keys()]) cancelTab(tabId);
};

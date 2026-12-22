// Último frame PNG por aba (os "olhos" da IA). Estado de runtime declarado:
// fica só em memória, com teto de entradas — a aba que ninguém vê há mais
// tempo perde o frame primeiro. `stale` = imagem mais velha que o conteúdo.

const MAX_FRAMES = 20;

export interface TabFrame {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly updatedAt: string;
}

const frames = new Map<string, TabFrame>();

export const setFrame = (tabId: string, bytes: Uint8Array): string => {
  const updatedAt = new Date().toISOString();
  frames.delete(tabId);
  // Cópia normalizada: o Response exige Uint8Array<ArrayBuffer>.
  frames.set(tabId, { bytes: new Uint8Array(bytes), updatedAt });
  while (frames.size > MAX_FRAMES) {
    const oldest = frames.keys().next().value;
    if (oldest === undefined) break;
    frames.delete(oldest);
  }
  return updatedAt;
};

export const getFrame = (tabId: string): TabFrame | null =>
  frames.get(tabId) ?? null;

export const dropFrame = (tabId: string): void => {
  frames.delete(tabId);
};

export const isStale = (frame: TabFrame, contentAt: string | null): boolean =>
  contentAt !== null && frame.updatedAt < contentAt;

export const resetFramesForTests = (): void => frames.clear();

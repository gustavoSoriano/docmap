// Pacote portátil do canvas — desenho + macros vinculadas num JSON só.
// Links (`url`) e vínculos (`macroId`) já vivem nos records das formas; o
// pacote só junta as macros referenciadas (com o script) para o arquivo
// funcionar em outra máquina. Funções puras: o I/O fica em transfer.ts.

import type { Macro } from '../macros/types.ts';
import type { Note } from '../notes/types.ts';
import type { BoardRecord, BoardSnapshot } from './types.ts';

export const BUNDLE_KIND = 'docmap-blueprint';
export const LEGACY_BUNDLE_KIND = 'docmap-canvas';

/** v1: uma aba. `tab` é aditivo (o app antigo ignora campos extras). */
export interface CanvasBundle {
  readonly kind: typeof BUNDLE_KIND;
  readonly version: 1;
  readonly exportedAt: string;
  readonly tab?: { readonly title: string };
  readonly snapshot: BoardSnapshot;
  readonly macros: readonly Macro[];
  readonly notes: readonly BundledNote[];
}

/** v2: todas as abas num arquivo só (macros e notas sem repetição). */
export interface CanvasBundleV2 {
  readonly kind: typeof BUNDLE_KIND;
  readonly version: 2;
  readonly exportedAt: string;
  readonly tabs: readonly BundledTab[];
  readonly macros: readonly Macro[];
  readonly notes: readonly BundledNote[];
}

export interface BundledTab {
  readonly title: string | null;
  readonly snapshot: BoardSnapshot;
}

/** Forma única que o import consome (v1, v2 ou board.json cru). */
export interface ImportBundle {
  readonly version: 1 | 2;
  readonly exportedAt: string;
  readonly tabs: readonly BundledTab[];
  readonly macros: readonly Macro[];
  readonly notes: readonly BundledNote[];
}

export interface BundledNote {
  readonly note: Note;
  readonly attachments: readonly {
    readonly filename: string;
    readonly contentType: string;
    readonly data: string;
  }[];
}

/** Ids de macro referenciados pelas formas (sem repetição). */
export const linkedMacroIds = (snapshot: BoardSnapshot): string[] => {
  const ids = new Set<string>();
  for (const rec of Object.values(snapshot.document.store)) {
    if (typeof rec.macroId === 'string' && rec.macroId) ids.add(rec.macroId);
  }
  return [...ids];
};

export const linkedNoteIds = (snapshot: BoardSnapshot): string[] => {
  const ids = new Set<string>();
  for (const rec of Object.values(snapshot.document.store)) {
    if (typeof rec.noteId === 'string' && rec.noteId) ids.add(rec.noteId);
  }
  return [...ids];
};

export const buildBundle = (
  snapshot: BoardSnapshot,
  macros: readonly Macro[],
  exportedAt: string,
  notes: readonly BundledNote[] = [],
  title?: string,
): CanvasBundle => ({
  kind: BUNDLE_KIND,
  version: 1,
  exportedAt,
  ...(title ? { tab: { title } } : {}),
  snapshot,
  macros,
  notes,
});

export const buildBundleV2 = (
  tabs: readonly BundledTab[],
  macros: readonly Macro[],
  exportedAt: string,
  notes: readonly BundledNote[],
): CanvasBundleV2 => ({
  kind: BUNDLE_KIND,
  version: 2,
  exportedAt,
  tabs,
  macros,
  notes,
});

export const remapNoteIds = (
  snapshot: BoardSnapshot,
  idMap: ReadonlyMap<string, string>,
): BoardSnapshot => {
  const store: Record<string, BoardRecord> = {};
  for (const [id, rec] of Object.entries(snapshot.document.store)) {
    const next = typeof rec.noteId === 'string'
      ? idMap.get(rec.noteId)
      : undefined;
    store[id] = next && next !== rec.noteId ? { ...rec, noteId: next } : rec;
  }
  return { document: { store } };
};

/** Troca os `macroId` das formas conforme o mapa (id antigo → id novo). */
export const remapMacroIds = (
  snapshot: BoardSnapshot,
  idMap: ReadonlyMap<string, string>,
): BoardSnapshot => {
  const store: Record<string, BoardRecord> = {};
  for (const [id, rec] of Object.entries(snapshot.document.store)) {
    const next = typeof rec.macroId === 'string'
      ? idMap.get(rec.macroId)
      : undefined;
    store[id] = next && next !== rec.macroId ? { ...rec, macroId: next } : rec;
  }
  return { document: { store } };
};

/** Nomes já usados que `uniqueName(base)` pode ter gerado (base primeiro). */
export const importedNames = (
  base: string,
  taken: ReadonlySet<string>,
): string[] => {
  const stem = `${base}-importada`;
  const variant = new RegExp(
    `^${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(-\\d+)?$`,
  );
  return [...taken]
    .filter((n) => n === base || variant.test(n))
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
};

/** Nome livre a partir de `base`: base, base-importada, base-importada-2… */
export const uniqueName = (
  base: string,
  taken: ReadonlySet<string>,
): string => {
  if (!taken.has(base)) return base;
  const stem = `${base}-importada`;
  if (!taken.has(stem)) return stem;
  let n = 2;
  while (taken.has(`${stem}-${n}`)) n++;
  return `${stem}-${n}`;
};

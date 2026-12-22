// Exportar/importar abas do canvas com as macros e notas vinculadas.
//   exportTab  → pacote v1 (uma aba, com `tab.title`)
//   exportAll  → pacote v2 (todas as abas)
//   importBundle mode=new     → uma aba NOVA por item do pacote (padrão)
//   importBundle mode=replace → substitui UMA aba existente para quem a vê

import { buildBundle, buildBundleV2 } from './bundle.ts';
import type { CanvasBundle, CanvasBundleV2, ImportBundle } from './bundle.ts';
import { createTab, getIndex, hubOf } from './tab-registry.ts';
import { MAX_TABS, freeTitle } from './tabs-index.ts';
import { collectRefs, remapRefs, resolveBundleRefs } from './transfer-refs.ts';
import type { RefsResult } from './transfer-refs.ts';
import type { BoardHub } from './hub.ts';

export type ImportMode = 'new' | 'replace';

export interface ImportedTab {
  readonly id: string;
  readonly title: string;
  readonly shapes: number;
}

export type CanvasImportResult = Omit<RefsResult, 'macroIds' | 'noteIds'> & {
  readonly mode: ImportMode;
  readonly shapes: number;
  readonly tabs: readonly ImportedTab[];
};

export interface ImportFailure {
  readonly status: number;
  readonly error: string;
  readonly message: string;
}

export const exportTab = async (kv: Deno.Kv, hub: BoardHub, title: string): Promise<CanvasBundle> => {
  const snapshot = hub.getSnapshot();
  const { macros, notes } = await collectRefs(kv, [snapshot]);
  return buildBundle(snapshot, macros, new Date().toISOString(), notes, title);
};

export const exportAll = async (kv: Deno.Kv): Promise<CanvasBundleV2> => {
  const tabs = getIndex().tabs.flatMap((t) => {
    const hub = hubOf(t.id);
    return hub ? [{ title: t.title, snapshot: hub.getSnapshot() }] : [];
  });
  const { macros, notes } = await collectRefs(kv, tabs.map((t) => t.snapshot));
  return buildBundleV2(tabs, macros, new Date().toISOString(), notes);
};

const counts = (refs: RefsResult) => ({
  macrosCreated: refs.macrosCreated,
  macrosReused: refs.macrosReused,
  notesCreated: refs.notesCreated,
  notesReused: refs.notesReused,
});

const importAsNew = async (kv: Deno.Kv, bundle: ImportBundle) => {
  const free = MAX_TABS - getIndex().tabs.length;
  if (bundle.tabs.length > free) {
    return { status: 409, error: 'tab_limit', message: `O pacote tem ${bundle.tabs.length} abas e só cabem mais ${free} (limite ${MAX_TABS}).` };
  }
  const refs = await resolveBundleRefs(kv, bundle);
  const fallback = `Importada ${new Date().toISOString().slice(0, 10)}`;
  const tabs: ImportedTab[] = [];
  for (const item of bundle.tabs) {
    const created = await createTab(freeTitle(item.title ?? fallback, getIndex()));
    if ('error' in created) return { status: 409, ...created };
    const snapshot = remapRefs(item.snapshot, refs);
    const hub = hubOf(created.tab.id)!;
    const replaced = hub.replaceBoard(snapshot);
    if ('error' in replaced) return { status: 413, error: replaced.error, message: `a aba "${created.tab.title}" passaria de 20MB` };
    tabs.push({ ...created.tab, shapes: hub.shapeCount() });
  }
  return { ...counts(refs), mode: 'new' as const, shapes: tabs.reduce((n, t) => n + t.shapes, 0), tabs };
};

const importReplace = async (kv: Deno.Kv, bundle: ImportBundle, hub: BoardHub) => {
  if (bundle.tabs.length !== 1) {
    return { status: 400, error: 'replace_needs_one_tab', message: 'replace só aceita pacote de uma aba; use mode=new para v2.' };
  }
  if (hub.broken) return { status: 409, error: 'tab_broken', message: `aba somente leitura: ${hub.broken}` };
  const refs = await resolveBundleRefs(kv, bundle);
  const replaced = hub.replaceBoard(remapRefs(bundle.tabs[0].snapshot, refs));
  if ('error' in replaced) return { status: 413, error: replaced.error, message: 'a aba passaria de 20MB' };
  const title = getIndex().tabs.find((t) => t.id === hub.tabId)?.title ?? hub.tabId;
  const tabs = [{ id: hub.tabId, title, shapes: hub.shapeCount() }];
  return { ...counts(refs), mode: 'replace' as const, shapes: hub.shapeCount(), tabs };
};

export const importBundle = (
  kv: Deno.Kv,
  bundle: ImportBundle,
  target: { readonly mode: 'new' } | { readonly mode: 'replace'; readonly hub: BoardHub },
): Promise<CanvasImportResult | ImportFailure> =>
  target.mode === 'new' ? importAsNew(kv, bundle) : importReplace(kv, bundle, target.hub);

export const isImportFailure = (v: CanvasImportResult | ImportFailure): v is ImportFailure =>
  'status' in v;

// Leitura do tabs.json e recuperação de abas órfãs (funções puras).

import { isTabId, MAIN_TAB } from './tab-path.ts';
import {
  DEFAULT_TAB_TITLE,
  findTab,
  freeTitle,
  MAX_TITLE,
} from './tabs-index.ts';
import type { TabMeta, TabsIndex } from './tabs-index.ts';

const isMeta = (v: unknown): v is TabMeta => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const t = v as Record<string, unknown>;
  return isTabId(t.id) && typeof t.title === 'string' &&
    t.title.trim().length > 0 && t.title.length <= MAX_TITLE &&
    typeof t.createdAt === 'string';
};

/** Valida o tabs.json lido do disco. */
export const parseIndex = (
  v: unknown,
): { readonly index: TabsIndex } | { readonly error: string } => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) {
    return { error: 'tabs.json deve ser um objeto' };
  }
  const o = v as Record<string, unknown>;
  if (o.version !== 1) return { error: 'tabs.json: versão não suportada' };
  if (!Array.isArray(o.tabs) || o.tabs.length === 0) {
    return { error: 'tabs.json: tabs deve ser um array não-vazio' };
  }
  if (!o.tabs.every(isMeta)) return { error: 'tabs.json: aba inválida' };
  const tabs = o.tabs as TabMeta[];
  if (new Set(tabs.map((t) => t.id)).size !== tabs.length) {
    return { error: 'tabs.json: id de aba repetido' };
  }
  const last = typeof o.lastFocusedTabId === 'string' &&
      tabs.some((t) => t.id === o.lastFocusedTabId)
    ? o.lastFocusedTabId
    : tabs[0].id;
  return { index: { version: 1, tabs, lastFocusedTabId: last } };
};

/**
 * Acrescenta abas cujo arquivo existe mas não está no índice (órfãs de uma
 * criação interrompida ou de um índice corrompido). Nunca respeita o limite:
 * dado no disco não some por causa dele.
 */
export const withOrphans = (
  index: TabsIndex,
  ids: readonly string[],
  nowIso: string,
): TabsIndex => {
  let next = index;
  for (const id of ids) {
    if (findTab(next, id)) continue;
    const base = id === MAIN_TAB ? DEFAULT_TAB_TITLE : `Recuperada ${id}`;
    const meta = { id, title: freeTitle(base, next), createdAt: nowIso };
    next = { ...next, tabs: [...next.tabs, meta] };
  }
  return next;
};

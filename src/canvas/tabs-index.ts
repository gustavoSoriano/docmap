// Índice das abas (funções puras): ordem, títulos e último foco. A ordem do
// array é a ordem da faixa de abas. Toda operação devolve um índice novo ou
// um erro com código acionável; nada é mutado.

import { MAIN_TAB } from './tab-path.ts';

export const MAX_TABS = 30;
export const MAX_TITLE = 60;
export const DEFAULT_TAB_TITLE = 'Principal';

export interface TabMeta {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
}

export interface TabsIndex {
  readonly version: 1;
  readonly tabs: readonly TabMeta[];
  readonly lastFocusedTabId: string;
}

export type IndexError = {
  readonly error: 'invalid_title' | 'title_taken' | 'tab_limit' | 'last_tab';
  readonly message: string;
};

export type IndexResult = { readonly index: TabsIndex } | IndexError;

export const defaultIndex = (nowIso: string): TabsIndex => ({
  version: 1,
  tabs: [{ id: MAIN_TAB, title: DEFAULT_TAB_TITLE, createdAt: nowIso }],
  lastFocusedTabId: MAIN_TAB,
});

export const findTab = (index: TabsIndex, id: string): TabMeta | undefined =>
  index.tabs.find((t) => t.id === id);

const sameTitle = (a: string, b: string): boolean =>
  a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');

/** 1–60 caracteres, único sem diferenciar maiúsculas. */
export const validateTitle = (
  raw: unknown,
  index: TabsIndex,
  exceptId?: string,
): { readonly title: string } | IndexError => {
  const title = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (!title || title.length > MAX_TITLE) {
    return {
      error: 'invalid_title',
      message: `title deve ter de 1 a ${MAX_TITLE} caracteres`,
    };
  }
  const clash = index.tabs.find((t) =>
    t.id !== exceptId && sameTitle(t.title, title)
  );
  if (clash) {
    return {
      error: 'title_taken',
      message: `Já existe a aba "${clash.title}" (${clash.id}).`,
    };
  }
  return { title };
};

/** Título livre a partir de `base`: base, base 2, base 3… (cabe em 60). */
export const freeTitle = (base: string, index: TabsIndex): string => {
  const clean = base.trim().replace(/\s+/g, ' ').slice(0, MAX_TITLE - 4) ||
    'Aba';
  const taken = (t: string) => index.tabs.some((x) => sameTitle(x.title, t));
  if (!taken(clean)) return clean;
  let n = 2;
  while (taken(`${clean} ${n}`)) n++;
  return `${clean} ${n}`;
};

export const addTab = (index: TabsIndex, meta: TabMeta): IndexResult => {
  if (index.tabs.length >= MAX_TABS) {
    return {
      error: 'tab_limit',
      message:
        `Limite de ${MAX_TABS} abas atingido; exclua uma aba antes de criar outra.`,
    };
  }
  const ok = validateTitle(meta.title, index);
  if ('error' in ok) return ok;
  return { index: { ...index, tabs: [...index.tabs, { ...meta, ...ok }] } };
};

export const renameTab = (
  index: TabsIndex,
  id: string,
  title: unknown,
): IndexResult => {
  const ok = validateTitle(title, index, id);
  if ('error' in ok) return ok;
  return {
    index: {
      ...index,
      tabs: index.tabs.map((t) => t.id === id ? { ...t, title: ok.title } : t),
    },
  };
};

/** Recusa a última aba. Se a removida era o último foco, cai na vizinha. */
export const removeTab = (index: TabsIndex, id: string): IndexResult => {
  if (index.tabs.length <= 1) {
    return {
      error: 'last_tab',
      message: 'Não dá para excluir a única aba; crie outra antes.',
    };
  }
  const pos = index.tabs.findIndex((t) => t.id === id);
  const tabs = index.tabs.filter((t) => t.id !== id);
  const fallback = tabs[Math.max(0, pos - 1)] ?? tabs[0];
  return {
    index: {
      ...index,
      tabs,
      lastFocusedTabId: index.lastFocusedTabId === id
        ? fallback.id
        : index.lastFocusedTabId,
    },
  };
};

export const setLastFocused = (index: TabsIndex, id: string): TabsIndex =>
  findTab(index, id) ? { ...index, lastFocusedTabId: id } : index;

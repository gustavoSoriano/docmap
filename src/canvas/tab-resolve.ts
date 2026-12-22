// Qual aba uma chamada usa (função pura). `tab` explícito vence; sem ele,
// vale a aba em foco NAQUELE instante. Toda resposta ecoa a escolha, e o
// erro lista as abas válidas para a IA se corrigir sozinha.

import type { TabMeta, TabsIndex } from './tabs-index.ts';
import type { TabEcho } from './types.ts';

export interface TabChoice {
  readonly tab: TabMeta;
  readonly resolvedBy: 'param' | 'focus';
}

export interface TabError {
  readonly status: number;
  readonly body: {
    readonly error: string;
    readonly message: string;
    readonly tabs?: readonly { readonly id: string; readonly title: string }[];
  };
}

const brief = (index: TabsIndex) =>
  index.tabs.map((t) => ({ id: t.id, title: t.title }));

const listText = (index: TabsIndex): string =>
  index.tabs.map((t) => `${t.id} (${t.title})`).join(', ');

export const tabNotFound = (id: string, index: TabsIndex): TabError => ({
  status: 404,
  body: {
    error: 'tab_not_found',
    message: `A aba '${id}' não existe. Abas: ${
      listText(index)
    }. Use GET /canvas/tabs.`,
    tabs: brief(index),
  },
});

export const tabRequired = (what: string, index: TabsIndex): TabError => ({
  status: 400,
  body: {
    error: 'tab_required',
    message: `${what}; informe ?tab=<id> (veja GET /canvas/tabs).`,
    tabs: brief(index),
  },
});

export const resolveTab = (
  param: string | null | undefined,
  index: TabsIndex,
  focusTabId: string,
): TabChoice | TabError => {
  const wanted = param?.trim();
  if (wanted) {
    const tab = index.tabs.find((t) => t.id === wanted);
    return tab ? { tab, resolvedBy: 'param' } : tabNotFound(wanted, index);
  }
  const tab = index.tabs.find((t) => t.id === focusTabId) ?? index.tabs[0];
  return { tab, resolvedBy: 'focus' };
};

export const tabEcho = (choice: TabChoice, focusTabId: string): TabEcho => ({
  tab: { id: choice.tab.id, title: choice.tab.title },
  resolvedBy: choice.resolvedBy,
  focusTabId,
});

export const isTabError = (v: TabChoice | TabError): v is TabError =>
  'status' in v;

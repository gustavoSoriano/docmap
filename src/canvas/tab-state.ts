// Visão atual das abas para HTTP e WS: foco derivado da presença + resumo de
// cada aba. Também difunde a faixa de abas (`tabs`) a todas as telas, com
// throttle — é o que acende o selo de atividade numa aba que não está aberta.

import { deriveFocus, type Focus } from './focus.ts';
import { broadcastAll, presenceList, viewersOf } from './presence.ts';
import { getIndex, hubOf, rememberFocus } from './tab-registry.ts';
import { findTab } from './tabs-index.ts';
import type { TabSummary } from './types.ts';

const NOTIFY_MS = 400;

export type FocusView = Focus & { readonly title: string };

export const currentFocus = (now = Date.now()): FocusView => {
  const index = getIndex();
  const focus = deriveFocus(presenceList(), index.lastFocusedTabId, now);
  const tab = findTab(index, focus.tabId) ?? index.tabs[0];
  return { ...focus, tabId: tab.id, title: tab.title };
};

export const tabSummaries = (): TabSummary[] =>
  getIndex().tabs.map((t) => {
    const hub = hubOf(t.id);
    return {
      id: t.id,
      title: t.title,
      shapes: hub?.shapeCount() ?? 0,
      updatedAt: hub?.updatedAt() ?? null,
      viewers: viewersOf(t.id),
      broken: hub?.broken != null,
    };
  });

let timer: ReturnType<typeof setTimeout> | 0 = 0;

const sendTabs = (): void => {
  timer = 0;
  const focus = currentFocus();
  if (focus.source === 'screen') {
    rememberFocus(focus.tabId).catch((err) =>
      console.error('canvas: falha ao guardar o último foco', err)
    );
  }
  broadcastAll({ type: 'tabs', tabs: tabSummaries(), focusTabId: focus.tabId });
};

/** Agenda o envio da faixa de abas (coalesce rajadas de mudanças). */
export const notifyTabs = (): void => {
  if (timer) return;
  timer = setTimeout(sendTabs, NOTIFY_MS);
};

/** Uso em testes — cancela o envio agendado. */
export const resetTabStateForTests = (): void => {
  if (timer) clearTimeout(timer);
  timer = 0;
};

// Cola HTTP das rotas por aba: resolve `?tab=` (ou foco), acha o hub e
// monta as respostas de erro acionáveis com o eco da aba.

import { json } from '../server/response.ts';
import type { BoardHub, HubRefusal } from './hub.ts';
import { getIndex, hubOf } from './tab-registry.ts';
import {
  isTabError,
  resolveTab,
  tabEcho,
  type TabError,
} from './tab-resolve.ts';
import { currentFocus } from './tab-state.ts';
import type { TabEcho } from './types.ts';

export interface Target {
  readonly hub: BoardHub;
  readonly echo: TabEcho;
}

export const tabErrorResponse = (e: TabError): Response =>
  json({ ...e.body, focusTabId: currentFocus().tabId }, e.status);

/** Resolve a aba da chamada; Response pronta quando não dá. */
export const targetOf = (param: string | null | undefined): Target | Response => {
  const focus = currentFocus();
  const choice = resolveTab(param, getIndex(), focus.tabId);
  if (isTabError(choice)) return tabErrorResponse(choice);
  const hub = hubOf(choice.tab.id);
  if (!hub) {
    console.error(`canvas: aba ${choice.tab.id} no índice sem hub carregado`);
    return json({ error: 'tab_unavailable', message: 'Aba sem estado carregado; reinicie o app.' }, 500);
  }
  return { hub, echo: tabEcho(choice, focus.tabId) };
};

export const refusal = (code: HubRefusal, t: Target): Response =>
  code === 'tab_broken'
    ? json({
      error: 'tab_broken',
      message:
        `O arquivo da aba não pôde ser lido; ela está somente leitura. ${t.hub.broken}`,
      ...t.echo,
    }, 409)
    : json({
      error: 'tab_too_large',
      message: 'A aba passaria de 20MB; crie outra aba (POST /canvas/tabs).',
      ...t.echo,
    }, 413);

/** Lê o JSON do body; objeto vazio quando não há body. */
export const readBody = async (
  req: Request,
): Promise<Record<string, unknown> | Response> => {
  const text = await req.text();
  if (!text.trim()) return {};
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (err) {
    return json({ error: 'invalid_json', message: String(err) }, 400);
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'invalid_json', message: 'body deve ser um objeto' }, 400);
  }
  return body as Record<string, unknown>;
};

/** `tab` do body (string) ou da query; conflito entre os dois é erro. */
export const tabParam = (
  url: URL,
  body: Record<string, unknown> = {},
): string | null | Response => {
  const q = url.searchParams.get('tab');
  const b = typeof body.tab === 'string' ? body.tab : null;
  if (body.tab !== undefined && b === null) {
    return json({ error: 'invalid_tab', message: 'tab deve ser o id (string) de uma aba' }, 400);
  }
  if (q && b && q !== b) {
    return json({ error: 'tab_conflict', message: `?tab=${q} e "tab":"${b}" divergem; mande um só.` }, 400);
  }
  return b ?? q;
};

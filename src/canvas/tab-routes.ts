// CRUD das abas. A IA pode listar, criar, renomear e pedir para a tela
// abrir uma aba (a tela mostra um aviso com "Abrir"; nunca troca sozinha).
// Excluir é só do humano (403 na AI API).
//
//   GET    /canvas/tabs            → { focus, tabs }
//   POST   /canvas/tabs {title}    → 201 { tab }
//   PUT    /canvas/tabs/:id {title}→ { tab }
//   DELETE /canvas/tabs/:id        → { ok, fallbackTabId, trash }
//   POST   /canvas/tabs/:id/show   → { ok, viewers }

import { json } from '../server/response.ts';
import { broadcastAll, presenceList } from './presence.ts';
import { type CanvasSide, uiOnly } from './side.ts';
import {
  createTab,
  deleteTab,
  getIndex,
  renameTab,
} from './tab-registry.ts';
import { tabNotFound } from './tab-resolve.ts';
import { currentFocus, notifyTabs, tabSummaries } from './tab-state.ts';
import { readBody, tabErrorResponse } from './tab-target.ts';
import { findTab, type IndexError } from './tabs-index.ts';
import { evictTab } from './ws.ts';

const STATUS: Record<IndexError['error'], number> = {
  invalid_title: 422,
  title_taken: 409,
  tab_limit: 409,
  last_tab: 409,
};

const indexError = (e: IndexError): Response =>
  json({ ...e, focusTabId: currentFocus().tabId }, STATUS[e.error]);

const list = (): Response => {
  const focus = currentFocus();
  const tabs = tabSummaries().map((t) => ({ ...t, focused: t.id === focus.tabId }));
  return json({ focus, tabs });
};

const create = async (req: Request): Promise<Response> => {
  const body = await readBody(req);
  if (body instanceof Response) return body;
  const result = await createTab(body.title);
  if ('error' in result) return indexError(result);
  notifyTabs();
  return json({ tab: result.tab, focusTabId: currentFocus().tabId }, 201);
};

const rename = async (req: Request, id: string): Promise<Response> => {
  const body = await readBody(req);
  if (body instanceof Response) return body;
  const result = await renameTab(id, body.title);
  if ('error' in result) return indexError(result);
  notifyTabs();
  return json({ tab: result.tab, focusTabId: currentFocus().tabId });
};

const remove = async (id: string): Promise<Response> => {
  const result = await deleteTab(id);
  if ('error' in result) return indexError(result);
  evictTab(id, result.fallbackTabId);
  return json({ ok: true, ...result, focusTabId: currentFocus().tabId });
};

const show = (id: string, title: string): Response => {
  broadcastAll({ type: 'show', tabId: id, title });
  const viewers = presenceList().length;
  return json({ ok: true, viewers, focusTabId: currentFocus().tabId });
};

const routeOne = (
  req: Request,
  id: string,
  action: string | undefined,
  side: CanvasSide,
): Promise<Response> | Response | null => {
  const tab = findTab(getIndex(), id);
  if (!tab) return tabErrorResponse(tabNotFound(id, getIndex()));
  if (action === 'show' && req.method === 'POST') return show(id, tab.title);
  if (action !== undefined) return null;
  if (req.method === 'PUT') return rename(req, id);
  if (req.method === 'DELETE') {
    return side === 'ui' ? remove(id) : uiOnly('excluir aba é decisão do humano');
  }
  return null;
};

/** Responde /canvas/tabs*; null se a rota não é daqui. */
export const routeCanvasTabs = (
  req: Request,
  url: URL,
  side: CanvasSide,
): Promise<Response> | Response | null => {
  const seg = url.pathname.split('/').filter(Boolean); // canvas, tabs, id?, action?
  if (seg[1] !== 'tabs' || seg.length > 4) return null;
  if (seg.length === 2) {
    if (req.method === 'GET') return list();
    if (req.method === 'POST') return create(req);
    return null;
  }
  return routeOne(req, seg[2], seg[3], side);
};

// WebSocket do canvas: uma conexão por tela, que assina UMA aba por vez.
//   cliente → servidor: subscribe{tabId} · diff{tabId,diff} · presence{shown,input?}
//   servidor → cliente: snapshot/diff/peers da aba assinada, tabs (todas as
//   telas), tab-removed, show, error{code,message}
// Mensagem recusada nunca some calada: console.warn com o motivo e
// `error` para o cliente (com snapshot novo quando o estado dele divergiu).

import { validateDiff } from './board-validate.ts';
import {
  addConn,
  broadcastTab,
  presenceOf,
  removeConn,
  sendTo,
  subscribersOf,
  updatePresence,
  viewersOf,
} from './presence.ts';
import { getIndex, hubOf } from './tab-registry.ts';
import { currentFocus, notifyTabs, tabSummaries } from './tab-state.ts';
import type { BoardDiff, CanvasErrorCode } from './types.ts';

const MAX_MSG_BYTES = 6 * 1024 * 1024;

const fail = (ws: WebSocket, code: CanvasErrorCode, message: string, tabId?: string) => {
  console.warn(`canvas ws: ${code}: ${message}`);
  sendTo(ws, { type: 'error', code, message, ...(tabId ? { tabId } : {}) });
};

const sendPeers = (tabId: string): void =>
  broadcastTab(tabId, { type: 'peers', tabId, count: viewersOf(tabId) });

const resync = (ws: WebSocket, tabId: string): void => {
  const hub = hubOf(tabId);
  if (hub) sendTo(ws, { type: 'snapshot', tabId, snapshot: hub.getSnapshot(), reason: 'sync' });
};

/** Assina a aba: snapshot completo + peers; avisa a aba antiga e a nova. */
export const subscribe = (ws: WebSocket, tabId: string): void => {
  const hub = hubOf(tabId);
  if (!hub) {
    fail(ws, 'tab_not_found', `a aba ${tabId} não existe`, tabId);
    return;
  }
  const before = presenceOf(ws)?.tabId ?? null;
  updatePresence(ws, { tabId, lastInputAt: Date.now() });
  resync(ws, tabId);
  if (hub.broken) fail(ws, 'tab_broken', `aba somente leitura: ${hub.broken}`, tabId);
  if (before && before !== tabId) sendPeers(before);
  sendPeers(tabId);
  // Tela nova já recebe a faixa de abas (sem esperar o throttle).
  if (!before) {
    const focusTabId = currentFocus().tabId;
    sendTo(ws, { type: 'tabs', tabs: tabSummaries(), focusTabId });
  }
  notifyTabs();
};

/** Aba excluída: quem a via vai para a aba de fallback. */
export const evictTab = (tabId: string, fallbackTabId: string): void => {
  for (const ws of subscribersOf(tabId)) {
    sendTo(ws, { type: 'tab-removed', tabId, fallbackTabId });
    subscribe(ws, fallbackTabId);
  }
  notifyTabs();
};

const onDiff = (ws: WebSocket, tabId: unknown, diff: unknown): void => {
  const mine = presenceOf(ws)?.tabId;
  if (!mine) return fail(ws, 'tab_mismatch', 'diff antes de assinar uma aba');
  if (tabId !== mine) {
    fail(ws, 'tab_mismatch', `diff para ${String(tabId)}, mas a tela assina ${mine}`, mine);
    return resync(ws, mine);
  }
  const err = validateDiff(diff);
  if (err) return fail(ws, 'invalid_diff', err, mine);
  const hub = hubOf(mine);
  if (!hub) return fail(ws, 'tab_not_found', `a aba ${mine} não existe`, mine);
  const result = hub.applyUserDiff(diff as BoardDiff, ws);
  if ('error' in result) {
    fail(ws, result.error, result.error === 'tab_broken'
      ? `aba somente leitura: ${hub.broken}`
      : 'a aba passaria de 20MB; crie outra aba', mine);
    return resync(ws, mine);
  }
  notifyTabs();
};

const onPresence = (ws: WebSocket, shown: unknown, input: unknown): void => {
  const patch = input === true ? { lastInputAt: Date.now() } : {};
  updatePresence(ws, { shown: shown === true, ...patch });
  notifyTabs();
};

const parse = (data: unknown): Record<string, unknown> | string => {
  if (typeof data !== 'string') return 'mensagem binária não suportada';
  if (data.length > MAX_MSG_BYTES) return 'mensagem excede 6MB';
  let msg: unknown;
  try {
    msg = JSON.parse(data);
  } catch (err) {
    return `JSON inválido: ${String(err)}`;
  }
  if (msg === null || typeof msg !== 'object' || Array.isArray(msg)) {
    return 'mensagem deve ser um objeto';
  }
  return msg as Record<string, unknown>;
};

export const handleClientMessage = (ws: WebSocket, data: unknown): void => {
  const msg = parse(data);
  if (typeof msg === 'string') return fail(ws, 'invalid_message', msg);
  if (msg.type === 'subscribe') {
    if (typeof msg.tabId !== 'string') return fail(ws, 'invalid_message', 'subscribe sem tabId');
    return subscribe(ws, msg.tabId);
  }
  if (msg.type === 'diff') return onDiff(ws, msg.tabId, msg.diff);
  if (msg.type === 'presence') return onPresence(ws, msg.shown, msg.input);
  fail(ws, 'invalid_message', `tipo desconhecido: ${String(msg.type)}`);
};

/** Upgrade. `?tab=` assina já no open; sem ele, vale o último foco. */
export const handleWebSocket = (req: Request, url: URL): Response => {
  let upgraded: { socket: WebSocket; response: Response };
  try {
    upgraded = Deno.upgradeWebSocket(req);
  } catch (err) {
    console.warn('canvas ws: upgrade falhou', err);
    return new Response('WebSocket upgrade failed', { status: 400 });
  }
  const { socket, response } = upgraded;
  const wanted = url.searchParams.get('tab');
  addConn(socket, Date.now());
  socket.addEventListener('open', () => {
    const index = getIndex();
    const known = index.tabs.some((t) => t.id === wanted);
    if (wanted && !known) {
      fail(socket, 'tab_not_found', `a aba ${wanted} não existe; abrindo a última em foco`);
    }
    subscribe(socket, wanted && known ? wanted : index.lastFocusedTabId);
  }, { once: true });
  socket.addEventListener('message', (ev) => handleClientMessage(socket, ev.data));
  const close = () => {
    const tabId = removeConn(socket);
    if (tabId) sendPeers(tabId);
    notifyTabs();
  };
  socket.addEventListener('close', close);
  socket.addEventListener('error', (ev) => {
    console.warn('canvas ws: erro na conexão', ev);
    close();
  });
  return response;
};

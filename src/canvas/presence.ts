// Presença das telas do canvas: qual aba cada conexão WS assina, se a lousa
// está visível nela e quando houve o último input. Estado de runtime
// declarado (como a sessão de voz): Map socket → presença. O foco do usuário
// é DERIVADO daqui por focus.ts, nunca gravado como verdade.

import type { ServerMessage } from './types.ts';

export interface Presence {
  readonly tabId: string | null;
  readonly shown: boolean;
  readonly lastInputAt: number;
  readonly connectedAt: number;
}

const conns = new Map<WebSocket, Presence>();

export const addConn = (ws: WebSocket, now: number): void => {
  conns.set(ws, { tabId: null, shown: false, lastInputAt: 0, connectedAt: now });
};

/** Remove a conexão; devolve a aba que ela assinava (para avisar os peers). */
export const removeConn = (ws: WebSocket): string | null => {
  const p = conns.get(ws);
  conns.delete(ws);
  return p?.tabId ?? null;
};

export const presenceOf = (ws: WebSocket): Presence | undefined =>
  conns.get(ws);

export const updatePresence = (
  ws: WebSocket,
  patch: Partial<Omit<Presence, 'connectedAt'>>,
): void => {
  const p = conns.get(ws);
  if (p) conns.set(ws, { ...p, ...patch });
};

export const presenceList = (): Presence[] => [...conns.values()];

export const subscribersOf = (tabId: string): WebSocket[] =>
  [...conns].filter(([, p]) => p.tabId === tabId).map(([ws]) => ws);

export const viewersOf = (tabId: string): number =>
  subscribersOf(tabId).length;

/** Envia se aberto; socket fechado sai do mapa (o 'close' também remove). */
export const sendTo = (ws: WebSocket, msg: ServerMessage | string): void => {
  const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(data);
    } catch (err) {
      console.error('canvas ws: falha ao enviar; conexão removida', err);
      conns.delete(ws);
    }
    return;
  }
  // CONNECTING: o estado inicial vai no 'open'; broadcast nesse intervalo é
  // descartado de propósito (o recém-chegado recebe o snapshot completo).
  if (ws.readyState !== WebSocket.CONNECTING) conns.delete(ws);
};

export const broadcastTab = (
  tabId: string,
  msg: ServerMessage,
  except?: WebSocket,
): void => {
  const data = JSON.stringify(msg);
  for (const ws of subscribersOf(tabId)) if (ws !== except) sendTo(ws, data);
};

export const broadcastAll = (msg: ServerMessage): void => {
  const data = JSON.stringify(msg);
  for (const ws of [...conns.keys()]) sendTo(ws, data);
};

/** Uso em testes — esquece todas as conexões. */
export const resetPresenceForTests = (): void => conns.clear();

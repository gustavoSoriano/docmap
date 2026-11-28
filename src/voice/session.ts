// Estado de runtime da ligação (uma por vez), como as sessões do Estudo:
// memória do processo, sem KV. Toda mudança passa por `commit`, que avisa
// os assinantes (SSE da tela e long-polls da IA).

import { newVoiceSession } from './queue.ts';
import type { VoiceSession } from './types.ts';

let current: VoiceSession | null = null;
let listeners = 0;
const watchers = new Set<() => void>();

export const getVoice = (): VoiceSession | null => current;

export const notifyVoice = (): void => {
  for (const fn of [...watchers]) fn();
};

export const commitVoice = (s: VoiceSession): VoiceSession => {
  current = s;
  notifyVoice();
  return s;
};

/** Abre uma ligação nova, ou devolve a que já está ativa. */
export const startVoice = (now = Date.now()): VoiceSession =>
  current && !current.ended
    ? current
    : commitVoice(newVoiceSession(crypto.randomUUID(), now));

export const watchVoice = (fn: () => void): () => void => {
  watchers.add(fn);
  return () => watchers.delete(fn);
};

/** Resolve na próxima mudança, no timeout ou quando o cliente desconecta. */
export const waitForVoice = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      off();
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const off = watchVoice(done);
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done);
  });

/** Quantos long-polls da IA estão abertos agora (presença do agente). */
export const agentListening = (delta: number): number => {
  listeners = Math.max(0, listeners + delta);
  notifyVoice();
  return listeners;
};

export const agentOnline = (s: VoiceSession, now = Date.now()): boolean =>
  listeners > 0 || (s.agentSeenAt !== null && now - s.agentSeenAt < 15_000);

export const resetVoiceForTests = (): void => {
  current = null;
  listeners = 0;
  watchers.clear();
};

// Fila da ligação: funções puras. O `seq` é atribuído e gravado na mesma
// transformação, então não existe janela em que o cursor aponta para algo
// que ainda não foi escrito. Reenvio com o mesmo id devolve o mesmo seq.

import {
  EMPTY_REPORT,
  type PlaybackReport,
  summarizeAgentAudio,
} from './playback.ts';
import type { VoiceScreen } from './screen.ts';
import type {
  QueueError,
  QueueResult,
  TurnEnd,
  Utterance,
  VoiceSession,
} from './types.ts';

const MAX_TEXT = 2000;

export const newVoiceSession = (id: string, now: number): VoiceSession => ({
  id,
  startedAt: now,
  ended: false,
  nextSeq: 1,
  utterances: [],
  turnEnds: [],
  chunks: [],
  recording: null,
  replyBlocked: false,
  agentCursor: 0,
  deliveredSeq: 0,
  agentSeenAt: null,
  interruptPending: false,
  working: null,
});

export const addUtterance = (
  s: VoiceSession,
  input: {
    readonly clientId: string;
    readonly text: string;
    readonly interrupted?: boolean;
    readonly turnId?: string;
    /** Recibo da tela: o que tocou. Sem recibo, nada conta como ouvido. */
    readonly playback?: PlaybackReport;
    /** Carimbo da tela no momento da fala (X-Voice-Screen). */
    readonly screen?: VoiceScreen | null;
  },
  now: number,
): QueueResult => {
  if (s.ended) return { ok: false, code: 'ended' };
  const dup = s.utterances.find((u) => u.clientId === input.clientId);
  if (dup) return { ok: true, session: s, seq: dup.seq };
  const text = input.text.trim().slice(0, MAX_TEXT);
  if (!text) return { ok: false, code: 'empty_text' };
  const turnId = input.turnId ?? s.recording?.turnId ?? input.clientId;
  const u: Utterance = {
    seq: s.nextSeq,
    clientId: input.clientId,
    text,
    at: now,
    interrupted: input.interrupted === true || s.interruptPending,
    turnId,
    agentAudio: summarizeAgentAudio(
      s.chunks,
      lastUtteranceSeq(s),
      input.playback ?? EMPTY_REPORT,
    ),
    screen: input.screen ?? null,
  };
  return {
    ok: true,
    seq: u.seq,
    session: {
      ...s,
      nextSeq: s.nextSeq + 1,
      utterances: [...s.utterances, u],
      interruptPending: false,
      replyBlocked: false,
      working: null, // o usuário falou: o "trabalhando" anterior perdeu o sentido
    },
  };
};

export const lastUtteranceSeq = (s: VoiceSession): number =>
  s.utterances.at(-1)?.seq ?? 0;

/**
 * Resposta da IA. Fica `stale` quando o usuário já falou de novo depois da
 * fala respondida: a IA deve parar e voltar a ouvir.
 */
export const addChunk = (
  s: VoiceSession,
  input: {
    readonly id: string;
    readonly text: string;
    readonly replyTo?: number;
  },
  now: number,
): QueueResult => {
  if (s.ended) return { ok: false, code: 'ended' };
  const dup = s.chunks.find((c) => c.id === input.id);
  if (dup) return { ok: true, session: s, seq: dup.seq };
  if (s.recording !== null || s.replyBlocked) {
    return { ok: false, code: 'stale' };
  }
  const text = input.text.trim().slice(0, MAX_TEXT);
  if (!text) return { ok: false, code: 'empty_text' };
  const latest = lastUtteranceSeq(s);
  const replyTo = input.replyTo ?? latest;
  if (replyTo < latest) return { ok: false, code: 'stale' };
  const chunk = { seq: s.nextSeq, id: input.id, text, replyTo, at: now };
  return {
    ok: true,
    seq: chunk.seq,
    session: {
      ...s,
      nextSeq: s.nextSeq + 1,
      chunks: [...s.chunks, chunk],
      working: null, // a IA respondeu
    },
  };
};

/**
 * Ack implícito: `after` só avança o cursor, nunca volta, e nunca passa do
 * que já foi entregue. Um `after` grande demais (ex.: o seq de um `speak`)
 * não confirma falas que a IA ainda não recebeu.
 */
export const ackAgent = (
  s: VoiceSession,
  after: number | null,
  now: number,
): VoiceSession => ({
  ...s,
  agentCursor: Math.max(s.agentCursor, Math.min(after ?? 0, s.deliveredSeq)),
  agentSeenAt: now,
});

export const markDelivered = (s: VoiceSession, seq: number): VoiceSession => ({
  ...s,
  deliveredSeq: Math.max(s.deliveredSeq, seq),
});

/** Falas ainda não confirmadas pela IA (entrega pelo menos uma vez). */
export const pendingUtterances = (s: VoiceSession): readonly Utterance[] =>
  s.utterances.filter((u) => u.seq > s.agentCursor);

export const pendingTurnEnds = (s: VoiceSession): readonly TurnEnd[] =>
  s.turnEnds.filter((t) => t.seq > s.agentCursor);

export const chunksAfter = (s: VoiceSession, after: number) =>
  s.chunks.filter((c) => c.seq > after);

export const markInterrupt = (s: VoiceSession): VoiceSession =>
  s.ended ? s : { ...s, interruptPending: true, replyBlocked: true };

export const endSession = (s: VoiceSession): VoiceSession => ({
  ...s,
  ended: true,
});

/**
 * Começa uma gravação explícita (clique no FAB). Enquanto ela está aberta,
 * resposta antiga não pode entrar: o `replyBlocked` fecha a janela antes de a
 * primeira fala nova ser transcrita.
 */
export const startRecording = (
  s: VoiceSession,
  input: { readonly turnId: string; readonly interrupted?: boolean },
  now: number,
): QueueResult => {
  if (s.ended) return { ok: false, code: 'ended' };
  if (s.recording?.turnId === input.turnId) {
    return { ok: true, session: s, seq: s.nextSeq - 1 };
  }
  if (s.recording !== null) return { ok: false, code: 'stale' };
  return {
    ok: true,
    seq: s.nextSeq - 1,
    session: {
      ...s,
      recording: { turnId: input.turnId, startedAt: now },
      replyBlocked: true,
      interruptPending: s.interruptPending || input.interrupted === true,
      working: null,
    },
  };
};

export type StopRecordingResult =
  | {
    readonly ok: true;
    readonly session: VoiceSession;
    readonly turnEndSeq: number | null;
  }
  | { readonly ok: false; readonly code: QueueError };

/**
 * Fecha a gravação explícita. Se houve fala, emite o evento de fim de turno
 * (para a IA saber que pode responder); se foi só silêncio, só destrava o
 * próximo turno e mantém a resposta antiga bloqueada.
 */
export const stopRecording = (
  s: VoiceSession,
  turnId: string,
  now: number,
): StopRecordingResult => {
  if (s.ended) return { ok: false, code: 'ended' };
  if (s.recording === null) {
    const end = s.turnEnds.find((t) => t.turnId === turnId);
    return { ok: true, session: s, turnEndSeq: end?.seq ?? null };
  }
  if (s.recording.turnId !== turnId) return { ok: false, code: 'stale' };
  const mine = s.utterances.filter((u) => u.turnId === turnId);
  if (mine.length === 0) {
    return {
      ok: true,
      turnEndSeq: null,
      session: {
        ...s,
        recording: null,
        replyBlocked: true,
        interruptPending: false,
      },
    };
  }
  const replyTo = mine[mine.length - 1].seq;
  const end: TurnEnd = {
    seq: s.nextSeq,
    turnId,
    replyTo,
    at: now,
  };
  return {
    ok: true,
    turnEndSeq: end.seq,
    session: {
      ...s,
      nextSeq: s.nextSeq + 1,
      turnEnds: [...s.turnEnds, end],
      recording: null,
      replyBlocked: false,
      interruptPending: false,
    },
  };
};

/**
 * A IA avisa que a tarefa vai demorar. `stale` se o usuário já falou de novo
 * (mesma regra do speak). Repetir só atualiza o `since`.
 */
export const startWorking = (
  s: VoiceSession,
  replyTo: number | undefined,
  now: number,
): QueueResult => {
  if (s.ended) return { ok: false, code: 'ended' };
  if (s.recording !== null || s.replyBlocked) {
    return { ok: false, code: 'stale' };
  }
  const latest = lastUtteranceSeq(s);
  const target = replyTo ?? latest;
  if (target < latest) return { ok: false, code: 'stale' };
  return {
    ok: true,
    seq: target,
    session: { ...s, working: { replyTo: target, since: now } },
  };
};

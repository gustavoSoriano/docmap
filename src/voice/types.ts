// Tipos da ligação de voz. A sessão vive só na memória:
// uma ligação por vez, sem KV, sem backup.

import type { VoiceScreen } from './screen.ts';

/** Fala do usuário já transcrita. `seq` é a ordem global da ligação. */
export type Utterance = {
  readonly seq: number;
  readonly clientId: string;
  readonly text: string;
  readonly at: number;
  /** O usuário falou por cima da resposta anterior (barge-in). */
  readonly interrupted: boolean;
  /** Gravação (turno) a que o pedaço pertence. Vários pedaços = fala longa. */
  readonly turnId: string;
  /** O que a IA falou desde a fala anterior e o usuário NÃO ouviu inteiro. */
  readonly agentAudio: AgentAudio | null;
  /** O que estava na tela quando ele falou (modo e aba do blueprint). */
  readonly screen: VoiceScreen | null;
};

/**
 * Fim de uma gravação do usuário: o usuário clicou para parar. A IA só deve
 * responder depois deste evento (pode ir lendo/preparando com os pedaços antes).
 */
export type TurnEnd = {
  readonly seq: number;
  readonly turnId: string;
  /** Maior seq de fala do turno; é o `replyTo` a usar no speak/working. */
  readonly replyTo: number;
  readonly at: number;
};

export type Recording = {
  readonly turnId: string;
  readonly startedAt: number;
};

/**
 * Recibo do que foi ouvido. `heard`: trechos tocados inteiros ou o começo de
 * um trecho cortado (termina em "…"). `notHeard`: trechos que o usuário não
 * ouviu completos (cortados, descartados, com falha de TTS ou nunca tocados).
 */
export type AgentAudio = {
  readonly heard: readonly string[];
  readonly notHeard: readonly string[];
};

/** Trecho de resposta da IA. `replyTo` = seq da fala respondida. */
export type Chunk = {
  readonly seq: number;
  readonly id: string;
  readonly text: string;
  readonly replyTo: number;
  readonly at: number;
};

export type VoiceSession = {
  readonly id: string;
  readonly startedAt: number;
  readonly ended: boolean;
  readonly nextSeq: number;
  readonly utterances: readonly Utterance[];
  readonly turnEnds: readonly TurnEnd[];
  readonly chunks: readonly Chunk[];
  /** Gravação em andamento (começa no clique e termina no próximo clique). */
  readonly recording: Recording | null;
  /** Bloqueia respostas antigas enquanto o usuário grava ou interrompeu. */
  readonly replyBlocked: boolean;
  /** Última fala confirmada pela IA (ack implícito do `listen?after=`). */
  readonly agentCursor: number;
  /** Maior seq já entregue num `listen`; o ack nunca passa dele. */
  readonly deliveredSeq: number;
  readonly agentSeenAt: number | null;
  /** A próxima fala nasce marcada como interrupção. */
  readonly interruptPending: boolean;
  /**
   * A IA avisou que a tarefa vai demorar (POST /voice/working). Some quando
   * ela responde de fato (speak) ou quando o usuário fala de novo.
   */
  readonly working: { readonly replyTo: number; readonly since: number } | null;
};

export type QueueError = 'ended' | 'stale' | 'empty_text';

export type QueueResult =
  | { readonly ok: true; readonly session: VoiceSession; readonly seq: number }
  | { readonly ok: false; readonly code: QueueError };

// Recibo de reprodução: o que o usuário de fato OUVIU da IA. Funções puras.
// Regra conservadora: um trecho só conta como ouvido se a tela confirmou que
// tocou até o fim. Falhou no TTS, foi descartado, nunca chegou à tela ou foi
// cortado no meio → a IA fica sabendo, para não supor que o usuário ouviu.
//
// O recibo viaja junto com o áudio da fala (header X-Voice-Playback), então a
// IA nunca lê a fala nova antes do recibo dela.

import type { AgentAudio, Chunk } from './types.ts';

export type PlaybackReport = {
  readonly played: readonly string[];
  readonly cut: { readonly id: string; readonly ratio: number } | null;
};

const ID_RE = /^[\w-]{1,80}$/;
const MAX_IDS = 64;

export const EMPTY_REPORT: PlaybackReport = { played: [], cut: null };

const parseCut = (v: unknown): PlaybackReport['cut'] => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return null;
  const ratio = typeof o.ratio === 'number' && Number.isFinite(o.ratio)
    ? Math.min(1, Math.max(0, o.ratio))
    : 0;
  return { id: o.id, ratio };
};

/** Header ausente ou inválido = recibo vazio (nada confirmado como ouvido). */
export const parsePlaybackReport = (raw: string | null): PlaybackReport => {
  if (!raw) return EMPTY_REPORT;
  const v: unknown = JSON.parse(raw);
  if (!v || typeof v !== 'object') return EMPTY_REPORT;
  const o = v as Record<string, unknown>;
  const played = Array.isArray(o.played)
    ? o.played.filter((id): id is string =>
      typeof id === 'string' && ID_RE.test(id)
    ).slice(-MAX_IDS)
    : [];
  return { played, cut: parseCut(o.cut) };
};

/** Começo do texto proporcional ao tempo tocado, cortado em palavra inteira. */
export const heardPrefix = (text: string, ratio: number): string => {
  const words = text.split(/\s+/).filter(Boolean);
  const n = Math.floor(words.length * ratio);
  return words.slice(0, n).join(' ');
};

/**
 * O que a IA falou desde a fala anterior do usuário (`prevSeq`) e o que
 * dele foi ouvido. `null` quando tudo foi ouvido (ou a IA não falou nada).
 */
export const summarizeAgentAudio = (
  chunks: readonly Chunk[],
  prevSeq: number,
  report: PlaybackReport,
): AgentAudio | null => {
  const spoken = chunks.filter((c) => c.seq > prevSeq);
  const played = new Set(report.played);
  const heard: string[] = [];
  const notHeard: string[] = [];
  for (const c of spoken) {
    if (played.has(c.id)) {
      heard.push(c.text);
      continue;
    }
    const partial = report.cut?.id === c.id
      ? heardPrefix(c.text, report.cut.ratio)
      : '';
    if (partial) heard.push(`${partial}…`);
    notHeard.push(c.text);
  }
  return notHeard.length === 0 ? null : { heard, notHeard };
};

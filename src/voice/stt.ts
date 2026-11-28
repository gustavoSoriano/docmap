// Transcrição: whisper-server (whisper.cpp) residente em memória.
// Carregar o modelo custa ~3 s; com ele de pé, cada fala leva ~350 ms.
// Sobe ao abrir a ligação (aquece enquanto o usuário começa a falar) e
// desce ao encerrar, para devolver a memória (~600 MB).

import { WHISPER_SERVER_BIN } from '../config.ts';
import { resolveWhisperModel } from './model.ts';

type Whisper = {
  readonly proc: Deno.ChildProcess;
  readonly port: number;
  readonly ready: Promise<void>;
};

let whisper: Whisper | null = null;

/**
 * Idioma da fala (código do whisper: pt, en, es…, ou auto). Fixar é mais
 * rápido e erra menos em fala curta do que detectar sozinho.
 */
const LANG = Deno.env.get('DOCMAP_VOICE_LANG') ?? 'pt';

/** 512 ≈ 10 s de áudio (cada unidade = 20 ms; o padrão 1500 = 30 s). */
const AUDIO_CTX = Deno.env.get('DOCMAP_WHISPER_AUDIO_CTX') ?? '512';

const freePort = (): number => {
  const l = Deno.listen({ hostname: '127.0.0.1', port: 0 });
  const port = (l.addr as Deno.NetAddr).port;
  l.close();
  return port;
};

const waitUp = async (port: number, exited: () => boolean): Promise<void> => {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (exited()) throw new Error('whisper-server saiu antes de ficar pronto');
    try {
      (await Deno.connect({ hostname: '127.0.0.1', port })).close();
      return;
    } catch (err) {
      if (!(err instanceof Deno.errors.ConnectionRefused)) throw err;
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('whisper-server não respondeu em 60 s');
};

const spawn = (model: string): Whisper => {
  const port = freePort();
  const proc = new Deno.Command(WHISPER_SERVER_BIN, {
    args: [
      '-m',
      model,
      '-l',
      LANG,
      '-nt',
      // Flash attention + janela de áudio curta: ~1.000 → ~350 ms por fala.
      // A janela de 512 cobre ~10 s; a tela nunca manda pedaço maior que
      // 9,5 s (fab-capture.ts). Pedaço maior faz o whisper repetir frases.
      '-fa',
      '-ac',
      AUDIO_CTX,
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    stdout: 'null',
    stderr: 'null',
  }).spawn();
  let exited = false;
  proc.status.then((st) => {
    exited = true;
    if (whisper?.proc === proc) whisper = null;
    if (!st.success && st.signal !== 'SIGTERM') {
      console.error(`voice: whisper-server saiu com código ${st.code}`);
    }
  });
  return { proc, port, ready: waitUp(port, () => exited) };
};

/** Garante o whisper-server de pé e devolve a porta. */
export const ensureWhisper = async (): Promise<number> => {
  if (!whisper) whisper = spawn(await resolveWhisperModel());
  const w = whisper;
  try {
    await w.ready;
  } catch (err) {
    if (whisper === w) whisper = null;
    throw err;
  }
  return w.port;
};

export const stopWhisper = (): void => {
  const w = whisper;
  whisper = null;
  if (!w) return;
  try {
    w.proc.kill('SIGTERM');
  } catch (err) {
    console.error('voice: falha ao encerrar whisper-server', err);
  }
};

export type Transcript = {
  readonly text: string;
  /**
   * Média do avg_logprob dos segmentos, ponderada pelo tamanho do texto.
   * 0 (confiante) quando a fala é longa e a confiança não foi pedida.
   */
  readonly avgLogprob: number;
};

const segmentsOf = (parsed: unknown): readonly Record<string, unknown>[] => {
  const segs = (parsed as { segments?: unknown }).segments;
  return Array.isArray(segs)
    ? segs.filter((s): s is Record<string, unknown> =>
      !!s && typeof s === 'object'
    )
    : [];
};

const weightedLogprob = (segs: readonly Record<string, unknown>[]): number => {
  let sum = 0;
  let weight = 0;
  for (const s of segs) {
    const lp = s.avg_logprob;
    const w = typeof s.text === 'string' ? Math.max(1, s.text.length) : 1;
    if (typeof lp !== 'number') continue;
    sum += lp * w;
    weight += w;
  }
  return weight === 0 ? 0 : sum / weight;
};

// verbose_json traz a confiança, mas custa ~600 ms contra ~330 ms do json.
// Só fala curta precisa dela: é ali que ruído/eco vira palavra inventada.
const CONFIDENCE_MAX_S = 2.5;

/** Duração de WAV 16 kHz mono 16 bits (o que a tela manda). */
const wavSeconds = (wav: Uint8Array): number =>
  Math.max(0, wav.length - 44) / 32000;

export const transcribe = async (
  wav: Uint8Array<ArrayBuffer>,
): Promise<Transcript> => {
  const port = await ensureWhisper();
  const withConfidence = wavSeconds(wav) <= CONFIDENCE_MAX_S;
  const fd = new FormData();
  fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'fala.wav');
  fd.append('response_format', withConfidence ? 'verbose_json' : 'json');
  const res = await fetch(`http://127.0.0.1:${port}/inference`, {
    method: 'POST',
    body: fd,
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`whisper-server ${res.status}: ${body}`);
  const parsed: unknown = JSON.parse(body);
  const text = (parsed as { text?: unknown }).text;
  if (typeof text !== 'string') throw new Error(`whisper sem texto: ${body}`);
  return { text, avgLogprob: weightedLogprob(segmentsOf(parsed)) };
};

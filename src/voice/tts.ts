// Voz da IA. Caminho rápido: edge-tts residente (tts-worker.ts). Sem ele
// (Python do edge-tts não encontrado), cai para a CLI com MP3 no stdout.
// A síntese começa no instante do `speak`; quando a tela pede
// `GET /voice/tts/:id`, o áudio já está pronto ou quase.
// Medido: a maior parte do tempo é a rede até o serviço da Microsoft
// (0,8–1,6 s até o 1º byte), então falha de rede ganha uma nova tentativa.

import { EDGE_TTS_BIN } from '../config.ts';
import { speakable } from './speech-text.ts';
import { ensureTtsWorker, synthViaWorker } from './tts-worker.ts';

const VOICE = Deno.env.get('DOCMAP_VOICE_TTS') ?? 'pt-BR-AntonioNeural';
const RATE = Deno.env.get('DOCMAP_VOICE_RATE') ?? '+10%';
const MAX_CACHED = 64;
const RETRY_DELAYS_MS = [100, 400];

const cache = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

const synthViaCli = async (text: string): Promise<Uint8Array<ArrayBuffer>> => {
  const out = await new Deno.Command(EDGE_TTS_BIN, {
    args: ['--voice', VOICE, '--rate', RATE, '--text', text],
    stdout: 'piped',
    stderr: 'piped',
  }).output();
  if (out.code !== 0 || out.stdout.length === 0) {
    const err = new TextDecoder().decode(out.stderr).trim();
    throw new Error(`edge-tts falhou (código ${out.code}): ${err}`);
  }
  return out.stdout;
};

const synthOnce = async (text: string): Promise<Uint8Array<ArrayBuffer>> =>
  (await ensureTtsWorker())
    ? await synthViaWorker(text, VOICE, RATE)
    : await synthViaCli(text);

const errorLine = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).split('\n')[0];

// Medido na rede do usuário: ~1 em 4 conexões ao serviço de voz cai com
// ConnectionReset e a nova tentativa recupera. Três tentativas, espera curta.
const synth = async (
  id: string,
  raw: string,
): Promise<Uint8Array<ArrayBuffer>> => {
  const text = speakable(raw);
  for (let attempt = 1;; attempt++) {
    try {
      return await synthOnce(text);
    } catch (err) {
      if (attempt >= RETRY_DELAYS_MS.length + 1) throw err;
      console.warn(
        `voice: síntese do trecho ${id} falhou (tentativa ${attempt}); ` +
          `tentando de novo: ${errorLine(err)}`,
      );
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
    }
  }
};

/** Dispara a síntese já; o GET do áudio só espera a promessa. */
export const prepareSpeech = (id: string, text: string): void => {
  if (cache.has(id)) return;
  const job = synth(id, text);
  job.catch((err) => console.error(`voice: síntese do trecho ${id}`, err));
  cache.set(id, job);
  while (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
};

export const speechAudio = (
  id: string,
): Promise<Uint8Array<ArrayBuffer>> | null => cache.get(id) ?? null;

export const clearSpeech = (): void => cache.clear();

/**
 * Aquece DNS/TLS até o serviço de voz ao abrir a ligação: medido, a 1ª
 * síntese fria leva ~2 s e as seguintes ~1,1 s. O áudio é descartado.
 */
export const warmSpeech = async (): Promise<void> => {
  await synth('aquecimento', 'Oi.');
};

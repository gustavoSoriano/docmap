// Leitura (os dois lados): estado da ligação, prompt e saúde das dependências.

import { EDGE_TTS_BIN, WHISPER_SERVER_BIN } from '../config.ts';
import { json } from '../server/response.ts';
import { API_BASE, intParam } from './http.ts';
import { resolveWhisperModel, WHISPER_INSTALL } from './model.ts';
import { buildVoicePrompt } from './prompt.ts';
import { chunksAfter, lastUtteranceSeq } from './queue.ts';
import { agentOnline, getVoice } from './session.ts';

const snapshot = (url: URL): Response => {
  const s = getVoice();
  if (!s) return json({ active: false });
  const after = intParam(url, 'afterChunk') ?? 0;
  return json({
    active: !s.ended,
    id: s.id,
    ended: s.ended,
    agentOnline: agentOnline(s),
    lastUtteranceSeq: lastUtteranceSeq(s),
    agentCursor: s.agentCursor,
    // Até onde a IA já recebeu (a tela só toca o som de espera se ela recebeu).
    deliveredSeq: s.deliveredSeq,
    recording: s.recording !== null,
    working: s.working !== null,
    chunks: chunksAfter(s, after).map((c) => ({
      seq: c.seq,
      id: c.id,
      replyTo: c.replyTo,
      at: c.at,
    })),
  });
};

const binOk = async (bin: string): Promise<boolean> => {
  if (!bin.includes('/')) return false;
  try {
    return (await Deno.stat(bin)).isFile;
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return false;
    throw err;
  }
};

const health = async (): Promise<Response> => {
  let model: string | null = null;
  let modelError: string | null = null;
  try {
    model = await resolveWhisperModel();
  } catch (err) {
    modelError = String(err);
  }
  const whisper = await binOk(WHISPER_SERVER_BIN);
  const edgeTts = await binOk(EDGE_TTS_BIN);
  // O que falta, com o comando de instalação (a tela mostra ao clicar no FAB).
  const missing = [
    !whisper && { dep: 'whisper.cpp', cmd: 'brew install whisper-cpp' },
    !model && {
      dep: 'modelo do whisper',
      cmd: 'mkdir -p ~/whisper-models && curl -L -o ' +
        '~/whisper-models/ggml-large-v3-turbo-q5_0.bin ' +
        'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin',
    },
    !edgeTts && { dep: 'edge-tts', cmd: 'pipx install edge-tts' },
  ].filter(Boolean);
  return json({
    ready: missing.length === 0,
    whisperServer: whisper ? WHISPER_SERVER_BIN : null,
    edgeTts: edgeTts ? EDGE_TTS_BIN : null,
    model,
    modelError,
    missing,
    note: WHISPER_INSTALL,
  });
};

export const readRoutes = async (
  req: Request,
  url: URL,
  seg: readonly string[],
): Promise<Response | null> => {
  if (req.method !== 'GET') return null;
  if (seg.length === 0) return snapshot(url);
  if (seg.length !== 1) return null;
  if (seg[0] === 'prompt') {
    return new Response(buildVoicePrompt(API_BASE), {
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
  }
  return seg[0] === 'health' ? await health() : null;
};

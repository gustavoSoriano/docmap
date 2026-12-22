// Rotas da tela (só na UI :3333): abrir/encerrar a ligação, mandar a fala,
// avisar interrupção e buscar o áudio da resposta. A IA recebe 403.

import { json, notFound } from '../server/response.ts';
import {
  forbidden,
  noCall,
  queueFailure,
  upstreamFailure,
  type VoiceSide,
} from './http.ts';
import { cleanTranscript } from './model.ts';
import { parsePlaybackReport, type PlaybackReport } from './playback.ts';
import { parseVoiceScreen, type VoiceScreen } from './screen.ts';
import {
  addUtterance,
  endSession,
  markInterrupt,
  startRecording,
  stopRecording,
} from './queue.ts';
import { commitVoice, getVoice, startVoice } from './session.ts';
import { voiceStream } from './stream.ts';
import {
  ensureWhisper,
  stopWhisper,
  transcribe,
  type Transcript,
} from './stt.ts';
import { clearSpeech, speechAudio, warmSpeech } from './tts.ts';
import { stopTtsWorker } from './tts-worker.ts';

const MAX_WAV = 4 * 1024 * 1024; // ~2 min de fala em 16 kHz mono
const ID_RE = /^[\w-]{1,80}$/;
const only = 'só a tela do DocMap fala e encerra a ligação (porta 3333)';

const start = (): Response => {
  const s = startVoice();
  ensureWhisper().catch((err) => console.error('voice: aquecer whisper', err));
  warmSpeech().catch((err) => console.error('voice: aquecer TTS', err));
  return json({ id: s.id, promptUrl: '/voice/prompt' });
};

const end = (): Response => {
  const s = getVoice();
  if (s && !s.ended) commitVoice(endSession(s));
  stopWhisper();
  stopTtsWorker();
  clearSpeech();
  return json({ ok: true });
};

const audio = async (req: Request, url: URL): Promise<Response> => {
  const s = getVoice();
  if (!s || s.ended) return noCall();
  const clientId = url.searchParams.get('clientId') ?? '';
  if (!ID_RE.test(clientId)) return json({ error: 'clientId inválido' }, 400);
  const dup = s.utterances.find((u) => u.clientId === clientId);
  if (dup) return json({ seq: dup.seq, duplicate: true });
  let playback: PlaybackReport;
  try {
    playback = parsePlaybackReport(req.headers.get('x-voice-playback'));
  } catch (err) {
    return json(
      { error: 'X-Voice-Playback inválido', detail: String(err) },
      400,
    );
  }
  let screen: VoiceScreen | null;
  try {
    screen = parseVoiceScreen(req.headers.get('x-voice-screen'));
  } catch (err) {
    return json({ error: 'X-Voice-Screen inválido', detail: String(err) }, 400);
  }
  const wav = new Uint8Array(await req.arrayBuffer());
  if (wav.length === 0 || wav.length > MAX_WAV) {
    return json({ error: `áudio deve ter entre 1 e ${MAX_WAV} bytes` }, 413);
  }
  const t0 = performance.now();
  let heard: Transcript;
  try {
    heard = await transcribe(wav);
  } catch (err) {
    return upstreamFailure('transcrição (whisper)', err);
  }
  const sttMs = Math.round(performance.now() - t0);
  const logprob = Math.round(heard.avgLogprob * 100) / 100;
  const text = cleanTranscript(heard.text, heard.avgLogprob);
  if (!text) {
    console.info(
      `voice: fala descartada "${heard.text.trim()}" (logprob ${logprob})`,
    );
    return json({ skipped: true, sttMs, logprob, heard: heard.text.trim() });
  }
  const turn = url.searchParams.get('turnId');
  if (turn !== null && !ID_RE.test(turn)) {
    return json({ error: 'turnId inválido' }, 400);
  }
  const now = getVoice();
  if (!now) return noCall();
  // A tela só marca interrupção depois que a fala foi confirmada aqui:
  // ruído descartado nunca interrompe a IA.
  const interrupted = url.searchParams.get('interrupted') === '1';
  const result = addUtterance(
    now,
    {
      clientId,
      text,
      interrupted,
      ...(turn ? { turnId: turn } : {}),
      playback,
      screen,
    },
    Date.now(),
  );
  if (!result.ok) return queueFailure(result.code);
  commitVoice(result.session);
  return json({ seq: result.seq, sttMs });
};

const interrupt = (): Response => {
  const s = getVoice();
  if (!s) return noCall();
  commitVoice(markInterrupt(s));
  return json({ ok: true });
};

const recordStart = (url: URL): Response => {
  const s = getVoice();
  if (!s) return noCall();
  const turnId = url.searchParams.get('turnId') ?? '';
  if (!ID_RE.test(turnId)) return json({ error: 'turnId inválido' }, 400);
  const interrupted = url.searchParams.get('interrupted') === '1';
  const r = startRecording(s, { turnId, interrupted }, Date.now());
  if (!r.ok) return queueFailure(r.code);
  commitVoice(r.session);
  return json({ ok: true, turnId });
};

const recordStop = (url: URL): Response => {
  const s = getVoice();
  if (!s) return noCall();
  const turnId = url.searchParams.get('turnId') ?? '';
  if (!ID_RE.test(turnId)) return json({ error: 'turnId inválido' }, 400);
  const r = stopRecording(s, turnId, Date.now());
  if (!r.ok) return queueFailure(r.code);
  commitVoice(r.session);
  return json({ ok: true, turnEndSeq: r.turnEndSeq });
};

const ttsAudio = async (id: string): Promise<Response> => {
  const job = ID_RE.test(id) ? speechAudio(id) : null;
  if (!job) return notFound();
  try {
    const mp3 = await job;
    return new Response(mp3, {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return upstreamFailure('síntese de voz (edge-tts)', err);
  }
};

export const uiRoutes = async (
  req: Request,
  url: URL,
  seg: readonly string[],
  side: VoiceSide,
): Promise<Response | null> => {
  const [name, id] = seg;
  const post = req.method === 'POST' && seg.length === 1;
  const record = req.method === 'POST' && seg.length === 2 &&
    seg[0] === 'record';
  const get = req.method === 'GET';
  const route = post && name === 'start'
    ? start
    : post && name === 'end'
    ? end
    : post && name === 'audio'
    ? () => audio(req, url)
    : post && name === 'interrupt'
    ? interrupt
    : record && id === 'start'
    ? () => recordStart(url)
    : record && id === 'stop'
    ? () => recordStop(url)
    : get && name === 'stream' && seg.length === 1
    ? voiceStream
    : get && name === 'tts' && seg.length === 2
    ? () => ttsAudio(id)
    : null;
  if (!route) return null;
  if (side !== 'ui') return forbidden(only);
  return await route();
};

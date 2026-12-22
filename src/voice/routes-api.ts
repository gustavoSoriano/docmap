// Rotas da IA (só na AI API :3334): ouvir o usuário, responder (speak) e
// avisar que vai demorar (working).
// A tela recebe 403: quem responde é sempre a IA.

import { json } from '../server/response.ts';
import { forbidden, intParam, noCall, type VoiceSide } from './http.ts';
import {
  ackAgent,
  markDelivered,
  pendingTurnEnds,
  pendingUtterances,
} from './queue.ts';
import {
  agentListening,
  commitVoice,
  getVoice,
  waitForVoice,
} from './session.ts';
import { speak, working } from './routes-speak.ts';

const MAX_WAIT_S = 600;
const only = 'só a IA ouve e responde (use a AI API, porta 3334)';

// Ligação encerrada ainda entrega o que a IA não leu: as últimas falas
// (ex.: ditas depois que a IA saiu da linha) nunca somem em silêncio.
const listenBody = () => {
  const s = getVoice();
  if (!s) return { ended: true, utterances: [], turnEnds: [] };
  const utterances = pendingUtterances(s).map((u) => ({
    seq: u.seq,
    text: u.text,
    interrupted: u.interrupted,
    turnId: u.turnId,
    // Só aparece quando algo que a IA falou não foi ouvido inteiro.
    ...(u.agentAudio ? { agentAudio: u.agentAudio } : {}),
    // Tela no momento da fala: aba do blueprint para `?tab=`.
    ...(u.screen ? { screen: u.screen } : {}),
  }));
  const turnEnds = pendingTurnEnds(s).map((t) => ({
    seq: t.seq,
    turnId: t.turnId,
    replyTo: t.replyTo,
    at: t.at,
  }));
  return { ended: s.ended, utterances, turnEnds };
};

const listen = async (req: Request, url: URL): Promise<Response> => {
  const s = getVoice();
  if (!s) return noCall();
  commitVoice(ackAgent(s, intParam(url, 'after'), Date.now()));
  const waitS = Math.min(intParam(url, 'wait') ?? 0, MAX_WAIT_S);
  const deadline = Date.now() + waitS * 1000;
  agentListening(1);
  try {
    let body = listenBody();
    while (
      !body.ended && body.utterances.length === 0 &&
      body.turnEnds.length === 0
    ) {
      const left = deadline - Date.now();
      if (left <= 0 || req.signal.aborted) break;
      await waitForVoice(left, req.signal);
      body = listenBody();
    }
    const seqs = [
      ...body.utterances.map((u) => u.seq),
      ...body.turnEnds.map((t) => t.seq),
    ];
    const last = seqs.length === 0 ? undefined : Math.max(...seqs);
    const now = getVoice();
    if (last !== undefined && now) commitVoice(markDelivered(now, last));
    return json(body);
  } finally {
    agentListening(-1);
  }
};

export const apiRoutes = async (
  req: Request,
  url: URL,
  seg: readonly string[],
  side: VoiceSide,
): Promise<Response | null> => {
  const [name] = seg;
  const one = seg.length === 1;
  const route = req.method === 'GET' && one && name === 'listen'
    ? () => listen(req, url)
    : req.method === 'POST' && one && name === 'speak'
    ? () => speak(req)
    : req.method === 'POST' && one && name === 'working'
    ? () => working(req)
    : null;
  if (!route) return null;
  if (side !== 'api') return forbidden(only);
  return await route();
};

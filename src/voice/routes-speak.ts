// O que a IA fala. `speak` = resposta; `working` = "vai demorar": marca a
// ligação como trabalhando (a tela toca um som neutro de espera, sem idioma)
// e, se vier `text`, fala esse aviso — escrito pela IA, no idioma da conversa.
// O DocMap nunca inventa frase: não sabe o idioma de ninguém.

import { json } from '../server/response.ts';
import { noCall, queueFailure, readJson } from './http.ts';
import { ackAgent, addChunk, startWorking } from './queue.ts';
import { commitVoice, getVoice } from './session.ts';
import { splitSentences } from './speech-text.ts';
import { prepareSpeech } from './tts.ts';
import type { VoiceSession } from './types.ts';

type SpeechInput = {
  readonly text: string | null;
  readonly replyTo: number | undefined;
  readonly id: string;
};

const parse = (v: unknown, needText: boolean): SpeechInput | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const text = typeof o.text === 'string' ? o.text : null;
  if (needText && text === null) return null;
  const replyTo = Number.isInteger(o.replyTo)
    ? (o.replyTo as number)
    : undefined;
  const id = typeof o.id === 'string' && /^[\w-]{1,80}$/.test(o.id)
    ? o.id
    : crypto.randomUUID();
  return { text, replyTo, id };
};

/**
 * Uma frase por trecho: todas sintetizam em paralelo e a primeira toca sem
 * esperar as outras. Ids derivados mantêm o reenvio idempotente.
 */
const addSpeech = (
  s: VoiceSession,
  input: SpeechInput & { readonly text: string },
): { session: VoiceSession; parts: number } | Response => {
  const sentences = splitSentences(input.text);
  if (sentences.length === 0) return queueFailure('empty_text');
  let session = s;
  const ids: string[] = [];
  for (const [i, text] of sentences.entries()) {
    const id = sentences.length === 1 ? input.id : `${input.id}-${i}`;
    const r = addChunk(
      session,
      { id, text, replyTo: input.replyTo },
      Date.now(),
    );
    if (!r.ok) return queueFailure(r.code);
    session = r.session;
    ids.push(id);
  }
  for (const [i, id] of ids.entries()) prepareSpeech(id, sentences[i]);
  return { session, parts: ids.length };
};

const readInput = async (req: Request, needText: boolean) => {
  const body = await readJson(req);
  if (!body.ok) return body.res;
  return parse(body.value, needText) ??
    json({ error: 'esperado {"text": string, "replyTo"?: number}' }, 422);
};

export const speak = async (req: Request): Promise<Response> => {
  const s = getVoice();
  if (!s) return noCall();
  const input = await readInput(req, true);
  if (input instanceof Response) return input;
  const added = addSpeech(s, { ...input, text: input.text ?? '' });
  if (added instanceof Response) return added;
  commitVoice(ackAgent(added.session, null, Date.now()));
  return json({ ok: true, id: input.id, parts: added.parts });
};

export const working = async (req: Request): Promise<Response> => {
  const s = getVoice();
  if (!s) return noCall();
  const input = await readInput(req, false);
  if (input instanceof Response) return input;
  let session = s;
  if (input.text?.trim()) {
    const added = addSpeech(s, { ...input, text: input.text });
    if (added instanceof Response) return added;
    session = added.session;
  }
  const r = startWorking(session, input.replyTo, Date.now());
  if (!r.ok) return queueFailure(r.code);
  commitVoice(ackAgent(r.session, null, Date.now()));
  return json({ ok: true, working: true, replyTo: r.seq });
};

// Respostas compartilhadas pelas rotas da ligação.

import { json } from '../server/response.ts';
import type { QueueError } from './types.ts';

export type VoiceSide = 'ui' | 'api';

export const API_BASE = `http://127.0.0.1:${
  Number(Deno.env.get('DOCMAP_API_PORT') ?? 3334)
}`;

export const forbidden = (error: string): Response => json({ error }, 403);

export const noCall = (): Response =>
  json({ error: 'nenhuma ligação ativa' }, 404);

const QUEUE_FAILURE: Readonly<Record<QueueError, readonly [number, string]>> = {
  ended: [410, 'a ligação já terminou'],
  stale: [409, 'o usuário falou por cima; volte a ouvir (listen)'],
  empty_text: [422, 'text vazio'],
};

export const queueFailure = (code: QueueError): Response => {
  const [status, error] = QUEUE_FAILURE[code];
  return json({ error, code }, status);
};

/** Falha de dependência externa (whisper, edge-tts): registra e propaga. */
export const upstreamFailure = (what: string, err: unknown): Response => {
  console.error(`voice: ${what}`, err);
  return json({ error: `${what} falhou`, detail: String(err) }, 502);
};

export const readJson = async (
  req: Request,
  maxBytes = 16_384,
): Promise<{ ok: true; value: unknown } | { ok: false; res: Response }> => {
  const raw = await req.text();
  if (raw.length > maxBytes) {
    return { ok: false, res: json({ error: 'corpo grande demais' }, 413) };
  }
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (err) {
    return {
      ok: false,
      res: json({ error: 'JSON inválido', detail: String(err) }, 400),
    };
  }
};

export const intParam = (url: URL, name: string): number | null => {
  const raw = url.searchParams.get(name);
  if (raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

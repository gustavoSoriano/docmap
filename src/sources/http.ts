// Respostas e leitura de corpo compartilhadas pelas rotas de Fontes.

import { json } from '../server/response.ts';
import { LIMITS } from './limits.ts';
import type { StoreError } from './store-sources.ts';

const FAILURE: Readonly<Record<StoreError, readonly [number, string]>> = {
  not_found: [404, 'tema não encontrado'],
  source_not_found: [404, 'fonte não encontrada neste tema'],
  too_many_sources: [
    422,
    `o tema passaria de ${LIMITS.sourcesPerTopic} fontes`,
  ],
  has_entries: [409, 'fonte com histórico não pode ser apagada'],
  write_conflict: [409, 'conflito de escrita concorrente; tente de novo'],
};

export const storeFailure = (code: StoreError, detail?: string): Response => {
  const [status, error] = FAILURE[code];
  return json({ error, ...(detail ? { detail } : {}) }, status);
};

export const unprocessable = (problems: readonly string[]): Response =>
  json({ error: 'payload inválido', problems }, 422);

export const notFoundJson = (error: string): Response => json({ error }, 404);

export const methodNotAllowed = (): Response =>
  json({ error: 'method_not_allowed' }, 405);

export const markdown = (body: string): Response =>
  new Response(body, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });

export const plainText = (body: string): Response =>
  new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });

export type Body =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly res: Response };

const tooLarge = (): Response =>
  json({ error: `corpo passa de ${LIMITS.payloadBytes} bytes` }, 413);

export const readBody = async (req: Request): Promise<Body> => {
  if (Number(req.headers.get('content-length') ?? 0) > LIMITS.payloadBytes) {
    return { ok: false, res: tooLarge() };
  }
  const raw = await req.text();
  if (raw.length > LIMITS.payloadBytes) return { ok: false, res: tooLarge() };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (err) {
    return {
      ok: false,
      res: json({ error: 'JSON inválido', detail: String(err) }, 400),
    };
  }
};

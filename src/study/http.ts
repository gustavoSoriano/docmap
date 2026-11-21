// Respostas e leitura de corpo compartilhadas pelas rotas do Estudo.

import { json } from '../server/response.ts';
import { LIMITS } from './limits.ts';
import type { StoreError } from './sessions.ts';

const FAILURE: Readonly<Record<StoreError, readonly [number, string]>> = {
  not_found: [404, 'sessão não encontrada'],
  section_not_found: [404, 'seção não encontrada'],
  duplicate_id: [409, 'id de seção repetido'],
  bad_after: [422, 'afterId não existe nesta sessão'],
  too_many_sections: [422, 'a sessão passaria do teto de seções'],
};

export const storeFailure = (code: StoreError, detail?: string): Response => {
  const [status, error] = FAILURE[code];
  return json({ error, ...(detail ? { detail } : {}) }, status);
};

export const forbidden = (error: string): Response => json({ error }, 403);

export const unprocessable = (problems: readonly string[]): Response =>
  json({ error: 'payload inválido', problems }, 422);

export const text = (body: string): Response =>
  new Response(body, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });

const tooLarge = (): Response =>
  json({ error: `corpo passa de ${LIMITS.payloadBytes} bytes` }, 413);

export type Body =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly res: Response };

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

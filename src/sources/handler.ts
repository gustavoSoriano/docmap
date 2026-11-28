// Rotas de Fontes — compartilhadas pela UI (:3333) e pela AI API (:3334),
// como os monitores. Só orquestra; regras em módulos puros, efeitos nos stores.
// Erro inesperado: registra (console.error, como os demais módulos) e
// devolve 500 com a mensagem — nunca engole.

import { json } from '../server/response.ts';
import { notFoundJson } from './http.ts';
import { defaultsView } from './view.ts';
import { entriesRoute } from './routes-entries.ts';
import { readRoute } from './routes-read.ts';
import { seenRoute, sourcesRoute } from './routes-sources.ts';
import { listRoute, topicRoute } from './routes-topics.ts';
import type { Ctx, SourcesSide } from './routes-topics.ts';
import { reviewsRoute } from './routes-reviews.ts';
import { getTopic } from './store-topics.ts';
import { sourcesStream } from './stream.ts';
import { SOURCES_GLOBAL } from './watch.ts';

const route = async (
  ctx: Ctx,
  req: Request,
  url: URL,
): Promise<Response> => {
  const seg = url.pathname.replace(/^\/sources\/?/, '').split('/')
    .filter(Boolean);
  if (seg[0] === 'stream' && seg.length === 1 && req.method === 'GET') {
    return sourcesStream(SOURCES_GLOBAL);
  }
  if (seg[0] === 'defaults' && seg.length === 1 && req.method === 'GET') {
    return json(defaultsView());
  }
  if (seg[0] !== 'topics') return notFoundJson('rota de fontes desconhecida');
  const [, id, sub, subId, action] = seg;
  if (!id) return await listRoute(ctx, req);
  const topic = await getTopic(ctx.kv, id);
  if (!topic) return notFoundJson('tema não encontrado');
  if (!sub) return await topicRoute(ctx, req, topic);
  if (sub === 'sources' && !action) {
    return await sourcesRoute(ctx, req, topic, subId);
  }
  if (sub === 'seen' && !subId) return await seenRoute(ctx, req, topic);
  if (sub === 'entries') {
    return await entriesRoute(ctx, req, url, topic, subId, action);
  }
  if (sub === 'reviews' && !action) {
    return await reviewsRoute(ctx, req, url, topic, subId);
  }
  const read = subId ? null : readRoute(ctx, req, url, topic, sub);
  return read ? await read : notFoundJson('rota de fontes desconhecida');
};

export const sourcesHandler =
  (kv: Deno.Kv, side: SourcesSide, now: () => number = Date.now) =>
  async (req: Request, url: URL): Promise<Response> => {
    try {
      return await route({ kv, now, side }, req, url);
    } catch (err) {
      console.error(`sources: erro em ${req.method} ${url.pathname}`, err);
      return json(
        { error: 'erro interno em fontes', detail: String(err) },
        500,
      );
    }
  };

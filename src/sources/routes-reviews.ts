// /sources/topics/:id/reviews[/:reviewId] — pareceres (review humana).
// Escrita SÓ pelo lado humano (UI :3333): a AI API (:3334) recebe 403,
// como no studyHandler(side). Leitura liberada nos dois lados.

import { json } from '../server/response.ts';
import {
  methodNotAllowed,
  notFoundJson,
  readBody,
  storeFailure,
  unprocessable,
} from './http.ts';
import { filterReviews } from './reviews.ts';
import type { Ctx } from './routes-topics.ts';
import { appendReview, getReview, listReviews } from './store-reviews.ts';
import type { SourceTopic } from './types.ts';
import { parseEntryQuery } from './validate-entry.ts';
import { parseReviewInput } from './validate-review.ts';
import { notifySources } from './watch.ts';

const forbidden = (): Response =>
  json({
    error:
      'parecer é só do humano: grave pela UI do docmap (:3333); nenhuma IA grava parecer',
  }, 403);

const appendRoute = async (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
): Promise<Response> => {
  if (ctx.side !== 'ui') return forbidden();
  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseReviewInput(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const result = await appendReview(ctx.kv, topic.id, parsed.value, ctx.now());
  if (!result.ok) {
    return result.code === 'invalid'
      ? unprocessable(result.problems)
      : storeFailure(result.code);
  }
  notifySources(topic.id);
  return json({
    review: result.review,
    ...(result.superseded ? { superseded: result.superseded } : {}),
  }, 201);
};

const listRoute = async (
  ctx: Ctx,
  url: URL,
  topic: SourceTopic,
): Promise<Response> => {
  const query = parseEntryQuery(url.searchParams);
  if (!query.ok) return unprocessable(query.problems);
  const { status, since } = query.value;
  const reviews = filterReviews(
    await listReviews(ctx.kv, topic.id),
    status,
    since,
  );
  return json({ reviews, total: reviews.length });
};

export const reviewsRoute = async (
  ctx: Ctx,
  req: Request,
  url: URL,
  topic: SourceTopic,
  reviewId?: string,
): Promise<Response> => {
  if (reviewId) {
    if (req.method !== 'GET') {
      return ctx.side !== 'ui' ? forbidden() : json({
        error:
          'parecer é só-acrescentar: para mudar de ideia, grave outro com supersedes',
      }, 405);
    }
    const review = await getReview(ctx.kv, reviewId);
    if (!review || review.topicId !== topic.id) {
      return notFoundJson('parecer não encontrado neste tema');
    }
    return json(review);
  }
  if (req.method === 'POST') return await appendRoute(ctx, req, topic);
  if (req.method === 'GET') return await listRoute(ctx, url, topic);
  return methodNotAllowed();
};

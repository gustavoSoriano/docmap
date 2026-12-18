// /sources/topics e /sources/topics/:id — CRUD do tema. Só orquestra.

import { json } from '../server/response.ts';
import { checkRecordTags } from '../tags/handler.ts';
import { withDefaultGuardrails } from './defaults.ts';
import { methodNotAllowed, readBody, unprocessable } from './http.ts';
import { LIMITS } from './limits.ts';
import { deleteTopicRaw } from './raw.ts';
import {
  attentionByTopic,
  attentionOfTopic,
} from './store-attention-summary.ts';
import { listAllSources, listSources } from './store-sources.ts';
import {
  createTopic,
  deleteTopic,
  listTopics,
  updateTopic,
} from './store-topics.ts';
import type { SourceTopic } from './types.ts';
import { parseTopicInput, parseTopicPatch } from './validate-topic.ts';
import { topicsView, topicView } from './view.ts';
import { notifySources } from './watch.ts';

// side: 'ui' = :3333 (humano), 'api' = :3334 (IAs). Só muda a escrita de
// parecer (exclusiva do humano), como no studyHandler(side).
export type SourcesSide = 'ui' | 'api';

export type Ctx = {
  readonly kv: Deno.Kv;
  readonly now: () => number;
  readonly side: SourcesSide;
};

const wantsDefaults = (body: unknown): boolean =>
  !(typeof body === 'object' && body !== null &&
    (body as Record<string, unknown>).defaultGuardrails === false);

const createRoute = async (ctx: Ctx, req: Request): Promise<Response> => {
  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseTopicInput(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const tagCheck = await checkRecordTags(ctx.kv, parsed.value.tags);
  if (tagCheck) return tagCheck;
  const guardrails = wantsDefaults(body.value)
    ? withDefaultGuardrails(parsed.value.guardrails)
    : parsed.value.guardrails;
  if (guardrails.length > LIMITS.guardrails) {
    return unprocessable([
      `guardrails passaria de ${LIMITS.guardrails} itens somando os padrão`,
    ]);
  }
  const topic = await createTopic(
    ctx.kv,
    { ...parsed.value, guardrails },
    ctx.now(),
  );
  notifySources(topic.id);
  return json(topicView(topic, [], ctx.now()), 201);
};

export const listRoute = async (ctx: Ctx, req: Request): Promise<Response> => {
  if (req.method === 'GET') {
    const [topics, sources] = await Promise.all([
      listTopics(ctx.kv),
      listAllSources(ctx.kv),
    ]);
    const attention = await attentionByTopic(ctx.kv, topics);
    return json(topicsView(topics, sources, ctx.now(), attention));
  }
  if (req.method === 'POST') return await createRoute(ctx, req);
  return methodNotAllowed();
};

export const topicRoute = async (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
): Promise<Response> => {
  if (req.method === 'GET') {
    const sources = await listSources(ctx.kv, topic.id);
    const attention = await attentionOfTopic(ctx.kv, topic.id);
    return json(topicView(topic, sources, ctx.now(), attention));
  }
  if (req.method === 'PUT') {
    const body = await readBody(req);
    if (!body.ok) return body.res;
    const parsed = parseTopicPatch(body.value);
    if (!parsed.ok) return unprocessable(parsed.problems);
    const tagCheck = await checkRecordTags(ctx.kv, parsed.value.tags);
    if (tagCheck) return tagCheck;
    const updated = await updateTopic(ctx.kv, topic, parsed.value, ctx.now());
    notifySources(topic.id);
    const sources = await listSources(ctx.kv, topic.id);
    const attention = await attentionOfTopic(ctx.kv, topic.id);
    return json(topicView(updated, sources, ctx.now(), attention));
  }
  if (req.method === 'DELETE') {
    await deleteTopic(ctx.kv, topic.id);
    await deleteTopicRaw(topic.id);
    notifySources(topic.id);
    return json({ ok: true });
  }
  return methodNotAllowed();
};

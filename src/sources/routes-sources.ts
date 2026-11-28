// /sources/topics/:id/sources[/:sourceId] e /sources/topics/:id/seen.

import { json } from '../server/response.ts';
import {
  methodNotAllowed,
  readBody,
  storeFailure,
  unprocessable,
} from './http.ts';
import type { Ctx } from './routes-topics.ts';
import { viewSource } from './state.ts';
import {
  addSource,
  deleteSource,
  getSource,
  recordSeen,
  updateSource,
} from './store-sources.ts';
import type { SourceTopic } from './types.ts';
import {
  parseSeenInput,
  parseSourceInput,
  parseSourcePatch,
} from './validate-source.ts';
import { notifySources } from './watch.ts';

const createRoute = async (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
): Promise<Response> => {
  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseSourceInput(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const added = await addSource(ctx.kv, topic.id, parsed.value, ctx.now());
  if (!added.ok) return storeFailure(added.code, added.detail);
  notifySources(topic.id);
  return json(viewSource(added.value, ctx.now()), 201);
};

const itemRoute = async (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
  sourceId: string,
): Promise<Response> => {
  const source = await getSource(ctx.kv, topic.id, sourceId);
  if (!source) return storeFailure('source_not_found');
  if (req.method === 'GET') return json(viewSource(source, ctx.now()));
  if (req.method === 'PUT') {
    const body = await readBody(req);
    if (!body.ok) return body.res;
    const parsed = parseSourcePatch(body.value);
    if (!parsed.ok) return unprocessable(parsed.problems);
    const updated = await updateSource(ctx.kv, source, parsed.value, ctx.now());
    if (!updated.ok) return storeFailure(updated.code, updated.detail);
    notifySources(topic.id);
    return json(viewSource(updated.value, ctx.now()));
  }
  if (req.method === 'DELETE') {
    const deleted = await deleteSource(ctx.kv, source);
    if (!deleted.ok) return storeFailure(deleted.code, deleted.detail);
    notifySources(topic.id);
    return json({ ok: true });
  }
  return methodNotAllowed();
};

export const sourcesRoute = (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
  sourceId?: string,
): Promise<Response> => {
  if (sourceId) return itemRoute(ctx, req, topic, sourceId);
  if (req.method === 'POST') return createRoute(ctx, req, topic);
  return Promise.resolve(methodNotAllowed());
};

// A IA olhou a fonte: sem mudança ({sourceId}) ou com erro ({sourceId, error}).
export const seenRoute = async (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
): Promise<Response> => {
  if (req.method !== 'POST') return methodNotAllowed();
  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseSeenInput(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const seen = await recordSeen(ctx.kv, topic.id, parsed.value, ctx.now());
  if (!seen.ok) return storeFailure(seen.code, seen.detail);
  notifySources(topic.id);
  return json(viewSource(seen.value, ctx.now()));
};

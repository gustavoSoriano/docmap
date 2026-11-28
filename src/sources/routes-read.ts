// /sources/topics/:id/{context,prompt,stream} — leituras derivadas.

import { json } from '../server/response.ts';
import { buildContext } from './context.ts';
import { markdown, methodNotAllowed, unprocessable } from './http.ts';
import { buildSourcesPrompt, parsePromptRole } from './prompt.ts';
import type { Ctx } from './routes-topics.ts';
import { listSources } from './store-sources.ts';
import { loadEntries } from './store-read.ts';
import { listReviews } from './store-reviews.ts';
import { sourcesStream } from './stream.ts';
import type { SourceTopic } from './types.ts';
import { parseEntryQuery } from './validate-entry.ts';

const contextRoute = async (
  ctx: Ctx,
  url: URL,
  topic: SourceTopic,
): Promise<Response> => {
  const query = parseEntryQuery(url.searchParams);
  if (!query.ok) return unprocessable(query.problems);
  // Sem `role` = todos os guardrails como gravados (comportamento documentado).
  const roleRaw = url.searchParams.get('role');
  const role = roleRaw === null ? null : parsePromptRole(roleRaw);
  if (role && !role.ok) return unprocessable(role.problems);
  const { day, source, since } = query.value;
  // Vigentes valem por todo o histórico: carrega o recorte sem `since`.
  const [sources, entries, reviews] = await Promise.all([
    listSources(ctx.kv, topic.id),
    loadEntries(ctx.kv, topic.id, { day, source }),
    listReviews(ctx.kv, topic.id),
  ]);
  const scope = {
    day,
    source,
    since,
    ...(role?.ok ? { role: role.value } : {}),
  };
  return json(buildContext(topic, sources, entries, reviews, scope, ctx.now()));
};

const promptRoute = async (
  ctx: Ctx,
  url: URL,
  topic: SourceTopic,
): Promise<Response> => {
  const role = parsePromptRole(url.searchParams.get('role'));
  if (!role.ok) return unprocessable(role.problems);
  const sources = await listSources(ctx.kv, topic.id);
  return markdown(buildSourcesPrompt(role.value, topic, sources, ctx.now()));
};

export const readRoute = (
  ctx: Ctx,
  req: Request,
  url: URL,
  topic: SourceTopic,
  sub: string,
): Promise<Response> | null => {
  if (!['context', 'prompt', 'stream'].includes(sub)) return null;
  if (req.method !== 'GET') return Promise.resolve(methodNotAllowed());
  if (sub === 'context') return contextRoute(ctx, url, topic);
  if (sub === 'prompt') return promptRoute(ctx, url, topic);
  return Promise.resolve(sourcesStream(topic.id));
};

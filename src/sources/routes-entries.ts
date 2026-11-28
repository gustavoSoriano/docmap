// /sources/topics/:id/entries[/:entryId[/raw]] — histórico só-acrescentar.

import { json } from '../server/response.ts';
import { filterEntries } from './entries.ts';
import {
  methodNotAllowed,
  notFoundJson,
  plainText,
  readBody,
  storeFailure,
  unprocessable,
} from './http.ts';
import { readRaw } from './raw.ts';
import { attentionRoute } from './routes-attention.ts';
import type { Ctx } from './routes-topics.ts';
import { viewSource } from './state.ts';
import { appendEntry, getEntry } from './store-entries.ts';
import { loadEntries } from './store-read.ts';
import type { SourceTopic } from './types.ts';
import { parseEntryInput, parseEntryQuery } from './validate-entry.ts';
import { notifySources } from './watch.ts';

const appendRoute = async (
  ctx: Ctx,
  req: Request,
  topic: SourceTopic,
): Promise<Response> => {
  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseEntryInput(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const result = await appendEntry(ctx.kv, topic, parsed.value, ctx.now());
  if (!result.ok) {
    return result.code === 'invalid'
      ? unprocessable(result.problems)
      : storeFailure(result.code);
  }
  notifySources(topic.id);
  return json({
    entry: result.entry,
    ...(result.superseded ? { superseded: result.superseded } : {}),
    source: viewSource(result.source, ctx.now()),
  }, 201);
};

const listRoute = async (
  ctx: Ctx,
  url: URL,
  topic: SourceTopic,
): Promise<Response> => {
  const query = parseEntryQuery(url.searchParams);
  if (!query.ok) return unprocessable(query.problems);
  const loaded = await loadEntries(ctx.kv, topic.id, query.value);
  const entries = filterEntries(loaded, query.value);
  return json({ entries, total: entries.length, query: query.value });
};

const itemRoute = async (
  ctx: Ctx,
  topic: SourceTopic,
  entryId: string,
  action?: string,
): Promise<Response> => {
  const entry = await getEntry(ctx.kv, entryId);
  if (!entry || entry.topicId !== topic.id) {
    return notFoundJson('registro não encontrado neste tema');
  }
  if (!action) return json(entry);
  if (action !== 'raw') return notFoundJson('rota de registro desconhecida');
  if (!entry.hasRaw) return notFoundJson('registro sem conteúdo bruto');
  const raw = await readRaw(topic.id, entry.id);
  if (raw === null) {
    throw new Error(`raw do registro ${entry.id} sumiu do disco (hasRaw=true)`);
  }
  return plainText(raw);
};

export const entriesRoute = (
  ctx: Ctx,
  req: Request,
  url: URL,
  topic: SourceTopic,
  entryId?: string,
  action?: string,
): Promise<Response> => {
  if (entryId) {
    if (action === 'attention' && req.method === 'PUT') {
      return attentionRoute(ctx, req, topic.id, entryId);
    }
    if (req.method !== 'GET') {
      return Promise.resolve(
        json({
          error:
            'histórico é só-acrescentar: registro não se edita nem se apaga (só o status muda: PUT .../attention, pela UI)',
        }, 405),
      );
    }
    return itemRoute(ctx, topic, entryId, action);
  }
  if (req.method === 'POST') return appendRoute(ctx, req, topic);
  if (req.method === 'GET') return listRoute(ctx, url, topic);
  return Promise.resolve(methodNotAllowed());
};

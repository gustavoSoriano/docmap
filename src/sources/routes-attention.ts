// PUT /sources/topics/:id/entries/:entryId/attention — status do registro.
// Escrita SÓ pelo lado humano (UI :3333); a AI API (:3334) recebe 403, como
// o parecer. O fato do registro continua imutável: só o status muda.

import { json } from '../server/response.ts';
import { notFoundJson, readBody, storeFailure, unprocessable } from './http.ts';
import type { Ctx } from './routes-topics.ts';
import { setEntryAttention } from './store-attention.ts';
import { parseAttentionChange } from './validate-attention.ts';
import { notifySources } from './watch.ts';

export const attentionRoute = async (
  ctx: Ctx,
  req: Request,
  topicId: string,
  entryId: string,
): Promise<Response> => {
  if (ctx.side !== 'ui') {
    return json({
      error:
        'status do registro é só do humano: altere pela UI do docmap (:3333)',
    }, 403);
  }
  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseAttentionChange(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const result = await setEntryAttention(
    ctx.kv,
    topicId,
    entryId,
    parsed.value,
  );
  if (!result.ok) {
    return result.code === 'not_found'
      ? notFoundJson('registro não encontrado neste tema')
      : storeFailure('write_conflict');
  }
  notifySources(topicId);
  return json(result.entry);
};

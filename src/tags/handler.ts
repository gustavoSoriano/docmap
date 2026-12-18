// Handler do vocabulário de tags — montado nos routers :3333 (UI) e :3334
// (AI API). Leitura aberta nos dois lados; POST nos dois (a IA cria a tag
// nova DEPOIS do consentimento do humano — regra do manual, não do código).
// Renomear/merge/apagar são exclusivos do humano (403 na AI API).
import { collectTagUsage } from './usage.ts';
import {
  createTag,
  getTagById,
  listTags,
  updateTagDescription,
} from './store.ts';
import { deleteTag, PROTECTED_TAGS, renameTag } from './manage.ts';
import type { CreateTagInput, TagWithUsage } from './types.ts';
import { parseRecordTags, suggestTags } from './validate.ts';
import { badRequest, conflict, json, notFound } from '../server/response.ts';

// side: 'ui' = :3333 (humano), 'api' = :3334 (IA). Define a origem gravada —
// a porta é a verdade, nunca o body.
export type TagsSide = 'ui' | 'api';

// ════ Verificação de tags de registro ════
// Chamada por TODOS os handlers que aceitam tags. Devolve a Response do erro
// (422) ou null quando pode seguir.
export const checkRecordTags = async (
  kv: Deno.Kv,
  raw: unknown,
): Promise<Response | null> => {
  const parsed = parseRecordTags(raw);
  if (parsed.problems.length) {
    return json({ error: 'invalid_tags', problems: [...parsed.problems] }, 422);
  }
  if (!parsed.slugs.length) return null;
  const known = await listTags(kv);
  const knownIds = new Set(known.map((t) => t.id));
  const unknown = parsed.slugs.filter((slug) => !knownIds.has(slug));
  if (!unknown.length) return null;
  return json(
    {
      error: 'unknown_tags',
      problems: unknown.map((slug) =>
        `tag "${slug}" não existe no vocabulário`
      ),
      suggestions: suggestTags(
        known.map((t) => t.id),
        unknown,
      ),
      hint:
        'veja GET /tags; tag nova exige consentimento do humano e POST /tags',
    },
    422,
  );
};

export const tagsHandler =
  (kv: Deno.Kv, side: TagsSide) =>
  async (req: Request, url: URL): Promise<Response> => {
    const segments = url.pathname.replace(/^\/tags\/?/, '').split('/')
      .filter(Boolean);
    const id = segments[0];

    if (req.method === 'GET' && !id) {
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      const all = await listTags(kv);
      const filtered = q
        ? all.filter((t) =>
          t.name.toLowerCase().includes(q) || t.id.includes(q) ||
          t.description.toLowerCase().includes(q)
        )
        : all;
      const usage = await collectTagUsage(kv);
      const items: TagWithUsage[] = filtered.map((t) => ({
        ...t,
        uses: usage.get(t.id) ?? { total: 0, byKind: {} },
      }));
      return json(items, 200, { 'X-Total-Count': String(items.length) });
    }

    if (req.method === 'GET' && id === 'usage') {
      const usage = await collectTagUsage(kv);
      return json(Object.fromEntries(usage));
    }

    if (req.method === 'GET' && id && !segments[1]) {
      const tag = await getTagById(kv, id);
      if (!tag) return notFound();
      const usage = await collectTagUsage(kv);
      return json({ ...tag, uses: usage.get(id) ?? { total: 0, byKind: {} } });
    }

    const humanOnly = (): Response | null =>
      side === 'api'
        ? json(
          {
            error: 'forbidden',
            problem: 'gestão de tags é exclusiva do humano',
          },
          403,
        )
        : null;

    if (req.method === 'PUT' && id && !segments[1]) {
      const denied = humanOnly();
      if (denied) return denied;
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return badRequest('Invalid JSON');
      }
      const input = body as { name?: string; description?: string };
      if (input.name !== undefined) {
        const result = await renameTag(kv, id, input.name);
        if (!result.ok) return conflict(result.problem);
        return json({
          ok: true,
          id: result.id,
          merged: result.merged,
          records: result.records,
        });
      }
      if (input.description !== undefined) {
        if (PROTECTED_TAGS.includes(id)) {
          return conflict(
            `"${id}" é tag protegida — descrição fixa do sistema`,
          );
        }
        const updated = await updateTagDescription(kv, id, input.description);
        return updated ? json(updated) : notFound();
      }
      return badRequest('name ou description obrigatório');
    }

    if (req.method === 'DELETE' && id && !segments[1]) {
      const denied = humanOnly();
      if (denied) return denied;
      const result = await deleteTag(kv, id);
      if (!result.ok) return conflict(result.problem);
      return json({ ok: true });
    }

    if (req.method === 'POST' && !id) {
      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return badRequest('Invalid JSON');
      }
      const input = body as CreateTagInput;
      if (!input.name?.trim()) return badRequest('name required');
      const origin = side === 'api' ? 'ia' as const : 'human' as const;
      const created = await createTag(kv, input, origin);
      if (!created) return conflict('tag already exists');
      return json(created, 201);
    }

    return json({ error: 'method_not_allowed' }, 405);
  };

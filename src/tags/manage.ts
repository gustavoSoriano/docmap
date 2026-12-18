// Operações de gestão do vocabulário — reescrevem registros em massa e por
// isso são EXCLUSIVAS do humano (o handler devolve 403 na AI API).
// Renomear/merge chamam os updates canônicos de cada store: normalização de
// novo, updatedAt correto e SSE avisando as telas abertas.
import { slugTag } from './normalize.ts';
import { collectTagUsage, TAGGED_PREFIXES, tagsOfRaw } from './usage.ts';
import { getTagById } from './store.ts';
import type { Tag, TagUsageKind } from './types.ts';

const GLOBAL = '_global_';
const key = (id: string) => ['tags', GLOBAL, id] as const;

// Tag com significado no código (Arsenal das trilhas): não renomeia, não
// apaga — mudá-la quebraria o guardrail automático por tag.
export const PROTECTED_TAGS: readonly string[] = ['i-guardrail'];

export type ManageResult =
  | { readonly ok: true; readonly records: number }
  | { readonly ok: false; readonly problem: string };

export const rewriteTag = async (
  kv: Deno.Kv,
  from: string,
  to: string,
): Promise<number> => {
  let changed = 0;
  for (const { prefix, kind, idIndex } of TAGGED_PREFIXES) {
    for await (const entry of kv.list<unknown>({ prefix })) {
      const value = entry.value as { tags?: unknown } | null;
      const tags = tagsOfRaw(value?.tags);
      if (!tags.includes(from)) continue;
      const id = entry.key[idIndex];
      if (typeof id !== 'string') continue;
      const next = tags.map((t) => (t === from ? to : t));
      if (await retagRecord(kv, kind, id, value, next)) changed += 1;
    }
  }
  return changed;
};

const retagRecord = async (
  kv: Deno.Kv,
  kind: TagUsageKind,
  id: string,
  value: unknown,
  tags: readonly string[],
): Promise<boolean> => {
  const list = [...tags];
  switch (kind) {
    case 'note': {
      const { updateNote } = await import('../notes/store.ts');
      return !!(await updateNote(kv, id, { tags: list }));
    }
    case 'task': {
      const { updateTask } = await import('../tasks/store.ts');
      return !!(await updateTask(kv, id, { tags: list }));
    }
    case 'skill': {
      const { updateSkill } = await import('../skills/store.ts');
      return !!(await updateSkill(kv, id, { tags: list }));
    }
    case 'macro': {
      const { updateMacro } = await import('../macros/store.ts');
      return !!(await updateMacro(kv, id, { tags: list }));
    }
    case 'podcast': {
      const { updatePodcast } = await import('../podcasts/store.ts');
      return !!(await updatePodcast(kv, id, { tags: list }));
    }
    case 'favorite': {
      const { updateFavorite } = await import('../favorites/store.ts');
      return !!(await updateFavorite(kv, id, { tags: list }));
    }
    case 'trilha': {
      const { updateTrilha } = await import('../trilhas/store.ts');
      return !!(await updateTrilha(kv, id, { tags: list }));
    }
    case 'monitor': {
      const { updateMonitor } = await import('../monitors/store.ts');
      return !!(await updateMonitor(kv, id, { tags: list }));
    }
    case 'agentchat': {
      const { updateChat } = await import('../agentchats/store.ts');
      return !!(await updateChat(kv, id, { tags: list }));
    }
    case 'mock': {
      const { updateMock } = await import('../mocks/store.ts');
      return !!(await updateMock(kv, id, { tags: list }));
    }
    case 'mock_collection': {
      const { updateCollection } = await import('../mocks/store.ts');
      const name = (value as { name?: unknown })?.name;
      return !!(await updateCollection(kv, id, {
        name: typeof name === 'string' ? name : '',
        tags: list,
      }));
    }
    case 'source_topic': {
      const { updateTopic } = await import('../sources/store-topics.ts');
      await updateTopic(
        kv,
        value as SourceTopicLike,
        { tags: list },
        Date.now(),
      );
      return true;
    }
  }
};

type SourceTopicLike = Parameters<
  typeof import('../sources/store-topics.ts').updateTopic
>[1];

export const renameTag = async (
  kv: Deno.Kv,
  fromId: string,
  newName: string,
): Promise<
  | {
    readonly ok: true;
    readonly id: string;
    readonly merged: boolean;
    readonly records: number;
  }
  | { readonly ok: false; readonly problem: string }
> => {
  const name = newName.trim().slice(0, 60);
  if (!name) return { ok: false, problem: 'nome vazio' };
  const toId = slugTag(name);
  if (!toId) return { ok: false, problem: 'nome não gera slug válido' };
  if (PROTECTED_TAGS.includes(fromId) && toId !== fromId) {
    return { ok: false, problem: `"${fromId}" é tag protegida — não renomeia` };
  }
  const source = await getTagById(kv, fromId);
  if (!source) return { ok: false, problem: 'tag não cadastrada' };
  if (toId !== fromId && PROTECTED_TAGS.includes(toId)) {
    return {
      ok: false,
      problem: `mesclar em "${toId}" é proibido (tag protegida)`,
    };
  }
  const target = toId === fromId ? null : await getTagById(kv, toId);
  const records = toId === fromId ? 0 : await rewriteTag(kv, fromId, toId);
  const stamp = new Date().toISOString();
  if (target) {
    if (!target.description && source.description) {
      await kv.set(key(toId), {
        ...target,
        description: source.description,
        updatedAt: stamp,
      });
    }
    await kv.delete(key(fromId));
  } else if (toId !== fromId) {
    const renamed: Tag = {
      id: toId,
      name,
      description: source.description,
      origin: source.origin,
      createdAt: source.createdAt,
      updatedAt: stamp,
    };
    await kv.set(key(toId), renamed);
    await kv.delete(key(fromId));
  } else {
    await kv.set(key(fromId), { ...source, name, updatedAt: stamp });
  }
  return { ok: true, id: toId, merged: !!target, records };
};

export const deleteTag = async (
  kv: Deno.Kv,
  id: string,
): Promise<ManageResult> => {
  if (PROTECTED_TAGS.includes(id)) {
    return { ok: false, problem: `"${id}" é tag protegida — não apaga` };
  }
  const tag = await getTagById(kv, id);
  if (!tag) return { ok: false, problem: 'tag não cadastrada' };
  const usage = await collectTagUsage(kv);
  const uses = usage.get(id)?.total ?? 0;
  if (uses > 0) {
    return {
      ok: false,
      problem: `tag em uso em ${uses} registro(s) — faça merge em outra antes`,
    };
  }
  await kv.delete(key(id));
  return { ok: true, records: 0 };
};

// Cadastro central de tags — o vocabulário que a UI oferece e a IA consulta.
// Chave: ["tags","_global_",<slug>] (mesmo padrão de categorias). Só aqui
// gravam as tags do vocabulário; os registros gravam a própria lista de
// slugs nos seus stores, como sempre fizeram.
import { slugTag } from './normalize.ts';
import type { CreateTagInput, Tag, TagOrigin } from './types.ts';

const GLOBAL = '_global_';
const key = (id: string) => ['tags', GLOBAL, id] as const;
const PREFIX = ['tags', GLOBAL] as const;

const now = (): string => new Date().toISOString();

const cleanName = (name: string): string => name.trim().slice(0, 60);

const cleanDescription = (description: string | undefined): string =>
  (description ?? '').trim().slice(0, 500);

export const getTagById = async (
  kv: Deno.Kv,
  id: string,
): Promise<Tag | null> => {
  const entry = await kv.get<Tag>(key(id));
  return entry.value;
};

export const listTags = async (kv: Deno.Kv): Promise<Tag[]> => {
  const tags: Tag[] = [];
  for await (const entry of kv.list<Tag>({ prefix: PREFIX })) {
    if (entry.value) tags.push(entry.value);
  }
  return tags.sort((a, b) => a.name.localeCompare(b.name));
};

export const createTag = async (
  kv: Deno.Kv,
  input: CreateTagInput,
  origin: TagOrigin,
): Promise<Tag | null> => {
  const name = cleanName(input.name);
  if (!name) return null;
  const id = slugTag(name);
  if (!id) return null;
  if (await getTagById(kv, id)) return null;
  const stamp = now();
  const tag: Tag = {
    id,
    name,
    description: cleanDescription(input.description),
    origin,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await kv.set(key(id), tag);
  return tag;
};

export const updateTagDescription = async (
  kv: Deno.Kv,
  id: string,
  description: string,
): Promise<Tag | null> => {
  const existing = await getTagById(kv, id);
  if (!existing) return null;
  const updated: Tag = {
    ...existing,
    description: cleanDescription(description),
    updatedAt: now(),
  };
  await kv.set(key(id), updated);
  return updated;
};

export const ensureTags = async (
  kv: Deno.Kv,
  raws: readonly unknown[],
  origin: TagOrigin,
): Promise<Tag[]> => {
  const names = new Map<string, string>();
  for (const raw of raws) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const id = slugTag(raw);
    if (id && !names.has(id)) names.set(id, cleanName(raw) || id);
  }
  const ensured: Tag[] = [];
  for (const [id, name] of names) {
    const existing = await getTagById(kv, id);
    if (existing) {
      ensured.push(existing);
      continue;
    }
    const stamp = now();
    const tag: Tag = {
      id,
      name,
      description: '',
      origin,
      createdAt: stamp,
      updatedAt: stamp,
    };
    await kv.set(key(id), tag);
    ensured.push(tag);
  }
  return ensured;
};

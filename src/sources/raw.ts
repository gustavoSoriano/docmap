// Conteúdo bruto (`raw`) fica no filesystem, como os relatórios dos
// monitores (KV tem teto de ~64 KiB/valor). O KV guarda só `hasRaw`.
// Ids passam por SAFE_ID antes de virar caminho (anti path traversal).
// Erros de I/O são propagados; só "não existe" vira resultado (null/void).

import { dataDir } from '../config.ts';

const SAFE_ID = /^[a-zA-Z0-9-]+$/;

export const sourcesDir = (): string =>
  Deno.env.get('DOCMAP_SOURCES_DIR') ?? `${dataDir()}/sources`;

const topicDir = (topicId: string): string => {
  if (!SAFE_ID.test(topicId)) {
    throw new Error(`id de tema inseguro: ${topicId}`);
  }
  return `${sourcesDir()}/${topicId}`;
};

const rawPath = (topicId: string, entryId: string): string => {
  if (!SAFE_ID.test(entryId)) {
    throw new Error(`id de registro inseguro: ${entryId}`);
  }
  return `${topicDir(topicId)}/${entryId}.txt`;
};

export const saveRaw = async (
  topicId: string,
  entryId: string,
  body: string,
): Promise<void> => {
  await Deno.mkdir(topicDir(topicId), { recursive: true });
  await Deno.writeTextFile(rawPath(topicId, entryId), body);
};

export const readRaw = async (
  topicId: string,
  entryId: string,
): Promise<string | null> => {
  try {
    return await Deno.readTextFile(rawPath(topicId, entryId));
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return null;
    throw err;
  }
};

const removeIfExists = async (path: string, recursive: boolean) => {
  try {
    await Deno.remove(path, { recursive });
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return;
    throw err;
  }
};

export const deleteRaw = (topicId: string, entryId: string): Promise<void> =>
  removeIfExists(rawPath(topicId, entryId), false);

export const deleteTopicRaw = (topicId: string): Promise<void> =>
  removeIfExists(topicDir(topicId), true);

// Restore com replace=true: limpa todos os brutos para não sobrar órfão.
export const deleteAllRaw = (): Promise<void> =>
  removeIfExists(sourcesDir(), true);

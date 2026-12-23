// ════ Memória da trilha — documento markdown vivo ════
// Um só texto por trilha, editado pelo humano (UI) e pela IA (AI API).
// Sem histórico de versões: o último que salva vence (updatedAt/updatedBy
// dizem quem mexeu por último).

import type { TrilhaMemory } from './types.ts';

const GLOBAL = '_global_';
const key = (trilhaId: string) => ['trilha_memory', GLOBAL, trilhaId] as const;

export const MEMORY_MAX = 20_000;

type StoredMemory = {
  readonly markdown: string;
  readonly updatedAt: string;
  readonly updatedBy?: string;
};

const EMPTY: TrilhaMemory = { markdown: '', updatedAt: null, updatedBy: null };

export const getTrilhaMemory = async (
  kv: Deno.Kv,
  trilhaId: string,
): Promise<TrilhaMemory> => {
  const entry = await kv.get<StoredMemory>(key(trilhaId));
  const v = entry.value;
  if (!v) return EMPTY;
  return {
    markdown: v.markdown,
    updatedAt: v.updatedAt,
    updatedBy: v.updatedBy ?? null,
  };
};

export const saveTrilhaMemory = async (
  kv: Deno.Kv,
  trilhaId: string,
  markdown: string,
  by?: string,
): Promise<TrilhaMemory> => {
  const now = new Date().toISOString();
  const updatedBy = by?.trim().slice(0, 60) || undefined;
  const record: StoredMemory = {
    markdown,
    updatedAt: now,
    ...(updatedBy ? { updatedBy } : {}),
  };
  await kv.set(key(trilhaId), record);
  return { markdown, updatedAt: now, updatedBy: updatedBy ?? null };
};

export const deleteMemoryOfTrilha = async (
  kv: Deno.Kv,
  trilhaId: string,
): Promise<void> => {
  await kv.delete(key(trilhaId));
};

// Fontes de um tema (KV): lista editável + "olhei" (/seen).

import { LIMITS } from './limits.ts';
import {
  bySourcePrefix,
  SOURCE_ALL_PREFIX,
  sourceKey,
  sourcePrefix,
} from './keys.ts';
import { markError, markSeen } from './state.ts';
import { listValues } from './store-topics.ts';
import type { SeenInput, Source, SourceInput, SourcePatch } from './types.ts';

export type StoreError =
  | 'not_found'
  | 'source_not_found'
  | 'too_many_sources'
  | 'has_entries'
  | 'write_conflict';

export type StoreResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: StoreError; readonly detail?: string };

const byCreation = (a: Source, b: Source): number =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

export const listSources = async (
  kv: Deno.Kv,
  topicId: string,
): Promise<Source[]> =>
  (await listValues<Source>(kv, sourcePrefix(topicId))).sort(byCreation);

export const listAllSources = async (kv: Deno.Kv): Promise<Source[]> =>
  (await listValues<Source>(kv, SOURCE_ALL_PREFIX)).sort(byCreation);

export const getSource = async (
  kv: Deno.Kv,
  topicId: string,
  sourceId: string,
): Promise<Source | null> =>
  (await kv.get<Source>(sourceKey(topicId, sourceId))).value;

export const addSource = async (
  kv: Deno.Kv,
  topicId: string,
  input: SourceInput,
  nowMs: number,
): Promise<StoreResult<Source>> => {
  const count = (await listSources(kv, topicId)).length;
  if (count >= LIMITS.sourcesPerTopic) {
    return { ok: false, code: 'too_many_sources' };
  }
  const stamp = new Date(nowMs).toISOString();
  const source: Source = {
    id: crypto.randomUUID(),
    topicId,
    ...input,
    lastSeenAt: null,
    lastChangeAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  };
  await kv.set(sourceKey(topicId, source.id), source);
  return { ok: true, value: source };
};

// Lê-modifica-grava com checagem de versão: o /seen da IA e a edição da UI
// não se atropelam. Esgotadas as tentativas, devolve write_conflict.
const mutateSource = async (
  kv: Deno.Kv,
  topicId: string,
  sourceId: string,
  change: (current: Source) => Source,
): Promise<StoreResult<Source>> => {
  const key = sourceKey(topicId, sourceId);
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await kv.get<Source>(key);
    if (!current.value) return { ok: false, code: 'source_not_found' };
    const next = change(current.value);
    const res = await kv.atomic().check(current).set(key, next).commit();
    if (res.ok) return { ok: true, value: next };
  }
  return { ok: false, code: 'write_conflict' };
};

export const updateSource = (
  kv: Deno.Kv,
  existing: Source,
  patch: SourcePatch,
  nowMs: number,
): Promise<StoreResult<Source>> =>
  mutateSource(kv, existing.topicId, existing.id, (current) => ({
    ...current,
    ...patch,
    updatedAt: new Date(nowMs).toISOString(),
  }));

// Histórico é só-acrescentar: fonte com registros não é apagada.
export const deleteSource = async (
  kv: Deno.Kv,
  source: Source,
): Promise<StoreResult<true>> => {
  let entries = 0;
  for await (
    const _ of kv.list({ prefix: bySourcePrefix(source.topicId, source.id) })
  ) entries += 1;
  if (entries > 0) {
    return {
      ok: false,
      code: 'has_entries',
      detail: `a fonte tem ${entries} registro(s); o histórico não se apaga`,
    };
  }
  await kv.delete(sourceKey(source.topicId, source.id));
  return { ok: true, value: true };
};

export const recordSeen = (
  kv: Deno.Kv,
  topicId: string,
  input: SeenInput,
  nowMs: number,
): Promise<StoreResult<Source>> => {
  const at = new Date(nowMs).toISOString();
  return mutateSource(
    kv,
    topicId,
    input.sourceId,
    (current) =>
      input.error ? markError(current, at, input.error) : markSeen(current, at),
  );
};

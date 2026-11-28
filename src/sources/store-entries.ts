// Histórico (KV): append atômico + supersede + leitura por partição/índice.
// Nunca edita nem apaga um registro; a única mutação é marcar o antigo
// como obsoleto (status + supersededBy) no mesmo commit do novo.

import { buildEntry, checkSupersede, markObsolete } from './entries.ts';
import {
  bySourceKey,
  byTopicKey,
  entryIdKey,
  entryKey,
  sourceKey,
} from './keys.ts';
import { deleteRaw, saveRaw } from './raw.ts';
import { markChanged } from './state.ts';
import type {
  EntryInput,
  EntryRef,
  Source,
  SourceEntry,
  SourceTopic,
} from './types.ts';

export type AppendResult =
  | {
    readonly ok: true;
    readonly entry: SourceEntry;
    readonly superseded?: SourceEntry;
    readonly source: Source;
  }
  | {
    readonly ok: false;
    readonly code: 'invalid';
    readonly problems: readonly string[];
  }
  | { readonly ok: false; readonly code: 'write_conflict' };

const refOf = (e: SourceEntry): EntryRef => ({
  topicId: e.topicId,
  sourceId: e.sourceId,
  day: e.day,
  at: e.at,
});

const keyOf = (id: string, ref: EntryRef) =>
  entryKey(ref.topicId, ref.day, ref.at, id);

export const getEntryRaw = async (
  kv: Deno.Kv,
  entryId: string,
): Promise<Deno.KvEntryMaybe<SourceEntry> | null> => {
  const ref = await kv.get<EntryRef>(entryIdKey(entryId));
  if (!ref.value) return null;
  return await kv.get<SourceEntry>(keyOf(entryId, ref.value));
};

export const getEntry = async (
  kv: Deno.Kv,
  entryId: string,
): Promise<SourceEntry | null> =>
  (await getEntryRaw(kv, entryId))?.value ?? null;

// Uma tentativa de commit. null = conflito de versão (tente de novo).
const tryAppend = async (
  kv: Deno.Kv,
  topic: SourceTopic,
  input: EntryInput,
  entry: SourceEntry,
): Promise<AppendResult | null> => {
  const source = await kv.get<Source>(sourceKey(topic.id, input.sourceId));
  if (!source.value) {
    return {
      ok: false,
      code: 'invalid',
      problems: [`sourceId: fonte ${input.sourceId} não existe neste tema`],
    };
  }
  const target = input.supersedes
    ? await getEntryRaw(kv, input.supersedes)
    : null;
  if (input.supersedes) {
    const check = checkSupersede(
      topic.id,
      input.supersedes,
      target?.value ?? null,
    );
    if (!check.ok) {
      return { ok: false, code: 'invalid', problems: [check.problem] };
    }
  }
  const nextSource = markChanged(source.value, entry.at);
  const op = kv.atomic().check(source)
    .set(keyOf(entry.id, refOf(entry)), entry)
    .set(entryIdKey(entry.id), refOf(entry))
    .set(
      bySourceKey(topic.id, entry.sourceId, entry.at, entry.id),
      refOf(entry),
    )
    .set(byTopicKey(topic.id, entry.at, entry.id), refOf(entry))
    .set(sourceKey(topic.id, input.sourceId), nextSource);
  const old = target?.value ? markObsolete(target.value, entry.id) : undefined;
  if (target && old) op.check(target).set(target.key, old);
  const res = await op.commit();
  if (!res.ok) return null;
  return {
    ok: true,
    entry,
    source: nextSource,
    ...(old ? { superseded: old } : {}),
  };
};

export const appendEntry = async (
  kv: Deno.Kv,
  topic: SourceTopic,
  input: EntryInput,
  nowMs: number,
): Promise<AppendResult> => {
  const entry = buildEntry(topic, input, crypto.randomUUID(), nowMs);
  if (input.raw !== undefined) await saveRaw(topic.id, entry.id, input.raw);
  for (let attempt = 0; attempt < 5; attempt++) {
    const result = await tryAppend(kv, topic, input, entry);
    if (result?.ok) return result;
    if (result) {
      if (entry.hasRaw) await deleteRaw(topic.id, entry.id);
      return result;
    }
  }
  if (entry.hasRaw) await deleteRaw(topic.id, entry.id);
  return { ok: false, code: 'write_conflict' };
};

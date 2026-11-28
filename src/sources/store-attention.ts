// Troca do status (`attention`) de um registro. É a ÚNICA mutação de um
// registro além do supersede: o fato (summary, refUrl, raw) nunca muda.

import { getEntryRaw } from './store-entries.ts';
import type { AttentionStatus, SourceEntry } from './types.ts';

export type AttentionResult =
  | { readonly ok: true; readonly entry: SourceEntry }
  | { readonly ok: false; readonly code: 'not_found' | 'write_conflict' };

export const setEntryAttention = async (
  kv: Deno.Kv,
  topicId: string,
  entryId: string,
  attention: AttentionStatus,
): Promise<AttentionResult> => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await getEntryRaw(kv, entryId);
    if (!current?.value || current.value.topicId !== topicId) {
      return { ok: false, code: 'not_found' };
    }
    const entry: SourceEntry = { ...current.value, attention };
    const res = await kv.atomic().check(current).set(current.key, entry)
      .commit();
    if (res.ok) return { ok: true, entry };
  }
  return { ok: false, code: 'write_conflict' };
};

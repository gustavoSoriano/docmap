// ════ Novidades dos anexos — o que mudou desde o último contexto de cada by ════
// O contexto é devolvido com ?by=<nome>: o servidor compara os stamps atuais
// dos refs com o último mapa salvo para aquele by, lista as novidades e
// grava os stamps novos (auto-ack: quem recebeu o contexto está ciente).

import type { ResolvedRef } from './types.ts';

const GLOBAL = '_global_';

const key = (trilhaId: string, by: string) =>
  ['trilha_seen', GLOBAL, trilhaId, by] as const;

export type SeenState = {
  readonly refs: Readonly<Record<string, string>>;
  readonly updatedAt: string;
};

export type RefNovelty = {
  readonly kind: 'new' | 'updated' | 'removed';
  readonly ref: ResolvedRef;
};

export const normalizeSeenBy = (raw: string | null | undefined): string =>
  (raw ?? '').trim().slice(0, 60);

export const refStamp = (ref: ResolvedRef): string =>
  ref.missing ? 'missing' : (ref.updatedAt ?? '');

export const getTrilhaSeen = async (
  kv: Deno.Kv,
  trilhaId: string,
  by: string,
): Promise<SeenState | null> => {
  const entry = await kv.get<SeenState>(key(trilhaId, by));
  return entry.value;
};

export const saveTrilhaSeen = async (
  kv: Deno.Kv,
  trilhaId: string,
  by: string,
  refs: Readonly<Record<string, string>>,
): Promise<void> => {
  await kv.set(key(trilhaId, by), {
    refs,
    updatedAt: new Date().toISOString(),
  });
};

// Compara os stamps atuais com o último visto. Função pura.
// prev null = primeira leitura daquele by → baseline sem novidades.
export const diffRefs = (
  refs: readonly ResolvedRef[],
  prev: Readonly<Record<string, string>> | null,
): RefNovelty[] => {
  if (!prev) return [];
  const out: RefNovelty[] = [];
  for (const ref of refs) {
    const stamp = refStamp(ref);
    const had = Object.prototype.hasOwnProperty.call(prev, ref.id);
    if (!had) out.push({ kind: 'new', ref });
    else if (prev[ref.id] !== stamp) {
      out.push({ kind: ref.missing ? 'removed' : 'updated', ref });
    }
  }
  return out;
};

export const refStamps = (
  refs: readonly ResolvedRef[],
): Record<string, string> =>
  Object.fromEntries(refs.map((r) => [r.id, refStamp(r)]));

export const deleteSeenOfTrilha = async (
  kv: Deno.Kv,
  trilhaId: string,
): Promise<void> => {
  const prefix = ['trilha_seen', GLOBAL, trilhaId] as const;
  for await (const e of kv.list({ prefix })) await kv.delete(e.key);
};

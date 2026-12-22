// Documento de uma aba no disco — snapshot do board num arquivo JSON.
// O board pode passar de 64 KiB (imagens embutidas), então vai pro
// filesystem como os podcasts fazem com MP3; o KV não guarda nada do canvas.
//
// A leitura devolve um resultado discriminado: arquivo ausente é normal
// (aba nova), mas arquivo ilegível NUNCA vira lousa vazia — quem chama marca
// a aba como quebrada e não sobrescreve o arquivo.

import { dirOf } from './tab-path.ts';
import { MAX_TAB_BYTES } from './board-validate.ts';
import type { BoardSnapshot } from './types.ts';

export interface CanvasDocument {
  readonly version: 1;
  readonly snapshot: BoardSnapshot;
  readonly updatedAt: string;
}

export type BoardRead =
  | { readonly kind: 'ok'; readonly doc: CanvasDocument }
  | { readonly kind: 'missing' }
  | { readonly kind: 'error'; readonly reason: string };

/** Checagem estrutural leve (o hub revalida de verdade no restore). */
const isSnapshotLike = (v: unknown): v is BoardSnapshot => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const doc = (v as Record<string, unknown>).document;
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
    return false;
  }
  const store = (doc as Record<string, unknown>).store;
  if (store === null || typeof store !== 'object' || Array.isArray(store)) {
    return false;
  }
  for (const [id, rec] of Object.entries(store)) {
    if (!id || rec === null || typeof rec !== 'object' || Array.isArray(rec)) {
      return false;
    }
    const r = rec as Record<string, unknown>;
    if (typeof r.id !== 'string' || r.id !== id) return false;
    if (typeof r.typeName !== 'string' || !r.typeName) return false;
  }
  return true;
};

const parseDocument = (raw: string): CanvasDocument | string => {
  let doc: Partial<CanvasDocument>;
  try {
    doc = JSON.parse(raw) as Partial<CanvasDocument>;
  } catch (err) {
    return `JSON inválido: ${err instanceof Error ? err.message : err}`;
  }
  if (doc.version !== 1) return 'versão do documento não suportada';
  if (!isSnapshotLike(doc.snapshot)) return 'snapshot inválido';
  if (typeof doc.updatedAt !== 'string' || !doc.updatedAt) {
    return 'updatedAt ausente';
  }
  return { version: 1, snapshot: doc.snapshot, updatedAt: doc.updatedAt };
};

/** Lê o documento de uma aba. Erros de I/O que não são "ausente" propagam. */
export const readBoardDocument = async (path: string): Promise<BoardRead> => {
  let stat: Deno.FileInfo;
  try {
    stat = await Deno.stat(path);
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) return { kind: 'missing' };
    throw err;
  }
  if (!stat.isFile) return { kind: 'error', reason: 'não é um arquivo' };
  if (stat.size > MAX_TAB_BYTES) {
    return { kind: 'error', reason: `arquivo passa de 20MB (${stat.size})` };
  }
  const parsed = parseDocument(await Deno.readTextFile(path));
  return typeof parsed === 'string'
    ? { kind: 'error', reason: parsed }
    : { kind: 'ok', doc: parsed };
};

/** Grava o snapshot de forma atômica (tmp + rename). Retorna o updatedAt. */
export const writeBoardDocument = async (
  path: string,
  snapshot: BoardSnapshot,
): Promise<string> => {
  if (!isSnapshotLike(snapshot)) throw new Error('snapshot inválido');
  const updatedAt = new Date().toISOString();
  const body = JSON.stringify(
    { version: 1, snapshot, updatedAt } satisfies CanvasDocument,
  );
  if (body.length > MAX_TAB_BYTES) throw new Error('aba excede 20MB');
  await Deno.mkdir(dirOf(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await Deno.writeTextFile(tmp, body);
  await Deno.rename(tmp, path);
  return updatedAt;
};

/** Apaga o arquivo da aba. Ausente já é o resultado esperado; o resto propaga. */
export const clearBoardDocument = async (path: string): Promise<void> => {
  try {
    await Deno.remove(path);
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) throw err;
  }
};

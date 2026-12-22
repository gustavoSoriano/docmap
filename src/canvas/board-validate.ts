// Validações puras do canvas: diff do WS, snapshot completo e frame PNG.
// Saíram do hub sem mudar comportamento; o hub e o bundle importam daqui.

import type { BoardRecord, BoardSnapshot } from './types.ts';

/** Tamanho máximo de um diff aceito (imagens vão embutidas no documento). */
const MAX_DIFF_BYTES = 5 * 1024 * 1024;

/** Teto de uma aba (snapshot/documento JSON), o mesmo do arquivo no disco. */
export const MAX_TAB_BYTES = 20 * 1024 * 1024;

/** Tamanho máximo do frame PNG aceito (cliente já envia downscaled). */
const MAX_FRAME_BYTES = 8 * 1024 * 1024;

/** Magic bytes de PNG: 89 50 4E 47 0D 0A 1A 0A. */
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

export const isRecord = (v: unknown): v is BoardRecord => {
  if (!isPlainObject(v)) return false;
  return typeof v.id === 'string' && !!v.id && typeof v.typeName === 'string';
};

const validateSection = (key: string, section: unknown): string | null => {
  if (!isPlainObject(section)) return `${key} deve ser um objeto`;
  for (const [id, rec] of Object.entries(section)) {
    if (!id || !isRecord(rec) || rec.id !== id) return `${key}.${id} inválido`;
  }
  return null;
};

const validateUpdated = (updated: unknown): string | null => {
  if (!isPlainObject(updated)) return 'updated deve ser um objeto';
  for (const [id, pair] of Object.entries(updated)) {
    if (
      !Array.isArray(pair) || pair.length !== 2 ||
      !isRecord(pair[0]) || !isRecord(pair[1]) || pair[1].id !== id
    ) {
      return `updated.${id} inválido`;
    }
  }
  return null;
};

/** Valida um diff vindo do WS. Retorna null se válido, senão o motivo. */
export const validateDiff = (v: unknown): string | null => {
  if (!isPlainObject(v)) return 'diff deve ser um objeto';
  for (const key of ['added', 'removed'] as const) {
    if (v[key] === undefined) continue;
    const err = validateSection(key, v[key]);
    if (err) return err;
  }
  if (v.updated !== undefined) {
    const err = validateUpdated(v.updated);
    if (err) return err;
  }
  if (JSON.stringify(v).length > MAX_DIFF_BYTES) return 'diff excede 5MB';
  return null;
};

export const emptySnapshot = (): BoardSnapshot => ({ document: { store: {} } });

/** Valida um snapshot completo (restaurar do disco ou importar). */
export const validateSnapshot = (v: unknown): string | null => {
  if (!isPlainObject(v)) return 'snapshot deve ser um objeto';
  const doc = v.document;
  if (!isPlainObject(doc)) return 'snapshot.document inválido';
  const store = doc.store;
  if (!isPlainObject(store)) return 'snapshot.document.store inválido';
  for (const [id, rec] of Object.entries(store)) {
    if (!id || !isRecord(rec) || rec.id !== id) return `store.${id} inválido`;
  }
  if (JSON.stringify(v).length > MAX_TAB_BYTES) return 'snapshot excede 20MB';
  return null;
};

/** Valida bytes de frame PNG. Retorna null se válido, senão o motivo. */
export const validateFrame = (bytes: Uint8Array): string | null => {
  if (bytes.length === 0) return 'frame vazio';
  if (bytes.length > MAX_FRAME_BYTES) return 'frame excede 8MB';
  if (
    bytes.length < PNG_MAGIC.length ||
    !PNG_MAGIC.every((b, i) => bytes[i] === b)
  ) {
    return 'frame não é PNG';
  }
  return null;
};

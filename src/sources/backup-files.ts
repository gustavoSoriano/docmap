// Brutos de Fontes no backup do sistema (seção opcional `files`).
// Caminho relativo ao dataDir: "sources/<topicId>/<entryId>.txt".
// Validação pura antes de gravar qualquer coisa (anti path traversal);
// export avisa (não engole) quando um bruto referenciado sumiu do disco.

import { LIMITS } from './limits.ts';
import { readRaw, saveRaw } from './raw.ts';
import type { SourceEntry } from './types.ts';

export type BackupFile = { readonly path: string; readonly content: string };

const PATH_RE = /^sources\/([a-zA-Z0-9-]+)\/([a-zA-Z0-9-]+)\.txt$/;

export const rawBackupPath = (topicId: string, entryId: string): string =>
  `sources/${topicId}/${entryId}.txt`;

// Valida a seção inteira. Qualquer problema = backup recusado.
export const checkBackupFiles = (files: unknown): readonly string[] => {
  if (files === undefined) return [];
  if (!Array.isArray(files)) return ['files deve ser uma lista'];
  return files.flatMap((f, i) => {
    if (typeof f !== 'object' || f === null) return [`files[${i}] inválido`];
    const { path, content } = f as Record<string, unknown>;
    if (typeof path !== 'string' || !PATH_RE.test(path)) {
      return [
        `files[${i}].path fora de sources/<id>/<id>.txt: ${String(path)}`,
      ];
    }
    if (typeof content !== 'string') {
      return [`files[${i}].content deve ser texto`];
    }
    if (content.length > LIMITS.raw) {
      return [`files[${i}] passa de ${LIMITS.raw} caracteres`];
    }
    return [];
  });
};

const isRawEntry = (key: Deno.KvKey, value: unknown): value is SourceEntry =>
  key[0] === 'source_entries' && typeof value === 'object' && value !== null &&
  (value as SourceEntry).hasRaw === true;

export const exportRawFiles = async (
  rows: readonly { readonly key: Deno.KvKey; readonly value: unknown }[],
): Promise<{ files: BackupFile[]; warnings: string[] }> => {
  const files: BackupFile[] = [];
  const warnings: string[] = [];
  for (const { key, value } of rows) {
    if (!isRawEntry(key, value)) continue;
    const content = await readRaw(value.topicId, value.id);
    const path = rawBackupPath(value.topicId, value.id);
    if (content === null) {
      const msg = `bruto ausente no disco: ${path} (registro ${value.id})`;
      console.error(`backup: ${msg}`);
      warnings.push(msg);
      continue;
    }
    files.push({ path, content });
  }
  return { files, warnings };
};

// Só chame depois de checkBackupFiles sem problemas.
export const importRawFiles = async (
  files: readonly BackupFile[],
): Promise<number> => {
  for (const { path, content } of files) {
    const m = path.match(PATH_RE);
    if (!m) throw new Error(`caminho inválido no backup: ${path}`);
    await saveRaw(m[1], m[2], content);
  }
  return files.length;
};

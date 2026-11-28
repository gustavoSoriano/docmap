import { APP_VERSION } from '../config.ts';
import {
  type BackupFile,
  checkBackupFiles,
  exportRawFiles,
  importRawFiles,
} from '../sources/backup-files.ts';
import { deleteAllRaw } from '../sources/raw.ts';

export type BackupEntry = { readonly key: unknown[]; readonly value: unknown };
export type Backup = {
  readonly app: 'docmap';
  readonly version: string;
  readonly exportedAt: string;
  readonly entries: readonly BackupEntry[];
  // Opcional (backups antigos não têm): brutos de Fontes, caminho relativo
  // ao dataDir. Relatórios dos monitores, podcasts e canvas seguem fora.
  readonly files?: readonly BackupFile[];
  // Avisos do export (ex.: bruto referenciado que sumiu do disco).
  readonly warnings?: readonly string[];
};

// Exporta TODO o KV + os brutos de Fontes em um objeto serializável.
export const exportKv = async (kv: Deno.Kv): Promise<Backup> => {
  const entries: BackupEntry[] = [];
  for await (const entry of kv.list({ prefix: [] })) {
    entries.push({ key: entry.key as unknown[], value: entry.value });
  }
  const raw = await exportRawFiles(
    entries.map((e) => ({ key: e.key as Deno.KvKey, value: e.value })),
  );
  return {
    app: 'docmap',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    entries,
    files: raw.files,
    ...(raw.warnings.length ? { warnings: raw.warnings } : {}),
  };
};

export type ImportResult = { readonly entries: number; readonly files: number };

// Importa um backup. Por padrão mescla; replace=true limpa antes (KV e
// brutos de Fontes). Tudo é validado ANTES de gravar: backup com caminho
// suspeito é recusado inteiro.
export const importKv = async (
  kv: Deno.Kv,
  backup: Backup,
  replace = false,
): Promise<ImportResult> => {
  if (backup.app !== 'docmap' || !Array.isArray(backup.entries)) {
    throw new Error('Arquivo de backup inválido');
  }
  const problems = checkBackupFiles(backup.files);
  if (problems.length) {
    throw new Error(`Backup recusado: ${problems.join('; ')}`);
  }

  if (replace) {
    for await (const entry of kv.list({ prefix: [] })) {
      await kv.delete(entry.key);
    }
    // Só limpa os brutos se o backup traz os dele (formato novo). Backup
    // antigo (sem `files`) não teria como repor: apagar perderia dados.
    if (backup.files !== undefined) await deleteAllRaw();
    else {
      console.error(
        'backup: restore com replace de backup antigo (sem files); brutos de Fontes no disco foram mantidos',
      );
    }
  }

  let count = 0;
  for (const { key, value } of backup.entries) {
    await kv.set(key as Deno.KvKey, value);
    count += 1;
  }
  const files = await importRawFiles(backup.files ?? []);
  return { entries: count, files };
};

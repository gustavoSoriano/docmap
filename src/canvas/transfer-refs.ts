// Macros e notas referenciadas pelas formas (I/O: KV + anexos). Exportar
// junta o que as abas usam; importar resolve cada uma UMA vez e devolve os
// mapas de ids para remapear todas as abas do pacote.
// Macro: mesmo id → reaproveita; mesmo nome e mesmo script → reaproveita
// (inclui `nome-importada[-N]`); senão cria (nome livre) e remapeia.

import {
  createMacro,
  getMacroById,
  getMacroByName,
  getMacroCollection,
  listMacros,
} from '../macros/store.ts';
import type { Macro } from '../macros/types.ts';
import { getNoteById, updateNote } from '../notes/store.ts';
import {
  importedNames,
  linkedMacroIds,
  linkedNoteIds,
  remapMacroIds,
  remapNoteIds,
  uniqueName,
} from './bundle.ts';
import type { BundledNote, ImportBundle } from './bundle.ts';
import { exportNote, importNote } from './transfer-notes.ts';
import type { BoardSnapshot } from './types.ts';

export interface RefsResult {
  readonly macroIds: ReadonlyMap<string, string>;
  readonly noteIds: ReadonlyMap<string, string>;
  readonly macrosCreated: number;
  readonly macrosReused: number;
  readonly notesCreated: number;
  readonly notesReused: number;
}

/** Macros e notas usadas por qualquer uma das abas (sem repetição). */
export const collectRefs = async (
  kv: Deno.Kv,
  snapshots: readonly BoardSnapshot[],
): Promise<{ macros: Macro[]; notes: BundledNote[] }> => {
  const macroIds = new Set(snapshots.flatMap(linkedMacroIds));
  const noteIds = new Set(snapshots.flatMap(linkedNoteIds));
  const macros = (await Promise.all([...macroIds].map((id) => getMacroById(kv, id))))
    .filter((m): m is Macro => m !== null);
  const notes = (await Promise.all([...noteIds].map((id) => exportNote(kv, id))))
    .filter((n): n is BundledNote => n !== null);
  return { macros, notes };
};

const findExisting = async (
  kv: Deno.Kv,
  m: Macro,
  taken: ReadonlySet<string>,
): Promise<string | null> => {
  if (await getMacroById(kv, m.id)) return m.id;
  for (const name of importedNames(m.name, taken)) {
    const found = await getMacroByName(kv, name);
    if (found && found.script === m.script) return found.id;
  }
  return null;
};

const createFrom = async (kv: Deno.Kv, m: Macro, taken: Set<string>) => {
  const name = uniqueName(m.name, taken);
  taken.add(name);
  const keepCollection = m.collectionId &&
    await getMacroCollection(kv, m.collectionId);
  const created = await createMacro(kv, {
    name,
    title: m.title,
    description: m.description,
    script: m.script,
    inputLabel: m.inputLabel ?? null,
    tags: m.tags,
    ...(keepCollection ? { collectionId: m.collectionId } : {}),
  });
  return created.id;
};

const resolveMacros = async (kv: Deno.Kv, macros: readonly Macro[]) => {
  const taken = new Set((await listMacros(kv)).map((m) => m.name));
  const ids = new Map<string, string>();
  let created = 0;
  for (const m of macros) {
    const existing = await findExisting(kv, m, taken);
    if (!existing) created++;
    ids.set(m.id, existing ?? await createFrom(kv, m, taken));
  }
  return { ids, created };
};

const resolveNotes = async (kv: Deno.Kv, notes: readonly BundledNote[]) => {
  const ids = new Map<string, string>();
  const created = new Set<string>();
  for (const bundled of notes) {
    const result = await importNote(kv, bundled);
    ids.set(bundled.note.id, result.id);
    if (result.created) created.add(bundled.note.id);
  }
  // Restaura referências de obsolescência depois que todas as notas existem.
  for (const { note } of notes) {
    const target = note.supersededBy &&
      (ids.get(note.supersededBy) ??
        (await getNoteById(kv, note.supersededBy))?.id);
    if (created.has(note.id) && target) {
      await updateNote(kv, ids.get(note.id)!, {
        supersededBy: target,
        obsoleteReason: note.obsoleteReason,
      });
    }
  }
  return { ids, created: created.size };
};

export const resolveBundleRefs = async (
  kv: Deno.Kv,
  bundle: ImportBundle,
): Promise<RefsResult> => {
  const macros = await resolveMacros(kv, bundle.macros);
  const notes = await resolveNotes(kv, bundle.notes);
  return {
    macroIds: macros.ids,
    noteIds: notes.ids,
    macrosCreated: macros.created,
    macrosReused: bundle.macros.length - macros.created,
    notesCreated: notes.created,
    notesReused: bundle.notes.length - notes.created,
  };
};

export const remapRefs = (snapshot: BoardSnapshot, refs: RefsResult) =>
  remapNoteIds(remapMacroIds(snapshot, refs.macroIds), refs.noteIds);

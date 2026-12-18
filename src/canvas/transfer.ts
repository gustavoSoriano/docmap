// Exportar/importar o canvas com as macros vinculadas (I/O: KV + hub).
// Importar SUBSTITUI a lousa única para todos; cada macro do pacote é
// resolvida antes: mesmo id → reaproveita; mesmo nome e mesmo script →
// reaproveita (inclui `nome-importada[-N]`); senão cria uma nova (nome
// livre) e remapeia o `macroId`.

import {
  createMacro,
  getMacroById,
  getMacroByName,
  getMacroCollection,
  listMacros,
} from '../macros/store.ts';
import type { Macro } from '../macros/types.ts';
import {
  createNote,
  deleteNote,
  getNoteById,
  updateNote,
} from '../notes/store.ts';
import {
  attachmentUrl,
  readAttachment,
  saveAttachment,
} from '../notes/attachments.ts';
import {
  buildBundle,
  importedNames,
  linkedMacroIds,
  linkedNoteIds,
  remapMacroIds,
  remapNoteIds,
  uniqueName,
} from './bundle.ts';
import type { BundledNote, CanvasBundle } from './bundle.ts';
import { boardHub } from './hub.ts';

export interface CanvasImportResult {
  readonly shapes: number;
  readonly macrosCreated: number;
  readonly macrosReused: number;
  readonly notesCreated: number;
  readonly notesReused: number;
}

const exportNote = async (
  kv: Deno.Kv,
  id: string,
): Promise<BundledNote | null> => {
  const note = await getNoteById(kv, id);
  if (!note) return null;
  const prefix = `/notes/${id}/attachments/`;
  const filenames = new Set<string>();
  for (
    const match of note.content.matchAll(
      /\/notes\/([a-f0-9-]{36})\/attachments\/([A-Za-z0-9._-]+)/gi,
    )
  ) {
    if (match[1] === id) filenames.add(match[2]);
  }
  const attachments = [];
  for (const filename of filenames) {
    const file = await readAttachment(id, filename);
    if (!file) throw new Error(`Anexo não encontrado: ${prefix}${filename}`);
    attachments.push({
      filename,
      contentType: file.contentType,
      data: file.bytes.toBase64(),
    });
  }
  return { note, attachments };
};

export const exportCanvas = async (kv: Deno.Kv): Promise<CanvasBundle> => {
  const snapshot = boardHub.getSnapshot();
  const found = await Promise.all(
    linkedMacroIds(snapshot).map((id) => getMacroById(kv, id)),
  );
  const macros = found.filter((m): m is Macro => m !== null);
  const foundNotes = await Promise.all(
    linkedNoteIds(snapshot).map((id) => exportNote(kv, id)),
  );
  const notes = foundNotes.filter((n): n is BundledNote => n !== null);
  return buildBundle(snapshot, macros, new Date().toISOString(), notes);
};

const noteImportKey = (id: string) => ['canvas', 'imported-note', id] as const;

const importNote = async (
  kv: Deno.Kv,
  bundled: BundledNote,
): Promise<{ id: string; created: boolean }> => {
  const source = bundled.note;
  const same = await getNoteById(kv, source.id);
  if (same) return { id: same.id, created: false };
  const previous = await kv.get<string>(noteImportKey(source.id));
  if (previous.value && await getNoteById(kv, previous.value)) {
    return { id: previous.value, created: false };
  }
  const created = await createNote(kv, {
    title: source.title,
    content: source.content,
    tags: [...source.tags],
    category: source.category,
  });
  try {
    let content = source.content;
    for (const file of bundled.attachments) {
      const saved = await saveAttachment(
        created.id,
        Uint8Array.fromBase64(file.data),
        file.contentType,
      );
      if (!saved) {
        throw new Error(`Não foi possível importar o anexo ${file.filename}`);
      }
      content = content.split(attachmentUrl(source.id, file.filename)).join(
        saved.url,
      );
    }
    if (content !== source.content) {
      await updateNote(kv, created.id, { content });
    }
    await kv.set(noteImportKey(source.id), created.id);
    return { id: created.id, created: true };
  } catch (error) {
    await deleteNote(kv, created.id);
    throw error;
  }
};

/**
 * Id local equivalente à macro do pacote, ou null se precisa criar.
 * Procura também `nome-importada[-N]`: reimportar o mesmo arquivo depois de
 * uma colisão de nome não cria outra cópia.
 */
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

const createFrom = async (
  kv: Deno.Kv,
  m: Macro,
  taken: Set<string>,
): Promise<string> => {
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

export const importCanvas = async (
  kv: Deno.Kv,
  bundle: CanvasBundle,
): Promise<CanvasImportResult> => {
  // Importar é consentimento humano: as tags do pacote entram no vocabulário
  // (se faltarem) — senão as notas/macros nasceriam com tags "órfãs".
  const { ensureTags } = await import('../tags/store.ts');
  await ensureTags(
    kv,
    [
      ...bundle.notes.flatMap((n) => n.note.tags),
      ...bundle.macros.flatMap((m) => m.tags),
    ],
    'human',
  );
  const taken = new Set((await listMacros(kv)).map((m) => m.name));
  const idMap = new Map<string, string>();
  let macrosCreated = 0;
  for (const m of bundle.macros) {
    const existing = await findExisting(kv, m, taken);
    if (!existing) macrosCreated++;
    idMap.set(m.id, existing ?? await createFrom(kv, m, taken));
  }
  const noteIdMap = new Map<string, string>();
  const createdNotes = new Set<string>();
  for (const bundled of bundle.notes) {
    const result = await importNote(kv, bundled);
    noteIdMap.set(bundled.note.id, result.id);
    if (result.created) createdNotes.add(bundled.note.id);
  }
  // Restaura referências de obsolescência depois que todas as notas existem.
  for (const { note } of bundle.notes) {
    const target = note.supersededBy &&
      (noteIdMap.get(note.supersededBy) ??
        (await getNoteById(kv, note.supersededBy))?.id);
    if (createdNotes.has(note.id) && target) {
      await updateNote(kv, noteIdMap.get(note.id)!, {
        supersededBy: target,
        obsoleteReason: note.obsoleteReason,
      });
    }
  }
  const snapshot = remapNoteIds(
    remapMacroIds(bundle.snapshot, idMap),
    noteIdMap,
  );
  boardHub.replaceBoard(snapshot);
  return {
    shapes: Object.keys(snapshot.document.store).length,
    macrosCreated,
    macrosReused: bundle.macros.length - macrosCreated,
    notesCreated: createdNotes.size,
    notesReused: bundle.notes.length - createdNotes.size,
  };
};

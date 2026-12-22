// Notas vinculadas no pacote do canvas (I/O: KV + anexos). Exportar leva a
// nota com as imagens anexadas; importar reaproveita a nota local (mesmo id
// ou importada antes) e só cria quando não existe, remapeando os anexos.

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
import type { BundledNote } from './bundle.ts';

export const exportNote = async (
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

const noteImportKey = (id: string) => ['canvas', 'imported-note', id] as const;

const copyAttachments = async (
  createdId: string,
  bundled: BundledNote,
): Promise<string> => {
  const source = bundled.note;
  let content = source.content;
  for (const file of bundled.attachments) {
    const saved = await saveAttachment(
      createdId,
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
  return content;
};

export const importNote = async (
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
    const content = await copyAttachments(created.id, bundled);
    if (content !== source.content) {
      await updateNote(kv, created.id, { content });
    }
    await kv.set(noteImportKey(source.id), created.id);
    return { id: created.id, created: true };
  } catch (error) {
    // Desfaz a nota criada pela metade e propaga o erro original.
    await deleteNote(kv, created.id);
    throw error;
  }
};

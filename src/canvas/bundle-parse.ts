// Validação do arquivo importado (função pura). Aceita:
//   - v1 `docmap-blueprint` (ou o legado `docmap-canvas`), com `tab.title` opcional;
//   - v2 com `tabs: [{ title, snapshot }]`;
//   - um board.json cru (`{ version: 1, snapshot }`), sem macros nem notas.
// Tudo vira o mesmo `ImportBundle` (lista de abas + macros + notas).

import type { Macro } from '../macros/types.ts';
import { detectImageMime, validFileName } from '../notes/attachments.ts';
import { validateSnapshot } from './board-validate.ts';
import { BUNDLE_KIND, LEGACY_BUNDLE_KIND } from './bundle.ts';
import type { BundledNote, BundledTab, ImportBundle } from './bundle.ts';
import { MAX_TABS, MAX_TITLE } from './tabs-index.ts';
import type { BoardSnapshot } from './types.ts';

export type ParsedBundle =
  | { readonly bundle: ImportBundle }
  | { readonly error: string };

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

const isMacroLike = (v: unknown): v is Macro =>
  isObject(v) && typeof v.id === 'string' && !!v.id &&
  typeof v.name === 'string' && typeof v.title === 'string' &&
  typeof v.script === 'string';

const isNoteShape = (n: Record<string, unknown>): boolean =>
  typeof n.id === 'string' && /^[a-f0-9-]{36}$/i.test(n.id) &&
  typeof n.title === 'string' && typeof n.content === 'string' &&
  typeof n.category === 'string' && Array.isArray(n.tags) &&
  n.tags.every((tag) => typeof tag === 'string') &&
  typeof n.createdAt === 'string' && typeof n.updatedAt === 'string' &&
  (n.supersededBy === undefined ||
    (typeof n.supersededBy === 'string' && n.supersededBy !== n.id)) &&
  (n.obsoleteReason === undefined || typeof n.obsoleteReason === 'string') &&
  (n.supersededAt === undefined || typeof n.supersededAt === 'string');

const isImageData = (a: Record<string, unknown>): boolean => {
  if (typeof a.data !== 'string' || a.data.length > 7_000_000) return false;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.fromBase64(a.data);
  } catch (err) {
    console.warn('canvas import: anexo com base64 inválido', a.filename, err);
    return false;
  }
  return bytes.length > 0 && bytes.length <= 5 * 1024 * 1024 &&
    detectImageMime(bytes) === a.contentType;
};

const isBundledNote = (v: unknown): v is BundledNote => {
  if (!isObject(v) || !isObject(v.note) || !Array.isArray(v.attachments)) {
    return false;
  }
  if (!isNoteShape(v.note)) return false;
  const seen = new Set<string>();
  return v.attachments.every((a) => {
    if (
      !isObject(a) || typeof a.filename !== 'string' ||
      !validFileName(a.filename) || seen.has(a.filename) ||
      typeof a.contentType !== 'string' || !isImageData(a)
    ) return false;
    seen.add(a.filename);
    return true;
  });
};

const titleOf = (v: unknown): string | null => {
  if (!isObject(v) || typeof v.title !== 'string') return null;
  const t = v.title.trim().replace(/\s+/g, ' ').slice(0, MAX_TITLE);
  return t || null;
};

const parseTabs = (v: Record<string, unknown>): BundledTab[] | string => {
  if (v.version === 1) {
    const err = validateSnapshot(v.snapshot);
    if (err) return err;
    return [{ title: titleOf(v.tab), snapshot: v.snapshot as BoardSnapshot }];
  }
  if (!Array.isArray(v.tabs) || v.tabs.length === 0) {
    return 'tabs deve ser um array não-vazio';
  }
  if (v.tabs.length > MAX_TABS) return `máximo de ${MAX_TABS} abas por arquivo`;
  const out: BundledTab[] = [];
  for (const [i, item] of v.tabs.entries()) {
    const err = isObject(item) ? validateSnapshot(item.snapshot) : 'aba inválida';
    if (err) return `tabs[${i}]: ${err}`;
    out.push({ title: titleOf(item), snapshot: item.snapshot as BoardSnapshot });
  }
  return out;
};

export const parseBundle = (v: unknown): ParsedBundle => {
  if (!isObject(v)) return { error: 'arquivo deve ser um objeto JSON' };
  if (
    v.kind !== undefined && v.kind !== BUNDLE_KIND &&
    v.kind !== LEGACY_BUNDLE_KIND
  ) {
    return { error: 'arquivo não é um blueprint do docmap' };
  }
  if (v.version !== 1 && v.version !== 2) {
    return { error: 'versão do arquivo não suportada' };
  }
  const tabs = parseTabs(v);
  if (typeof tabs === 'string') return { error: tabs };
  const macros = v.macros ?? [];
  if (!Array.isArray(macros) || !macros.every(isMacroLike)) {
    return { error: 'lista de macros inválida' };
  }
  const notes = v.notes ?? [];
  if (
    !Array.isArray(notes) || !notes.every(isBundledNote) ||
    new Set(notes.map((item) => item.note.id)).size !== notes.length
  ) {
    return { error: 'lista de notas inválida' };
  }
  return {
    bundle: {
      version: v.version,
      exportedAt: typeof v.exportedAt === 'string' ? v.exportedAt : '',
      tabs,
      macros,
      notes,
    },
  };
};

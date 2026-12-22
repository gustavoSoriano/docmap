// Textos legíveis de uma aba (função pura, best-effort) para IAs lerem sem
// visão: text/note → props.text; geo → props.label. Traços e imagens não
// têm texto.

import type { BoardRecord, SnapshotText } from './types.ts';

const round1 = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;

const propsOf = (rec: BoardRecord): Record<string, unknown> | null =>
  rec.props && typeof rec.props === 'object' && !Array.isArray(rec.props)
    ? (rec.props as Record<string, unknown>)
    : null;

const textOf = (
  rec: BoardRecord,
): { kind: SnapshotText['kind']; text: string } | null => {
  const props = propsOf(rec);
  if (!props) return null;
  if (
    (rec.type === 'text' || rec.type === 'note') &&
    typeof props.text === 'string'
  ) {
    return { kind: rec.type, text: props.text.trim() };
  }
  if (rec.type === 'geo' && typeof props.label === 'string') {
    return { kind: 'label', text: props.label.trim() };
  }
  return null;
};

export const extractTexts = (
  records:
    | ReadonlyMap<string, BoardRecord>
    | Readonly<Record<string, BoardRecord>>,
): SnapshotText[] => {
  const entries = records instanceof Map
    ? [...records.values()]
    : Object.values(records);
  const out: SnapshotText[] = [];
  for (const rec of entries) {
    if (rec.typeName !== 'shape' || typeof rec.type !== 'string') continue;
    const found = textOf(rec);
    if (!found || !found.text) continue;
    out.push({
      id: rec.id,
      kind: found.kind,
      text: found.text,
      x: round1(rec.x),
      y: round1(rec.y),
    });
  }
  return out;
};

// Board Hub de UMA aba — relay de diffs do whiteboard. Cada cliente desenha
// localmente e envia o diff de origem 'user'; o hub aplica num mapa plano de
// records (op-log), agenda a persistência da aba e repassa aos demais que
// assinam a mesma aba (o transporte é injetado: `broadcast`). Diffs 'remote'
// nunca entram no undo local (regra do próprio Store).
//
// Objeto + closures (sem classe). O teto de 20MB é checado ANTES de aceitar
// qualquer mudança: a memória nunca aceita o que o disco recusaria.

import { emptySnapshot, MAX_TAB_BYTES } from './board-validate.ts';
import { extractTexts } from './board-texts.ts';
import { buildRecords, placeShapes } from './shapes.ts';
import type { ShapeInput } from './shapes.ts';
import type {
  BoardDiff,
  BoardRecord,
  BoardSnapshot,
  ServerMessage,
  SnapshotText,
} from './types.ts';

/** Folga para o envelope do documento ({ version, snapshot, updatedAt }). */
const DOC_OVERHEAD = 64 * 1024;
const BUDGET = MAX_TAB_BYTES - DOC_OVERHEAD;

export type HubRefusal = 'tab_broken' | 'tab_too_large';
export type HubResult<T> = { readonly ok: T } | { readonly error: HubRefusal };

export interface HubDeps {
  readonly tabId: string;
  /** Aba ilegível no disco: somente leitura, arquivo nunca sobrescrito. */
  readonly broken: string | null;
  readonly persist: () => void;
  readonly broadcast: (msg: ServerMessage, except?: WebSocket) => void;
}

export interface BoardHub {
  readonly tabId: string;
  readonly broken: string | null;
  readonly shapeCount: () => number;
  readonly updatedAt: () => string | null;
  readonly texts: () => SnapshotText[];
  readonly getSnapshot: () => BoardSnapshot;
  readonly applyUserDiff: (d: BoardDiff, sender: WebSocket) => HubResult<true>;
  readonly insertShapes: (inputs: readonly ShapeInput[]) => HubResult<string[]>;
  readonly clearBoard: () => HubResult<true>;
  readonly replaceBoard: (snapshot: BoardSnapshot) => HubResult<true>;
  readonly restore: (snapshot: BoardSnapshot, updatedAt: string | null) => void;
}

const sizeOf = (rec: BoardRecord): number =>
  JSON.stringify(rec).length + rec.id.length + 4;

const maxZ = (records: ReadonlyMap<string, BoardRecord>): number => {
  let z = 0;
  for (const rec of records.values()) {
    const recZ = rec.z;
    if (typeof recZ === 'number' && Number.isFinite(recZ) && recZ > z) z = recZ;
  }
  return z;
};

export const createBoardHub = (deps: HubDeps): BoardHub => {
  const records = new Map<string, BoardRecord>();
  const sizes = new Map<string, number>();
  let bytes = 0;
  let updatedAt: string | null = null;

  const put = (rec: BoardRecord): void => {
    const size = sizeOf(rec);
    bytes += size - (sizes.get(rec.id) ?? 0);
    sizes.set(rec.id, size);
    records.set(rec.id, rec);
  };
  const drop = (id: string): void => {
    bytes -= sizes.get(id) ?? 0;
    sizes.delete(id);
    records.delete(id);
  };
  const reset = (store: Readonly<Record<string, BoardRecord>>): void => {
    records.clear();
    sizes.clear();
    bytes = 0;
    for (const rec of Object.values(store)) put(rec);
  };
  const touched = (): void => {
    updatedAt = new Date().toISOString();
    deps.persist();
  };

  /** Bytes depois do diff, sem aplicá-lo. */
  const projected = (diff: BoardDiff): number => {
    let next = bytes;
    const upsert = (rec: BoardRecord) => {
      next += sizeOf(rec) - (sizes.get(rec.id) ?? 0);
    };
    for (const rec of Object.values(diff.added ?? {})) upsert(rec);
    for (const [, to] of Object.values(diff.updated ?? {})) upsert(to);
    for (const id of Object.keys(diff.removed ?? {})) {
      next -= sizes.get(id) ?? 0;
    }
    return next;
  };

  const guard = (diff: BoardDiff): HubRefusal | null =>
    deps.broken ? 'tab_broken' : projected(diff) > BUDGET ? 'tab_too_large' : null;

  const getSnapshot = (): BoardSnapshot => ({
    document: { store: Object.fromEntries(records) },
  });

  return {
    tabId: deps.tabId,
    broken: deps.broken,
    shapeCount: () => records.size,
    updatedAt: () => updatedAt,
    texts: () => extractTexts(records),
    getSnapshot,
    applyUserDiff: (diff, sender) => {
      const refused = guard(diff);
      if (refused) return { error: refused };
      for (const rec of Object.values(diff.added ?? {})) put(rec);
      for (const [, to] of Object.values(diff.updated ?? {})) put(to);
      for (const id of Object.keys(diff.removed ?? {})) drop(id);
      touched();
      deps.broadcast({ type: 'diff', tabId: deps.tabId, diff }, sender);
      return { ok: true };
    },
    insertShapes: (inputs) => {
      const placed = placeShapes(inputs, records);
      const built = buildRecords(placed, maxZ(records) + 1);
      const added = Object.fromEntries(built.map((rec) => [rec.id, rec]));
      const refused = guard({ added });
      if (refused) return { error: refused };
      for (const rec of built) put(rec);
      touched();
      deps.broadcast({ type: 'diff', tabId: deps.tabId, diff: { added } });
      return { ok: built.map((rec) => rec.id) };
    },
    clearBoard: () => {
      if (deps.broken) return { error: 'tab_broken' };
      reset({});
      touched();
      const snapshot = emptySnapshot();
      deps.broadcast({ type: 'snapshot', tabId: deps.tabId, snapshot, reason: 'clear' });
      return { ok: true };
    },
    replaceBoard: (snapshot) => {
      if (deps.broken) return { error: 'tab_broken' };
      const incoming = Object.values(snapshot.document.store)
        .reduce((sum, rec) => sum + sizeOf(rec), 0);
      if (incoming > BUDGET) return { error: 'tab_too_large' };
      reset(snapshot.document.store);
      touched();
      deps.broadcast({ type: 'snapshot', tabId: deps.tabId, snapshot, reason: 'import' });
      return { ok: true };
    },
    // Boot: sem broadcast (ainda não há conexões) e sem persistir de novo.
    restore: (snapshot, at) => {
      reset(snapshot.document.store);
      updatedAt = at ?? new Date().toISOString();
    },
  };
};

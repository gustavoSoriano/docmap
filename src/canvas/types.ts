// Tipos do canvas — lousa realtime (Quickdraw) com sync por diffs.
// O documento é um mapa plano de records imutáveis; toda mutação emite um
// diff { added, removed, updated } que trafega pelo WebSocket.

export interface BoardRecord {
  readonly id: string;
  readonly typeName: string;
  readonly [key: string]: unknown;
}

export interface BoardDiff {
  readonly added?: Readonly<Record<string, BoardRecord>>;
  readonly removed?: Readonly<Record<string, BoardRecord>>;
  readonly updated?: Readonly<
    Record<string, readonly [BoardRecord, BoardRecord]>
  >;
}

export interface BoardSnapshot {
  readonly document: {
    readonly store: Readonly<Record<string, BoardRecord>>;
  };
}

// ── Cliente → servidor ──

export type ClientMessage =
  | { readonly type: 'subscribe'; readonly tabId: string }
  | {
    readonly type: 'diff';
    readonly tabId: string;
    readonly diff: BoardDiff;
  }
  | {
    readonly type: 'presence';
    readonly shown: boolean;
    readonly input?: boolean;
  };

// ── Servidor → cliente ──

/** Por que o snapshot chegou: assinatura/ressincronia, limpeza ou import. */
export type SnapshotReason = 'sync' | 'clear' | 'import';

export interface TabSummary {
  readonly id: string;
  readonly title: string;
  readonly shapes: number;
  readonly updatedAt: string | null;
  readonly viewers: number;
  readonly broken: boolean;
}

export type CanvasErrorCode =
  | 'tab_not_found'
  | 'tab_mismatch'
  | 'tab_broken'
  | 'tab_too_large'
  | 'invalid_message'
  | 'invalid_diff';

export type ServerMessage =
  | {
    readonly type: 'snapshot';
    readonly tabId: string;
    readonly snapshot: BoardSnapshot;
    readonly reason: SnapshotReason;
  }
  | {
    readonly type: 'diff';
    readonly tabId: string;
    readonly diff: BoardDiff;
  }
  | { readonly type: 'peers'; readonly tabId: string; readonly count: number }
  | {
    readonly type: 'tabs';
    readonly tabs: readonly TabSummary[];
    readonly focusTabId: string;
  }
  | {
    readonly type: 'tab-removed';
    readonly tabId: string;
    readonly fallbackTabId: string;
  }
  | { readonly type: 'show'; readonly tabId: string; readonly title: string }
  | {
    readonly type: 'error';
    readonly code: CanvasErrorCode;
    readonly message: string;
    readonly tabId?: string;
  };

/** Eco da aba usada — vai em toda resposta JSON das rotas por aba. */
export interface TabEcho {
  readonly tab: { readonly id: string; readonly title: string };
  readonly resolvedBy: 'param' | 'focus';
  readonly focusTabId: string;
}

export interface SnapshotText {
  readonly id: string;
  readonly kind: 'text' | 'note' | 'label';
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export interface CanvasSnapshotResponse {
  readonly snapshot: BoardSnapshot;
  readonly texts: readonly SnapshotText[];
  readonly shapes: number;
  readonly updatedAt: string | null;
}

export interface CanvasFrameResponse {
  readonly ok: boolean;
  readonly bytes: number;
  readonly updatedAt: string;
}

export interface CanvasShapesResponse {
  readonly ok: boolean;
  readonly ids: readonly string[];
  readonly count: number;
}

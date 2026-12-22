// Foco do usuário no canvas — derivação pura a partir da presença.
//   1. Entre as telas com a lousa visível, vale a de input mais recente
//      (foco, clique, tecla ou troca de aba).
//   2. Nenhuma tela mostrando: vale o último foco salvo (source 'last').
//   3. `ambiguous`: duas ou mais telas visíveis em abas diferentes com input
//      nos últimos 30 s — a IA deve perguntar qual.

export const AMBIGUOUS_WINDOW_MS = 30_000;

export interface PresenceView {
  readonly tabId: string | null;
  readonly shown: boolean;
  readonly lastInputAt: number;
}

export interface Focus {
  readonly tabId: string;
  readonly shown: boolean;
  readonly since: string | null;
  readonly source: 'screen' | 'last';
  readonly screens: readonly { readonly tabId: string; readonly shown: boolean }[];
  readonly ambiguous: boolean;
}

const iso = (ms: number): string | null =>
  ms > 0 ? new Date(ms).toISOString() : null;

export const deriveFocus = (
  presences: readonly PresenceView[],
  lastFocused: string,
  now: number,
): Focus => {
  const screens = presences
    .filter((p): p is PresenceView & { tabId: string } => p.tabId !== null)
    .map((p) => ({ tabId: p.tabId, shown: p.shown, lastInputAt: p.lastInputAt }));
  const visible = screens.filter((s) => s.shown);
  const top = visible.reduce<(typeof visible)[number] | null>(
    (best, s) => !best || s.lastInputAt > best.lastInputAt ? s : best,
    null,
  );
  const recent = visible.filter((s) =>
    now - s.lastInputAt <= AMBIGUOUS_WINDOW_MS
  );
  const ambiguous = new Set(recent.map((s) => s.tabId)).size >= 2;
  const list = screens.map((s) => ({ tabId: s.tabId, shown: s.shown }));
  if (!top) {
    return {
      tabId: lastFocused,
      shown: false,
      since: null,
      source: 'last',
      screens: list,
      ambiguous: false,
    };
  }
  return {
    tabId: top.tabId,
    shown: true,
    since: iso(top.lastInputAt),
    source: 'screen',
    screens: list,
    ambiguous,
  };
};

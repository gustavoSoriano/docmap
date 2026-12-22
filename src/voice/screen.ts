// O que estava na tela quando o usuário falou (função pura). Viaja junto com
// o áudio da fala no header X-Voice-Screen (JSON em encodeURIComponent, para
// aceitar títulos com acento), no mesmo padrão do X-Voice-Playback. Resolve
// a corrida "olha o canvas" + troca de aba enquanto a IA ainda processa.

import { isTabId } from '../canvas/tab-path.ts';

export type VoiceScreen = {
  /** Modo do app (canvas, notes, …). */
  readonly mode: string;
  /** Aba do blueprint aberta na tela (mesmo fora do modo canvas). */
  readonly canvasTab: { readonly id: string; readonly title: string } | null;
};

const MODE_RE = /^[a-z][a-z0-9-]{0,39}$/;
const MAX_TITLE = 60;

const parseTab = (v: unknown): VoiceScreen['canvasTab'] => {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'object' || Array.isArray(v)) {
    throw new Error('canvasTab deve ser um objeto');
  }
  const o = v as Record<string, unknown>;
  if (!isTabId(o.id)) throw new Error('canvasTab.id inválido');
  if (typeof o.title !== 'string' || o.title.length > MAX_TITLE) {
    throw new Error(`canvasTab.title deve ter até ${MAX_TITLE} caracteres`);
  }
  return { id: o.id, title: o.title };
};

/** Header ausente = null. Inválido = erro (a rota responde 400 com o motivo). */
export const parseVoiceScreen = (raw: string | null): VoiceScreen | null => {
  if (!raw) return null;
  const v: unknown = JSON.parse(decodeURIComponent(raw));
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw new Error('X-Voice-Screen deve ser um objeto JSON');
  }
  const o = v as Record<string, unknown>;
  if (typeof o.mode !== 'string' || !MODE_RE.test(o.mode)) {
    throw new Error('mode inválido');
  }
  return { mode: o.mode, canvasTab: parseTab(o.canvasTab) };
};

// Validação pura do "o que observar" da fonte (watch + watchNote).

import { DEFAULT_WATCH, LIMITS, WATCH_PRESETS } from './limits.ts';
import type { WatchPreset } from './types.ts';
import { optionalText } from './validate-common.ts';

const isPreset = (v: unknown): v is WatchPreset =>
  typeof v === 'string' && (WATCH_PRESETS as readonly string[]).includes(v);

// Ausente = default (só conteúdo). Presente = lista não vazia de presets.
export const watchOf = (
  v: unknown,
  problems: string[],
): readonly WatchPreset[] => {
  if (v === undefined || v === null) return DEFAULT_WATCH;
  if (!Array.isArray(v) || v.length === 0) {
    problems.push(
      `watch deve ser uma lista com ao menos 1 de: ${WATCH_PRESETS.join(', ')}`,
    );
    return DEFAULT_WATCH;
  }
  const bad = v.filter((item) => !isPreset(item));
  if (bad.length) {
    problems.push(
      `watch tem valor desconhecido (${bad.map(String).join(', ')}); use: ${
        WATCH_PRESETS.join(', ')
      }`,
    );
    return DEFAULT_WATCH;
  }
  // Ordem canônica e sem repetir.
  return WATCH_PRESETS.filter((p) => v.includes(p));
};

export const watchNoteOf = (v: unknown, problems: string[]): string =>
  optionalText(v, LIMITS.watchNote, 'watchNote', problems);

// Leitura de fonte antiga (sem o campo): aplica o default.
export const watchOrDefault = (
  watch: readonly WatchPreset[] | undefined,
): readonly WatchPreset[] => watch?.length ? watch : DEFAULT_WATCH;

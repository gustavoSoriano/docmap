// Tetos do módulo. Pensados para o valor do tema caber folgado no limite de
// ~64 KiB por chave do KV (texto pode ocupar 2 bytes por caractere).

export const LIMITS = {
  title: 200,
  description: 2000,
  tags: 20,
  tag: 60,
  guardrails: 30,
  guardrail: 800,
  sourcesPerTopic: 50,
  sourceTitle: 200,
  url: 2000,
  // "Conversa curta": duas frases curtas cabem folgadas em 280 caracteres.
  summary: 280,
  error: 500,
  watchNote: 500,
  verdict: 140,
  comment: 2000,
  reviewEntries: 50,
  raw: 1024 * 1024, // 1 MiB (vai para arquivo, não para o KV)
  payloadBytes: 1024 * 1024 + 64 * 1024,
  listDefault: 500,
  listMax: 2000,
  contextPerSource: 20,
  contextChanges: 200,
} as const;

// Janela em que uma fonte com registro novo aparece como "mudou".
export const CHANGED_WINDOW_MS = 24 * 60 * 60 * 1000;

export const SOURCE_KINDS = [
  'slack',
  'jira',
  'doc',
  'sheet',
  'grid',
  'outro',
] as const;

export const WATCH_PRESETS = [
  'conteudo',
  'comentarios',
  'anexos',
  'historico-de-versoes',
] as const;

// Fonte gravada antes do campo `watch` existir observa só o conteúdo.
export const DEFAULT_WATCH = ['conteudo'] as const;

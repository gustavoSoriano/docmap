// Lista de fontes nos prompts (puro). Na registradora, cada fonte diz o que
// observar (o que não está listado NÃO se registra) e dicas por tipo.

import type { PromptRole } from './defaults.ts';
import { viewSource } from './state.ts';
import type {
  Source,
  SourceKind,
  SourceState,
  SourceView,
  WatchPreset,
} from './types.ts';

export const KIND_LABEL: Readonly<Record<SourceKind, string>> = {
  slack: 'Slack',
  jira: 'Jira',
  doc: 'Google Docs',
  sheet: 'Google Sheets',
  grid: 'Grid',
  outro: 'Outro',
};

const STATE_LABEL: Readonly<Record<SourceState, string>> = {
  pending: 'nunca olhada',
  ok: 'ok',
  changed: 'mudou nas últimas 24 h',
  error: 'erro na última tentativa',
};

export const WATCH_LABEL: Readonly<Record<WatchPreset, string>> = {
  conteudo: 'conteúdo',
  comentarios: 'comentários',
  anexos: 'anexos',
  'historico-de-versoes': 'histórico de versões',
};

// Dicas NÃO vinculantes por tipo: como ler, nunca como escrever.
const KIND_HINT: Partial<Readonly<Record<SourceKind, string>>> = {
  grid:
    'dica (não vinculante): o Grid (plataforma de arquivos do MELI) se lê pela skill/engine do Grid (`grid-sharing:grid`), nunca por fetch de navegador; sempre só leitura.',
};

const recorderLines = (s: SourceView): string[] => [
  `  - observe SÓ: ${
    s.watch.map((w) => WATCH_LABEL[w]).join(', ')
  }. O que não está listado NÃO deve ser registrado.`,
  ...(s.watchNote ? [`  - nota do humano: ${s.watchNote}`] : []),
  ...(KIND_HINT[s.kind] ? [`  - ${KIND_HINT[s.kind]}`] : []),
];

export const sourcesBlock = (
  role: PromptRole,
  sources: readonly Source[],
  nowMs: number,
): string => {
  if (!sources.length) {
    return `## Fontes\n\n(nenhuma fonte cadastrada — pare e peça ao humano para cadastrar)\n`;
  }
  const rows = sources.map((raw) => {
    const s = viewSource(raw, nowMs);
    return [
      `- **${KIND_LABEL[s.kind]}** — ${s.title} — ${s.url}`,
      `  - sourceId: \`${s.id}\` · estado: ${STATE_LABEL[s.state]} · visto: ${
        s.lastSeenAt ?? 'nunca'
      }`,
      ...(role === 'recorder' ? recorderLines(s) : []),
    ].join('\n');
  });
  return `## Fontes\n\n${rows.join('\n')}\n`;
};

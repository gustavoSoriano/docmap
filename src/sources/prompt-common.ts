// Blocos compartilhados pelos dois prompts (registro e consumo). Puro.
// Base URL fixa como em src/monitors/prompt.ts.

import { guardrailsFor, LOCKED_GUARDRAILS } from './defaults.ts';
import type { PromptRole } from './defaults.ts';
import type { SourceTopic } from './types.ts';

export const UI = 'http://127.0.0.1:3333';
export const API = 'http://127.0.0.1:3334';
export const SKILL_URL = `${API}/skills/conversa-curta`;

export const conversaCurtaBlock = (role: PromptRole): string =>
  `## Passo 0 — padrão conversa curta (obrigatório, antes de tudo)

\`\`\`bash
curl -sS -w '\\nHTTP %{http_code}\\n' ${SKILL_URL}
\`\`\`

- Leia a skill e siga o padrão durante toda a sessão.
- Se a resposta NÃO terminar em \`HTTP 200\` (ex.: 404), vier vazia ou o curl
  falhar: **PARE**. Mostre ao humano, de forma visível, o comando, o status e a
  mensagem de erro literal. **NUNCA siga sem o padrão em silêncio.**
- ${
    role === 'recorder'
      ? 'Cada `summary` tem **no máximo duas frases curtas** (teto de 280 caracteres; acima disso o docmap recusa com 422).'
      : 'Fale com o humano em **até duas frases curtas** por ponto, sempre com o link que prova.'
  }
`;

export const topicBlock = (topic: SourceTopic): string =>
  `## Tema

- id do tema: \`${topic.id}\`
- UI humana: ${UI}/#source/${topic.id}
- tags: ${topic.tags.length ? topic.tags.join(', ') : '(nenhuma)'}

${topic.description || '(sem descrição)'}
`;

export const guardrailsBlock = (
  role: PromptRole,
  topic: SourceTopic,
): string => {
  const items = [
    ...LOCKED_GUARDRAILS[role].map((g) => `${g} (travado)`),
    ...guardrailsFor(role, topic.guardrails),
  ];
  if (!items.length) return '';
  return `## Guardrails (siga à risca)\n\n${
    items.map((g) => `- ${g}`).join('\n')
  }\n`;
};

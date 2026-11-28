// Papéis e guardrails padrão de todo tema novo.
//
// Cada tema tem DUAS IAs:
//   recorder (registro) → vigia as fontes e só grava fatos com link.
//   consumer (consumo)  → as sessões do tema: só leem o contexto e AVISAM o
//                         usuário de qualquer contradição.
// Guardrails continuam uma lista de textos (como nos monitores). O papel é
// marcado por prefixo: "consumo: ..." ou "registro: ...". Sem prefixo, vale
// para os dois.

export type PromptRole = 'recorder' | 'consumer';

export const PROMPT_ROLES: readonly PromptRole[] = ['recorder', 'consumer'];

export const ROLE_PREFIX: Readonly<Record<PromptRole, string>> = {
  recorder: 'registro:',
  consumer: 'consumo:',
};

// Travados: vêm do código, não do KV — a UI mostra, mas ninguém remove nem
// edita. O docmap não consegue IMPOR isso (quem impõe é a permissão dos
// conectores da IA); o prompt é a camada de orientação.
export const LOCKED_GUARDRAILS: Readonly<
  Record<PromptRole, readonly string[]>
> = {
  recorder: [
    'Somente leitura nas fontes: nunca escreve, comenta, reage, responde, edita, cria, move, transiciona, envia nem interage de qualquer forma com Slack, Jira, Confluence, Docs, Sheets, GitHub ou qualquer conector. A única escrita permitida é gravar registros e seen no próprio docmap pela API. Na dúvida, não executa a ação e avisa o humano.',
  ],
  consumer: [],
};

// Editáveis: entram no tema ao criar e podem ser removidos depois.
export const DEFAULT_GUARDRAILS: readonly string[] = [
  'consumo: Contradição entre fontes, entre um registro novo e um anterior, ou entre um registro e uma decisão humana: avise o usuário de forma explícita e visível, citando os links ou registros que provam. Nunca esconda nem resolva sozinho.',
  'consumo: Nunca infira sem evidência concreta. Sem link ou registro que prove, diga que não sabe em vez de deduzir.',
  'registro: Só registre fatos com link. Não julgue nem interprete impacto: grave o fato e use o campo attention só quando o próprio fato sustenta a marca (bloqueio, divergência, risco, pergunta). O aviso ao humano fica com as sessões de consumo.',
];

// Defaults primeiro, depois os do usuário, sem repetir.
export const withDefaultGuardrails = (
  guardrails: readonly string[],
): readonly string[] => [...new Set([...DEFAULT_GUARDRAILS, ...guardrails])];

const roleOf = (text: string): PromptRole | null => {
  const lower = text.toLowerCase();
  for (const role of PROMPT_ROLES) {
    if (lower.startsWith(ROLE_PREFIX[role])) return role;
  }
  return null;
};

// Guardrails editáveis que valem para um papel, já sem o prefixo.
export const guardrailsFor = (
  role: PromptRole,
  guardrails: readonly string[],
): readonly string[] =>
  guardrails
    .filter((g) => {
      const r = roleOf(g);
      return r === null || r === role;
    })
    .map((g) => {
      const r = roleOf(g);
      return r ? g.slice(ROLE_PREFIX[r].length).trim() : g;
    });

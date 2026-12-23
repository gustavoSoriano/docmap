// ════ Pacote de contexto — o que o agente precisa para não perder o fio ════
// Função pura: recebe tudo já carregado e devolve markdown curto. O briefing
// de cada bloco deixa de repetir playbook: guardrails e refs vêm daqui.

import type {
  AttentionItem,
  ResolvedRef,
  TrilhaDetail,
  TrilhaMemory,
  TrilhaNode,
} from './types.ts';
import type { RefNovelty } from './seen.ts';
import type { TrilhaEvent } from './events.ts';

export type GuardrailText = {
  readonly title: string;
  readonly content: string;
};

export type ContextInput = {
  readonly detail: TrilhaDetail;
  readonly guardrails: readonly GuardrailText[];
  readonly memory?: TrilhaMemory | null;
  readonly novelties?: readonly RefNovelty[];
  readonly pendingMemoryChanges?: readonly TrilhaEvent[];
  readonly node?: TrilhaNode;
  readonly api: string;
};

// A memória entra em todo prompt de bloco: acima disso trunca e aponta o GET.
const MEMORY_CONTEXT_MAX = 6000;

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text;

const shortWhen = (iso: string): string =>
  iso.replace('T', ' ').slice(0, 16);

const fetchHint = (r: ResolvedRef): string => {
  switch (r.kind) {
    case 'note':
      return `GET /notes/${r.targetId}`;
    case 'skill':
      return `GET /skills/${r.targetId}`;
    case 'macro':
      return `POST /macros/${r.targetId}/invoke`;
    case 'podcast':
      return `GET /podcasts/${r.targetId}`;
    case 'favorite':
      return r.extra?.url ?? `GET /favorites/${r.targetId}`;
    case 'source':
      return `GET /sources/topics/${r.targetId}/context?role=consumer`;
  }
};

const refLine = (r: ResolvedRef): string =>
  `- [${r.kind}] ${r.title} — ${fetchHint(r)}`;

const attentionLine = (a: AttentionItem): string =>
  `- ${a.kind}${a.nodeId ? ` (bloco ${a.nodeId.slice(0, 8)})` : ''}: ${
    clip(a.text, 160)
  }`;

const operating = (api: string, trilhaId: string): string[] => {
  const base = `${api}/trilhas/${trilhaId}`;
  return [
    '## Como operar',
    `- Contexto: GET ${base}/context?by=<seu-nome> (com by, devolve uma vez as novidades dos anexos que mudaram desde o último contexto seu)`,
    `- Assumir: POST ${base}/nodes/<id>/claim {"by":"<seu-nome>"}; heartbeat a cada ~2min em .../heartbeat`,
    `- Travou ou precisa de decisão: POST ${base}/signals {"kind":"blocker|warning|question|pending","text":"…","nodeId":"<id>","by":"<seu-nome>"}`,
    `- Entregar: PUT ${base}/nodes/<id> {"result":"…","status":"done","by":"<seu-nome>"} (briefing em details nunca se sobrescreve)`,
    `- Memória viva: leia GET ${base}/memory e revise com PUT ${base}/memory {"markdown":"…","by":"<seu-nome>"} ao concluir um bloco ou tomar decisão relevante (preserve o que continua válido; seja conciso)`,
    `- Próximo: GET ${base}/next?by=<seu-nome>`,
  ];
};

const nodeSection = (input: ContextInput, node: TrilhaNode): string[] => {
  const { detail } = input;
  const byId = new Map(detail.nodes.map((n) => [n.id, n]));
  const deps = detail.edges.filter((e) => e.toNodeId === node.id)
    .map((e) => byId.get(e.fromNodeId)).filter((n): n is TrilhaNode => !!n);
  const refs = detail.refs.filter((r) => r.nodeId === node.id);
  const signals = detail.attention.filter((a) => a.nodeId === node.id);
  const lines = [`## Seu bloco: ${node.title} (id: ${node.id})`];
  if (node.group) lines.push(`Grupo: ${node.group}`);
  lines.push(`Status: ${node.status}`);
  if (node.details.trim()) lines.push('', '### Briefing', node.details.trim());
  if (node.doneCriteria.length) {
    lines.push('', '### Critérios de pronto');
    for (const c of node.doneCriteria) {
      lines.push(`- [${c.done ? 'x' : ' '}] ${c.text}`);
    }
  }
  if (deps.length) {
    lines.push('', '### Resultado das dependências');
    for (const d of deps) {
      lines.push(
        `- ${d.title}: ${clip(d.result.trim() || '(sem relatório)', 400)}`,
      );
    }
  }
  if (refs.length) {
    lines.push('', '### Referências do bloco', ...refs.map(refLine));
  }
  if (signals.length) {
    lines.push('', '### Sinais abertos', ...signals.map(attentionLine));
  }
  return lines;
};

const overview = (detail: TrilhaDetail): string[] => {
  const h = detail.health;
  const lines = [
    '## Estado',
    `${h.done}/${h.total} prontos · ${h.doing} fazendo · ${h.blocked} bloqueados · ${h.readyForAi} prontos para agente`,
  ];
  if (detail.attention.length) {
    lines.push(
      '',
      '### Atenção',
      ...detail.attention.slice(0, 12).map(attentionLine),
    );
  }
  return lines;
};

export const buildContextPack = (input: ContextInput): string => {
  const { detail, guardrails, node, api } = input;
  const { trilha } = detail;
  const lines = [
    `# Trilha: ${trilha.title} (id: ${trilha.id})`,
    '',
    '## Objetivo',
    trilha.objective,
  ];
  if (trilha.description.trim()) {
    lines.push('', '## Contexto', trilha.description.trim());
  }
  if (trilha.tags.length) lines.push('', `Tags: ${trilha.tags.join(', ')}`);
  if (input.novelties?.length) {
    lines.push('', '## Novidades em anexos (desde o último contexto deste agente)');
    for (const n of input.novelties) {
      const label = n.kind === 'new'
        ? 'novo anexo'
        : n.kind === 'removed'
        ? 'removido do acervo'
        : `atualizado${
          n.ref.updatedAt ? ` em ${shortWhen(n.ref.updatedAt)}` : ''
        }`;
      const title = n.kind === 'removed'
        ? `(removido · id ${n.ref.targetId.slice(0, 8)})`
        : n.ref.title;
      const hint = n.kind === 'removed' ? '' : ` (${fetchHint(n.ref)})`;
      lines.push(`- [${n.ref.kind}] ${title} — ${label}${hint}`);
    }
  }
  const memory = input.memory?.markdown.trim() ?? '';
  if (memory) {
    lines.push('', '## Memória da trilha (documento vivo)');
    if (memory.length > MEMORY_CONTEXT_MAX) {
      lines.push(clip(memory, MEMORY_CONTEXT_MAX));
      lines.push(
        '',
        `(memória truncada; texto completo em GET ${input.api}/trilhas/${trilha.id}/memory)`,
      );
    } else {
      lines.push(memory);
    }
  }
  const pending = input.pendingMemoryChanges ?? [];
  if (pending.length) {
    lines.push('', '## Mudanças desde a última memória (registre na memória)');
    for (const e of pending.slice(-12)) {
      const who = e.by ? ` por ${e.by}` : '';
      lines.push(
        `- ${shortWhen(e.createdAt)} — ${
          e.nodeTitle || 'Bloco'
        }: ${e.detail || 'status alterado'}${who}`,
      );
    }
    if (pending.length > 12) {
      lines.push(`- (+${pending.length - 12} mudanças anteriores)`);
    }
    lines.push(
      `Revise a memória viva: GET ${input.api}/trilhas/${trilha.id}/memory e PUT ${input.api}/trilhas/${trilha.id}/memory {"markdown":"…","by":"<seu-nome>"}.`,
    );
  }
  if (guardrails.length) {
    lines.push('', '## Guardrails (obrigatórios)');
    for (const g of guardrails) {
      lines.push(`### ${g.title}`, clip(g.content.trim(), 1500));
    }
  }
  lines.push('', ...(node ? nodeSection(input, node) : overview(detail)));
  const shared = detail.refs.filter((r) => !r.nodeId && r.role !== 'guardrail');
  if (shared.length) {
    lines.push('', '## Arsenal da trilha', ...shared.map(refLine));
  }
  lines.push('', ...operating(api, trilha.id));
  return lines.join('\n');
};

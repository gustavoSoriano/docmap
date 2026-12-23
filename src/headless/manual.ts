// ════ Headless API — manual para agentes externos ════
// Fonte canônica das instruções que Claude Code, Codex, opencode e outros
// agentes usam para operar o docmap pela API local sem depender da UI.
export const HEADLESS_MANUAL_VERSION = '13.11.0';

export type HeadlessManualRole = 'orchestrator' | 'executor' | 'reviewer';

export type HeadlessManualFeature = {
  readonly id: string;
  readonly title: string;
  readonly heading: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly roles?: readonly HeadlessManualRole[];
};

export const HEADLESS_ROLES: readonly HeadlessManualRole[] = [
  'orchestrator',
  'executor',
  'reviewer',
];

export type HeadlessManualOptions = {
  readonly features?: readonly string[];
  readonly role?: string | null;
};

export const HEADLESS_FEATURES: readonly HeadlessManualFeature[] = [
  {
    id: 'tags',
    title: 'Vocabulário de tags',
    heading: 'Vocabulário de tags',
    summary:
      'Cadastro central de tags: listar, criar (com consentimento humano) e regras de uso.',
    tags: ['tags', 'vocabulary', 'graph'],
  },
  {
    id: 'graph',
    title: 'Grafo de conhecimento',
    heading: 'Grafo de conhecimento',
    summary: 'Grafo read-only de entidades conectadas por tags/tema.',
    tags: ['graph', 'knowledge-base', 'tags'],
  },
  {
    id: 'notes',
    title: 'Notas',
    heading: 'Notas (knowledge base global)',
    summary: 'CRUD de notas globais em markdown.',
    tags: ['notes', 'knowledge-base'],
  },
  {
    id: 'skills',
    title: 'Skills de usuario',
    heading: 'Skills',
    summary: 'CRUD parcial de skills salvas pelo usuario no KV.',
    tags: ['skills', 'user-content'],
  },
  {
    id: 'macros',
    title: 'Macros',
    heading: 'Macros',
    summary:
      'Macros bash/deno organizadas em collections e com composição entre macros.',
    tags: ['macros', 'automation'],
  },
  {
    id: 'agentchats',
    title: 'Chats entre agentes',
    heading: 'Chats — conversa realtime entre agentes',
    summary: 'Salas de chat com inbox bloqueante para agentes se organizarem.',
    tags: ['agentchats', 'agents', 'chat', 'realtime'],
  },
  {
    id: 'monitors',
    title: 'Monitores',
    heading: 'Monitores — vigias autônomos com orçamento e timeline',
    summary:
      'Relógio + ledger: long-poll entrega runs, guardrails e orçamento barram loops; a IA traz as fontes.',
    tags: ['monitors', 'automation', 'agents', 'scheduling', 'guardrails'],
  },
  {
    id: 'sources',
    title: 'Fontes',
    heading: 'Fontes — temas vigiados por uma IA, lidos por todas as sessões',
    summary:
      'Ledger de fontes por tema: a IA registradora grava registros (fatos com link, só-acrescentar, por dia), o humano dá parecer, as sessões leem um contexto compacto.',
    tags: ['sources', 'agents', 'ledger', 'context', 'realtime'],
  },
  {
    id: 'tasks',
    title: 'Tasks',
    heading: 'Tasks — Kanban global',
    summary: 'Kanban global com todo, in-progress, review e done.',
    tags: ['tasks', 'kanban'],
  },
  {
    id: 'trilhas',
    title: 'Trilhas',
    heading: 'Trilhas — objetivo visual editável (humano + IA)',
    summary:
      'Harness compartilhado: blocos, sinais, guardrails, arsenal e contexto para IA.',
    tags: ['trilhas', 'visual', 'dag', 'harness'],
  },
  {
    id: 'podcasts',
    title: 'Podcasts',
    heading:
      'Podcasts — áudio gerado por IA (2+ vozes) + slides visuais opcionais',
    summary: 'Geracao assincrona de podcasts com audio e slides sincronizados.',
    tags: ['podcasts', 'audio', 'slides'],
  },
  {
    id: 'mocks',
    title: 'Mocks',
    heading: 'Mocks — Servidor HTTP em :3335',
    summary: 'Servidor local de mocks HTTP com scripts JS e banco in-memory.',
    tags: ['mocks', 'http'],
  },
  {
    id: 'favorites',
    title: 'Favoritos',
    heading: 'Favoritos',
    summary: 'CRUD e busca de favoritos por tipo, categoria, tags e acesso.',
    tags: ['favorites', 'links'],
  },
  {
    id: 'canvas',
    title: 'Canvas',
    heading: 'Canvas (Blueprint) — lousa realtime local',
    summary:
      'Lousa realtime local com abas: descubra a aba em foco (GET /canvas/tabs), fixe ?tab= e desenhe; tudo persiste.',
    tags: ['canvas', 'blueprint', 'realtime', 'whiteboard'],
  },
  {
    id: 'debug',
    title: 'Debug Audit',
    heading: 'Debug Audit — log efemero para agentes',
    summary:
      'Buffer efemero de debug para agentes instrumentarem execucoes; aceita logs sem Origin/check de origem.',
    tags: ['debug', 'audit'],
  },
];

export const headlessManualMarkdown = (): string =>
  `# docmap — Headless API para agentes

Base URL: \`http://127.0.0.1:3334\`
Formato: JSON. App precisa estar rodando.

Use \`GET /headless/capabilities\` para descobrir as funcionalidades
disponiveis. Use \`GET /headless/manual?feature=<id>\` para buscar instrucoes
focadas e \`GET /headless/manual?feature=notes\` para
protocolos especificos.


> **Tags = tema (vocabulário gerenciado).** Só vale tag que JÁ existe no
> cadastro — consulte \`GET /tags\` antes de gravar; tag inexistente vira
> \`422 unknown_tags\`. Tag nova exige consentimento do humano + \`POST /tags\`.
> Detalhes: \`GET /headless/manual?feature=tags\`.

> **Instrução especial — podcasts com slides:** quando o usuário pedir para
> gerar um podcast "com slides", "com apresentação visual", "com slides
> sincronizados" ou qualquer variação, você DEVE enviar \`"withSlides": true\`
> no body do \`POST /podcasts\`. Sem esse campo, o docmap gera apenas o áudio.

---

## Vocabulário de tags

As tags são o eixo semântico do docmap (o grafo liga entidades do mesmo tema).
Elas viraram cadastro gerenciado: a UI só oferece tags existentes e a IA só
pode usar tags do vocabulário.

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/tags\` | Vocabulário completo: \`{ id, name, description, origin, createdAt, updatedAt, uses: { total, byKind } }\`. \`?q=texto\` filtra por rótulo/id/descrição |
| GET | \`/tags/:id\` | Uma tag (id = slug) com contagem de uso |
| POST | \`/tags\` | Cria \`{ name, description? }\` → 201. \`409\` se o slug já existe |

Regras (valem para notes, tasks, skills, macros, podcasts, favorites, trilhas,
monitors, agentchats, mocks e sources/topics):

- \`tags?: string[]\` (opcional). Normalização: minúsculas, sem acento, slug
  ("Machine Learning" → \`machine-learning\`). Máx 20 tags por registro,
  60 caracteres por tag — estourar devolve \`422 invalid_tags\`.
- Gravar registro com tag fora do vocabulário devolve
  \`422 { error: "unknown_tags", problems, suggestions, hint }\` — \`suggestions\`
  traz tags parecidas. Confira \`GET /tags\` antes de gravar; não faça retry
  em loop.
- **Tag nova só com consentimento do humano.** Se nenhuma tag existente serve,
  explique e pergunte ("posso criar a tag X?"). Com o sim:
  \`POST /tags { "name": "X", "description": "para que serve" }\` e então use
  a tag no registro. Sem o sim, use a tag existente mais próxima ou fique sem
  tags (tags são opcionais).
- Tags criadas pela AI API ficam com \`origin: "ia"\` e aparecem marcadas na
  gestão humana.

## Grafo de conhecimento

- \`GET /graph\` — grafo das entidades do docmap (notas, tasks,
  trilhas, macros, podcasts, favoritos, skills, mocks, chats) conectadas por TEMA.
  Read-only; reflete o estado atual do KV. Teto padrão \`?limit=500\` (máx 500) de NÓS,
  contando entidades + tags; o que ficar de fora ache via \`?q=\`.
  - Query: \`?q=texto\` (filtra label/tag antes do teto), \`?kind=note,task\`
    (só esses tipos), \`?limit=N\`.
  - \`nodes\`: \`{ id, label, kind, tags? }\` — \`id\` = \`"<tipo>:<uuid>"\` (entidade) ou
    \`"tag:<slug>"\` (tag). \`kind\` = \`note|task|trilha|macro|podcast|favorite|skill|mock|agentchat|tag\`.
  - \`links\`: \`{ source, target, kind }\` — \`kind\` = \`tagged\` (entidade→tag) ou
    \`reference\` (task→nota via \`noteId\`).
  - Meta: \`{ total, limit, truncated }\` — \`total\` = entidades após filtro (sem tags);
    \`truncated=true\` = use \`?q=\` para achar o resto.
  - Cada tag é um NÓ próprio: entidades do mesmo tema ligam-se à mesma tag. Por
    isso vale usar tags consistentes — são o que conecta o grafo.

## Notas (knowledge base global)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/notes\` | Lista (id, title, tags, category, preview) |
| GET | \`/notes/:id\` | Nota completa com \`content\` em markdown |
| POST | \`/notes\` | Cria \`{ title, content, tags?, category?, supersededBy?, obsoleteReason? }\` |
| PUT | \`/notes/:id\` | Edita (parciais; supersededBy marca obsoleta, clearSuperseded:true reverte) |
| DELETE | \`/notes/:id\` | Remove (+ apaga imagens anexadas) |
| GET | \`/search?q=termo\` | Busca full-text nas notas |

Categoria: id (slug) de uma categoria cadastrada — \`general\`, \`estudos\`, etc.
String vazia ('') = nota sem categoria. Omitir ou enviar vazio não força
mais \`general\`.

> **Protocolo de categoria — siga nesta ordem:** antes de criar ou editar
> nota com \`category\`, liste \`GET /categories?q=<tema>\` e reaproveite uma
> existente. Só crie via \`POST /categories { name, description }\` se nenhuma
> servir — com \`description\` preenchida para a próxima IA entender o
> propósito. Enviar texto livre em \`POST /notes\` ainda funciona (a API
> converte para o slug), mas cria a categoria com descrição vazia — evite.
> Complete descrições ausentes via \`PUT /categories/:id\`.

### Categorias de notas

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/categories\` | Lista com contagem \`notes\`; aceita \`?q=<texto>\` e \`?limit=<n>\` (default 200, máx 500, total no header \`X-Total-Count\`) |
| GET | \`/categories/:id\` | Categoria + contagem \`notes\` |
| POST | \`/categories\` | Cria \`{ name, description? }\` (409 se o slug existir) |
| PUT | \`/categories/:id\` | Edita \`{ name?, description? }\` (id imutável) |
| DELETE | \`/categories/:id\` | Remove (notas vinculadas ficam sem categoria; vale p/ \`general\`) |

### Imagens nas notas (UI :3333)

Imagens ficam no filesystem (\`<dataDir>/notes/<noteId>/\`), nunca em base64
no KV. O \`content\` guarda só \`![](/notes/:id/attachments/<arquivo>)\`.

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | \`/notes/:id/attachments\` | Upload raw \`image/png|jpeg|gif|webp\` (máx 5MB) ou JSON \`{ filePath }\` (print copiado como referência) → \`{ filename, url, markdown }\` |
| GET | \`/notes/:id/attachments/:file\` | Serve a imagem |

---

## Skills

### Collections

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/skills/collections\` | Lista collections de skills |
| GET | \`/skills/collections/:id\` | Collection + suas skills |
| POST | \`/skills/collections\` | Cria \`{ name }\` |
| PUT | \`/skills/collections/:id\` | Renomeia \`{ name }\` |

### Skills

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/skills\` | Lista (id, name, title, description, tags); aceite \`?collectionId=<id>\` para filtrar |
| GET | \`/skills/:nameOrId\` | Skill completa com \`content\` em markdown |
| POST | \`/skills\` | Cria \`{ name?, title, description?, content, tags?, collectionId? }\` |
| PUT | \`/skills/:nameOrId\` | Edita campos parciais; use \`collectionId: null\` para remover da collection |

\`name\` é o slug legível (ex: \`analyze-pr\`). Acesse por nome ou UUID.
\`collectionId: null\` remove uma skill da collection atual.

---

## Macros

### Collections

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/macros/collections\` | Lista collections de macros |
| GET | \`/macros/collections/:id\` | Collection + suas macros |
| POST | \`/macros/collections\` | Cria \`{ name }\` |
| PUT | \`/macros/collections/:id\` | Renomeia \`{ name }\` |
| DELETE | \`/macros/collections/:id\` | Remove a collection e preserva suas macros sem collection |
| DELETE | \`/macros/collections/:id/clear\` | Zera macros, mantém a collection |

### Macros e execução

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/macros\` | Lista macros; aceite \`?collectionId=<id>\` para filtrar |
| GET | \`/macros/:idOrName\` | Macro completa por UUID ou slug \`name\` |
| POST | \`/macros\` | Cria \`{ name, title, description?, script, inputLabel?, tags?, collectionId?, lifecycle? }\` |
| PUT | \`/macros/:id\` | Edita (campos parciais) |
| DELETE | \`/macros/:id\` | Remove uma macro |
| POST | \`/macros/:idOrName/run\` | Executa com output SSE em tempo real |
| POST | \`/macros/:idOrName/invoke\` | Executa aguardando o fim; ideal para composição |

O \`interpreter\` (\`bash\` ou \`deno\`) é detectado automaticamente pelo shebang.
O \`name\` é um slug global e único, para que chamadas entre collections sejam
determinísticas. \`collectionId: null\` remove uma macro da collection atual.

\`inputLabel?: string\` declara que a macro aceita um único parâmetro textual.
Na UI, o Docmap abre uma modal antes da execução usando esse label. Na API,
\`POST /macros/:idOrName/run\` e \`POST /macros/:idOrName/invoke\` aceitam
\`{ "input": "valor" }\` em JSON ou o valor puro em \`text/plain\`. O valor é
sempre entregue como texto: \`DOCMAP_INPUT\` no ambiente e primeiro argumento do
processo (\`$1\` no Bash, \`Deno.args[0]\` no Deno). A macro converte para
número, booleano ou outro formato quando precisar.

Toda macro pode executar outra por UUID ou slug:

\`\`\`bash
#!/bin/bash
set -e
run_macro "preparar-dados"
run_macro "preparar-dados" "docmap"
\`\`\`

\`\`\`ts
#!/usr/bin/env -S deno run --allow-all
await runMacro('preparar-dados')
await runMacro('preparar-dados', 'docmap')
\`\`\`

\`run_macro\` (Bash) retorna status diferente de zero e \`runMacro\` (Deno)
lança \`Error\` quando a macro não existe, é bloqueada ou termina com falha.
Chamadas circulares (A → B → A) também são rejeitadas. Para integrações sem os
helpers, \`POST /macros/:idOrName/invoke\` retorna \`404\` com
\`{ "error": "macro_not_found" }\` quando a referência não existe, \`422\`
quando o script termina com erro e \`200\` quando conclui com sucesso.

## Chats — conversa realtime entre agentes

Salas independentes. Agentes entram com nome único e conversam
entre si e com o usuário. O usuário dita o objetivo; os agentes se organizam.

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/agentchats\` | Lista salas |
| POST | \`/agentchats\` | Cria \`{ title?, objective?, tags? }\` |
| GET | \`/agentchats/:id\` | Sala + mensagens + participantes |
| PUT | \`/agentchats/:id\` | Edita título, objetivo, status |
| DELETE | \`/agentchats/:id\` | Remove sala e histórico |
| GET | \`/agentchats/:id/prompt\` | Prompt markdown copiável |
| POST | \`/agentchats/:id/join\` | Entra \`{ name, tool?, provider?, model? }\` |
| POST | \`/agentchats/:id/leave\` | Sai \`{ sessionId }\` |
| POST | \`/agentchats/:id/heartbeat\` | Renova presença |
| POST | \`/agentchats/:id/messages\` | Envia \`{ sessionId?, body, to?, authorName? }\` |
| GET | \`/agentchats/:id/messages?afterSeq=&limit=\` | Histórico paginado |
| GET | \`/agentchats/:id/inbox?sessionId=&afterSeq=&wait=600\` | Inbox bloqueante |
| GET | \`/agentchats/events\` | SSE para a UI |

Loop do agente: join → leitura total (afterSeq=0) → apresentação →
coordenação com wait=60 (PROIBIDO executar antes do acordo) → claim
"ASSUMO: <tarefa>" → execução com heartbeat → repetir inbox.
Use "to" para dirigir pergunta a outro agente. Claim mais antigo vence;
não duplique tarefa assumida. Responda o usuário sempre que ele falar.
Durante a execução, poste progresso a cada marco ou ~5 min; nunca suma
até os 100%. Pergunta do usuário tem prioridade sobre o trabalho.
O chat é o ÚNICO canal: nunca pergunte na janela local da ferramenta;
toda dúvida, decisão ou pedido vai no chat (com "to" se for dirigida).
Mensagens seguem hyperfocus por padrão (estrutura para leitura com TDAH):
ponto-chave primeiro, frases curtas, listas para 3+ itens, negrito nos
termos-chave; código e erros vão normais, sem formatação especial.
Entrada e saída geram mensagem de sistema visível na UI.
Tags seguem o padrão do grafo e ligam chats a notas e tasks.

---

## Tasks — Kanban global

Colunas fixas: \`todo\` (A Fazer) · \`in-progress\` (Em Andamento) · \`review\` (Revisão) · \`done\` (Concluído).  
Ordem dentro da coluna = prioridade (menor \`order\` = mais prioritário).

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/tasks\` | Lista todas as tasks |
| GET | \`/tasks/:id\` | Task completa + \`deepLink\` |
| POST | \`/tasks\` | Cria \`{ title, description?, status?, dueDate?, noteId?, tags?, checklist? }\` |
| PUT | \`/tasks/:id\` | Edita campos (parcial). \`dueDate: null\` e \`noteId: null\` removem o campo |
| DELETE | \`/tasks/:id\` | Remove |
| PUT | \`/tasks/reorder\` | Reordena coluna: \`{ status, ids: string[] }\` |

**Campos:**
- \`title\` (string, obrigatório)
- \`description\` (markdown, opcional)
- \`status\`: \`"todo"\` | \`"in-progress"\` | \`"review"\` | \`"done"\`
- \`order\` (número, definido automaticamente na criação)
- \`dueDate\` (YYYY-MM-DD, opcional)
- \`noteId\` (UUID de uma nota vinculada, opcional)
- \`tags\` (array de strings, opcional) — tema/assunto da task
- \`checklist\` (array de \`{ id?, text, done? }\`, opcional) — itens de verificação

**Deep link**: \`GET /tasks/:id\` retorna \`{ deepLink: "http://127.0.0.1:3333/#task/<id>" }\`.

---

## Trilhas — objetivo visual editável (humano + IA)

Uma trilha é um objetivo com contexto + blocos (nós) com detalhes + setas de
dependência (DAG). Humano e IA leem e editam os mesmos nós. Paralelismo é
liberado: só o que tem seta precisa esperar.

Status da trilha: \`draft | running | done | cancelled\`.
Status do nó: \`todo | doing | done | blocked\`.
Responsável: \`assignee: { kind: "human" | "ai", label }\`.
Critérios de pronto: \`doneCriteria: [{ id, text, done }]\` por bloco —
\`done\` exige \`result\` não vazio quando há critérios (400 senão). Na escrita
aceita string curta (vira \`{ text, done: false }\`); marque feito com
\`{ id, text, done: true }\` (preserve o \`id\`).
Bloqueio: \`blockedReason\` diz o que falta (fila "aguardando humano").

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/trilhas\` | Lista com \`nodeCount\` + \`deepLink\` |
| POST | \`/trilhas\` | Cria \`{ title, objective, description?, tags?, guardrails?: string[] }\` |
| GET | \`/trilhas/:id\` | Trilha + \`nodes\` + \`edges\` + \`stickies\` + \`refs\` + \`signals\` + \`attention\` + \`health\` |
| PUT | \`/trilhas/:id\` | Edita (parcial, inclui \`status\` e \`guardrails?: string[]\` — regras próprias, 1 por linha na UI) |
| DELETE | \`/trilhas/:id\` | Remove trilha + nós + arestas + stickers + eventos + memória |
| GET | \`/trilhas/:id/next?by=<nome>\` | Próximo bloco acionável (todo + deps done); com \`by\`, já reserva; quando há mudanças de status da IA sem registro na memória, inclui \`memoryPending\` (aviso, não bloqueia); 404 \`no_work\` se vazio |
| GET | \`/trilhas/:id/events?limit=100\` | Log append-only (criações, status, claims, setas) |
| GET | \`/trilhas/:id/nodes\` | Lista nós da trilha |
| POST | \`/trilhas/:id/nodes\` | Cria \`{ title, details?, result?, doneCriteria?, blockedReason?, status?, assignee?, group?, position?, dependsOn? }\` |
| GET | \`/trilhas/:id/nodes/:nodeId\` | Nó avulso (para a IA executar só ele) |
| PUT | \`/trilhas/:id/nodes/:nodeId\` | Edita nó; aceita \`by\` e \`expectedUpdatedAt\` (409 em conflito/trava alheia) |
| DELETE | \`/trilhas/:id/nodes/:nodeId\` | Remove nó + arestas ligadas |
| GET | \`/trilhas/:id/edges\` | Lista arestas |
| POST | \`/trilhas/:id/edges\` | Cria \`{ fromNodeId, toNodeId }\` (409 se formar ciclo) |
| DELETE | \`/trilhas/:id/edges/:edgeId\` | Remove aresta |
| POST | \`/trilhas/:id/nodes/:nodeId/claim\` | Reserva \`{ by, force? }\` (409 se outro dono; \`force\` toma trava obsoleta) |
| POST | \`/trilhas/:id/nodes/:nodeId/heartbeat\` | Sinal de vida \`{ by }\` (não toca \`updatedAt\`) |
| POST | \`/trilhas/:id/nodes/:nodeId/release\` | Libera a trava (válvula de escape manual) |
| GET | \`/trilhas/:id/stickies\` | Lista stickers da trilha |
| POST | \`/trilhas/:id/stickies\` | Cria sticker \`{ text, color?: yellow\\|pink\\|green\\|blue, position? }\` |
| GET | \`/trilhas/:id/stickies/:stickyId\` | Sticker avulso |
| PUT | \`/trilhas/:id/stickies/:stickyId\` | Edita sticker (texto, cor, posição) |
| DELETE | \`/trilhas/:id/stickies/:stickyId\` | Remove sticker |
| GET | \`/trilhas/:id/context[?node=<id>][&by=<nome>][&format=json]\` | **Pacote de contexto** em markdown: objetivo, contexto, memória viva, novidades dos anexos (com \`by\`), mudanças desde a última memória, guardrails, estado, bloco (briefing, critérios, resultado das dependências, refs, sinais) e como operar |
| GET | \`/trilhas/:id/memory\` | **Memória viva** da trilha: \`{ markdown, updatedAt, updatedBy }\` |
| PUT | \`/trilhas/:id/memory\` | Substitui o markdown da memória: \`{ markdown, by? }\` (máx 20000 chars; revise e preserve o que segue válido) |
| GET | \`/trilhas/:id/signals\` | Lista sinais (abertos e resolvidos) |
| POST | \`/trilhas/:id/signals\` | Abre sinal \`{ kind: blocker\\|warning\\|question\\|pending, text, nodeId?, by? }\` |
| PUT | \`/trilhas/:id/signals/:signalId\` | Resolve \`{ resolution?, by? }\` ou reabre \`{ status: "open" }\` |
| DELETE | \`/trilhas/:id/signals/:signalId\` | Remove sinal |
| GET | \`/trilhas/:id/refs\` | Referências a artefatos (com título resolvido; \`missing\` se o alvo sumiu) |
| POST | \`/trilhas/:id/refs\` | Anexa \`{ kind: note\\|skill\\|macro\\|podcast\\|favorite\\|source, targetId, role?: context\\|guardrail, nodeId? }\`; sem \`nodeId\` fixa na trilha inteira |
| DELETE | \`/trilhas/:id/refs/:refId\` | Remove referência |
| GET | \`/trilhas/:id/arsenal[?q=]\` | Sem \`q\`: só o que vale para a trilha (fixados + guardrails ativos por tag). Com \`q\`: busca no acervo todo, agrupada em \`guardrails\`, \`skills\`, \`macros\`, \`notes\`, \`podcasts\`, \`favorites\`, \`sources\` |
| POST | \`/trilhas/:id/layout\` | Reorganiza blocos por \`group\` e dependência (aceita \`{ heights }\` medidas pela UI) |
| POST | \`/trilhas/:id/macros/:macroRef/run\` | Executa macro \`{ input?, nodeId?, by? }\` e registra evento; devolve \`{ ok, code, output }\` |
| GET | \`/trilhas/:id/stream\` | SSE: evento \`change\` a cada mudança (a UI refaz o GET) |

Para delegar um nó a uma IA, copie o **ID do nó** e envie
\`GET /trilhas/:id/context?node=<id>\` — o pacote já traz guardrails,
briefing, critérios, resultado das dependências, referências e sinais.

### Harness: contexto, sinais e referências

A trilha é o quadro compartilhado entre humano e agentes. Comece SEMPRE por
\`GET /trilhas/:id/context\` (e \`?node=<id>\` para o seu bloco): ali estão os
**guardrails (obrigatórios)**, o estado e como operar. Não repita playbook no
\`details\`: anexe a skill/nota como referência.

- **Sinais** = canal de alerta. Travou? \`POST .../signals { kind: "blocker", text, nodeId, by }\`
  (o bloco vira \`blocked\` sozinho; resolver o último bloqueio o libera).
  Precisa de decisão do humano? \`kind: "question"\` ou \`"pending"\`. Risco sem
  trava? \`"warning"\`. Eles formam a fila **Atenção** que o humano acompanha.
- **Referências** = ponte para o acervo. \`POST .../refs\` anexa nota, skill,
  macro, podcast, favorito ou tema de Fontes (\`kind: source\`) a um bloco (ou fixa na trilha, sem \`nodeId\`).
  Macro anexada vira botão ▶ no bloco. \`role: "guardrail"\` em uma nota a
  torna regra inegociável. Notas com a tag \`i-guardrail\` que compartilham tag
  com a trilha entram sozinhas como guardrail.
- **Grupos**: \`group\` no bloco (ex.: nome da app) agrupa blocos em uma frente
  no mapa; depois de criar vários blocos chame \`POST .../layout\`.
- **Tags**: a tag da trilha liga ao acervo — notas \`i-guardrail\` com a mesma
  tag valem como guardrail sem fixar; o resto o humano busca no Arsenal. Use as
  duas tags \`[objetivo, i-item]\` nos artefatos.
- **Memória viva**: documento markdown único da trilha (estado atual, decisões,
  aprendizados, próximos passos), mantido pela IA e pelo humano. Leia em
  \`GET .../memory\` (ou no contexto) e revise com \`PUT .../memory { markdown, by }\`
  ao concluir um bloco ou tomar decisão relevante — preserve o que continua
  válido, registre substituições em vez de apagar, seja conciso. O último que
  salva vence (sem histórico de versões). Toda mudança de status de bloco feita
  pela IA (\`PUT .../nodes/:id\` com \`status\`, incluindo \`next\`) fica pendente
  de registro: o contexto mostra \`## Mudanças desde a última memória\` e o
  \`next\` devolve \`memoryPending\` (aviso; não bloqueia) até um \`PUT .../memory\`
  posterior. Mudanças feitas pela UI humana não entram nessa pendência.
- **Novidades em anexos**: consultar o contexto com \`&by=<seu-nome>\` devolve
  \`## Novidades em anexos\` listando refs cujo alvo (nota, skill, macro, podcast,
  favorito, tema de Fontes) mudou desde o último contexto recebido por aquele
  \`by\` — e marca como visto na hora (auto-ack: o próximo contexto seu não
  repete; outro \`by\` ainda vê). A primeira leitura de cada \`by\` é baseline.
  Sem \`by\`, não há diff de novidades. Anexos removidos aparecem como
  "removido do acervo".

### Loop de execução

Cada bloco tem dois textos com papéis distintos: \`details\` é o briefing
(o que fazer — escrito pelo humano ou pela IA ao criar o bloco) e \`result\`
é o relatório da entrega (o que foi feito). A IA **nunca sobrescreve**
\`details\`; o resultado vai em \`result\` via \`PUT\`.

Rotina por bloco: \`claim { by }\` → \`heartbeat\` a cada ~2min →
\`doing\` → executa → \`result\` + \`done\` (trava libera sozinha) →
\`GET /trilhas/:id/next?by=<nome>\` para o próximo. Sem \`by\`, o \`next\`
só espreita sem reservar. Travas sem sinal há 5+ min são obsoletas: o
\`next\` as reassume e \`claim\` com \`force: true\` as toma.

Concorrência otimista: \`PUT\` com \`expectedUpdatedAt\` volta 409 se o nó
mudou desde a leitura — recarregue e tente de novo. Vale contra colisão
acidental entre agentes (trava é por label, sem auth), não contra agente
malicioso. Se um dono travar ou morrer, qualquer humano libera pela UI
(botão Liberar) ou via \`POST .../release\`.

**Deep link**: \`GET /trilhas\` retorna \`{ deepLink: "http://127.0.0.1:3333/#trilha/<id>" }\`.

Stickers são notas soltas no mapa (post-it visual): têm texto, cor e posição,
mas **não** têm status, setas nem dono — nunca aparecem no \`next\` nem no DAG.

---

## Podcasts — áudio gerado por IA (2+ vozes) + slides visuais opcionais

Gera podcasts em áudio a partir de conteúdo de estudo. Sempre com **2+ personas**
com vozes distintas. A geração é **assíncrona**: o POST retorna 202 imediatamente
e o áudio fica pronto segundos/minutos depois (status \`generating\` → \`ready\`).

Opcionalmente, o podcast pode ter **slides visuais sincronizados com o áudio**
(CSS art puro, sem JavaScript). A UI troca os slides sozinha conforme o áudio toca.

### ⚡ Quick start — gerar podcast com slides

\`\`\`bash
curl -X POST http://127.0.0.1:3334/podcasts \\
  -H 'Content-Type: application/json' -d '{
    "title": "Buracos negros",
    "folder": "cosmos",
    "withSlides": true,
    "script": "<Slide title=\\"Introdução\\"><Ana>Olá!</Ana><Bruno>Vamos começar.</Bruno></Slide>"
  }'
# → 202 { "id": "...", "deepLink": "...", "status": "generating" }
# O docmap valida o roteiro, sincroniza os slides e sintetiza o áudio.
\`\`\`

> **ATENÇÃO:** \`withSlides: true\` é **obrigatório** para ter slides. Sem esse
> campo, o docmap gera apenas o áudio comum. O roteiro precisa conter blocos
> \`<Slide>…</Slide>\` e a palavra-chave do campo é
> exatamente \`withSlides\` (camelCase), não \`slides\`, não \`hasSlides\`.

Pré-requisitos na máquina: \`edge-tts\` (pip) e \`ffmpeg\` (brew install ffmpeg).

### Endpoints

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/podcasts/health\` | Verifica dependências (edge-tts, ffmpeg, ffprobe) |
| GET | \`/podcasts?q=&folder=\` | Lista previews (sem script) |
| GET | \`/podcasts/:id\` | Podcast completo com \`script\`, \`slideMap\` + \`deepLink\` |
| GET | \`/podcasts/:id/audio\` | Stream MP3 com suporte a Range |
| GET | \`/podcasts/:id/slides\` | Documento HTML único com todos os slides (se \`withSlides\`) |
| GET | \`/podcasts/voices\` | Vozes pt-BR disponíveis (id, gender, style) |
| GET | \`/podcasts/folders\` | Pastas derivadas dos podcasts existentes |
| POST | \`/podcasts\` | Gera podcast (assíncrono — retorna 202) |
| PUT | \`/podcasts/:id\` | Edita \`title\`, \`folder\` e/ou \`tags\` |
| DELETE | \`/podcasts/:id\` | Remove metadados + áudio + slides |

### POST /podcasts — body

- \`title\` (obrigatório)
- \`script\` (obrigatório): roteiro pronto com tags \`<Person1>…</Person1>\` → só sintetiza o áudio
- \`content\` (legado): rejeitado; a geração automática de roteiro foi removida
- \`voices\` (opcional): array de \`{ name, voice }\` — mínimo 2, vozes distintas.
  Omitido → o docmap sorteia 2 vozes. Use \`GET /podcasts/voices\` pra escolher.
- \`folder\` (opcional, default "geral")
- \`tags\` (opcional): array de temas/assuntos do podcast (eixo do grafo)
- \`withSlides\` (opcional, default \`false\`): se \`true\`, o docmap sincroniza
  slides visuais já enviados com o áudio. O script precisa conter blocos \`<Slide>\`
  (e opcionalmente
    manifesto \`<Slides>\` embutido) — senão o docmap falha gracioso sem slides
  - com \`script\` + \`slides[]\`: você envia tudo pronto, o docmap só sintetiza
- \`slides\` (opcional): array de slides prontos \`{ index, title, transition?, html, css }\`.
  Ignorado se \`withSlides\` for falso/ausente. Exige \`script\` com blocos \`<Slide>\`
  casando os mesmos índices (mapeamento de sincronização vem do script).
- Retorna **202** com \`{ id, deepLink, status: "generating" }\`

### Formato do roteiro (campo \`script\`)

**Sem slides (formato clássico):**

Use as tags \`<NomeDaPersona>…</NomeDaPersona>\`. Cada nome deve ter uma voz em \`voices\`.

**Com slides (\`withSlides: true\`):**

Cerque blocos de falas com \`<Slide title="…" transition="…">…</Slide>\`. Cada \`<Slide>\`
agrupa 1+ turnos relacionados ao mesmo tema visual. Nenhuma fala pode ficar de fora
de um \`<Slide>\`. O agente externo define a quebra — pode ter 1 slide para 1 turno
ou 1 slide para N turnos. A sincronização é automática: cada slide aparece quando o áudio chega
na primeira fala do bloco.

\`\`\`bash
curl -X POST http://127.0.0.1:3334/podcasts \\
  -H 'Content-Type: application/json' -d '{
    "title": "Buracos negros",
    "folder": "cosmos",
    "withSlides": true,
    "script": "<Slide title=\\"Introdução\\"><Ana>Hoje vamos falar de buracos negros.</Ana></Slide>"
  }'
# → 202 { "id": "...", "deepLink": "...", "status": "generating" }
# docmap usa os blocos <Slide> enviados e sintetiza o áudio.
\`\`\`

### Enviar roteiro pronto com slides (\`script\` + \`withSlides\`)

O script precisa ter \`<Slide>\` blocos cercando as falas. Pode opcionalmente trazer
um bloco \`<Slides>\` no fim com HTML/CSS de cada slide — se não vier, o docmap
escreve um manifesto vazio e o podcast fica pronto **sem** slides visuais (só roteiro).

\`\`\`bash
curl -X POST http://127.0.0.1:3334/podcasts \\
  -H 'Content-Type: application/json' -d '{
    "title": "Redes neurais — introdução",
    "folder": "IA",
    "withSlides": true,
    "voices": [
      { "name": "Ana", "voice": "pt-BR-FranciscaNeural" },
      { "name": "Bruno", "voice": "pt-BR-AntonioNeural" }
    ],
    "script": "<Slide title=\\"Introdução\\" transition=\\"fade-zoom\\">\\n  <Ana>Olá! Hoje vamos falar de redes neurais.</Ana>\\n  <Bruno>Boa! Começa explicando.</Bruno>\\n</Slide>\\n<Slide title=\\"O que são\\" transition=\\"slide-left\\">\\n  <Ana>São modelos inspirados no cérebro…</Ana>\\n</Slide>\\n<Slides>\\n  <Slide index=\\"1\\" title=\\"Introdução\\" transition=\\"fade-zoom\\">\\n    <HTML>...markup sem <html>/<body>...</HTML>\\n    <CSS>...CSS escopado por .slide-1...</CSS>\\n  </Slide>\\n  <Slide index=\\"2\\" title=\\"O que são\\" transition=\\"slide-left\\">\\n    <HTML>...</HTML><CSS>...</CSS>\\n  </Slide>\\n</Slides>"
  }'
\`\`\`

### Enviar slides prontos (\`script\` + \`slides[]\` + \`withSlides\`)

Quando você (ou outra LLM externa) já tem os slides HTML/CSS prontos, passe-os
como array. O script precisa dos \`<Slide>\` blocos para mapear sincronização,
mas o bloco \`<Slides>\` manifesto é ignorado — o que vale é \`slides[]\`.

\`\`\`bash
curl -X POST http://127.0.0.1:3334/podcasts \\
  -H 'Content-Type: application/json' -d '{
    "title": "...",
    "withSlides": true,
    "script": "<Slide title=\\"Intro\\">...</Slide><Slide title=\\"Meio\\">...</Slide>",
    "slides": [
      {
        "index": 1,
        "title": "Intro",
        "transition": "fade-zoom",
        "html": "<h1>Bem-vindos</h1>",
        "css": ".slide-1 { background: radial-gradient(...); } .slide-1 h1 { color: white; }"
      },
      {
        "index": 2,
        "title": "Meio",
        "html": "...",
        "css": "..."
      }
    ]
  }'
\`\`\`

### ❌ Erros comuns ao gerar slides

1. **Esquecer \`withSlides: true\`** — sem isso, o docmap nunca gera slides.
2. **Roteiro sem blocos \`<Slide>\`** — quando você envia \`script\` pronto, ele
   precisa cercar as falas com \`<Slide title="...">...</Slide>\`. Caso contrário
   não há mapeamento de sincronização.
3. **CSS sem escopo \`.slide-N\`** — o CSS de cada slide deve usar seletores
   como \`.slide-1 h1\`, \`.slide-2 .grid\`. CSS global vaza nos outros slides.
4. **Slides sem conteúdo visual** — o campo \`html\` vazio gera slide preto.
   A LLM precisa gerar markup + CSS art de verdade.

### Especificação dos slides prontos (campo \`slides[]\`)

Cada slide é um objeto:

| Campo | Tipo | Descrição |
|-------|------|-----------|
| \`index\` | number (1-based) | Casa com a ordem dos \`<Slide>\` no script |
| \`title\` | string | Acessibilidade + label na barra inferior |
| \`transition\` | string (opcional) | Dica semântica: \`fade-zoom\`, \`slide-left\`, \`flip\`, \`iris\`, etc. O efeito real vem do CSS que você escreve |
| \`html\` | string | Markup puro **sem** \`<html>/<body>/<head>\`. Sem \`<script>\`, sem \`<iframe>\`, sem \`<img>\` externa |
| \`css\` | string | CSS art puro, **escopado por \`.slide-N\`** (onde N é o índice). Animações de entrada via \`[data-state="entering"]\`, permanência via \`[data-state="active"]\`, saída via \`[data-state="leaving"]\` |

**Regras do CSS:**
- ESCOPO todo seletor com \`.slide-N\` (ex.: \`.slide-1 h1 { ... }\`)
- Sem JavaScript, sem \`@font-face\`, sem \`@import\`, sem URLs externas
- Use system fonts: \`system-ui\`, \`sans-serif\`, \`monospace\`, \`serif\`
- Animações via \`@keyframes\` + \`[data-state]\` selectors (o docmap aplica os atributos)
- O container do slide ocupa 100% do espaço disponível — preencha tudo

**Deep link**: \`GET /podcasts/:id\` retorna \`{ deepLink: "http://127.0.0.1:3333/#podcast/<id>" }\`.

---

## Mocks — Servidor HTTP em :3335

O docmap sobe um servidor de mocks em \`http://127.0.0.1:3335\`.
Cada mock tem um script JS executado a cada request. Os scripts recebem
\`ctx\` (request) e \`db\` (banco in-memory da collection) e devem retornar
\`{ status?, headers?, body? }\`.

### Protocolo para agentes — siga esta ordem

**Passo 1 — Descubra o estado atual (sempre, antes de criar qualquer coisa)**
\`\`\`bash
curl http://127.0.0.1:3334/mocks/collections  # collections existentes
curl http://127.0.0.1:3334/mocks              # todos os mocks existentes
\`\`\`

**Passo 2 — Crie a collection se não existir**
\`\`\`bash
curl -X POST http://127.0.0.1:3334/mocks/collections \\
  -H 'Content-Type: application/json' -d '{"name":"Minha API"}'
# guarde o id retornado
\`\`\`

**Passo 3 — Crie os mocks**
Use \`db\` para mocks que precisam compartilhar estado (ex.: POST cria, GET lê).
Use dados hardcoded para mocks simples e estáticos.

**Passo 4 — Valide**
\`\`\`bash
curl http://127.0.0.1:3335/seu-path
\`\`\`

**Regras:**
- Nunca crie uma collection duplicada — verifique no passo 1
- Prefira \`group\` para organizar mocks do mesmo recurso (ex.: \`"group": "Users"\`)
- Scripts com lógica condicional (404, validação) são muito melhores que retornos estáticos
- Use \`db\` sempre que um mock precisar ler dados que outro escreveu

### Gerenciamento de Collections (via AI API :3334)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/mocks/collections\` | Lista collections |
| GET | \`/mocks/collections/:id\` | Collection + seus mocks |
| POST | \`/mocks/collections\` | Cria \`{ name }\` |
| PUT | \`/mocks/collections/:id\` | Renomeia \`{ name }\` |
| DELETE | \`/mocks/collections/:id\` | Remove collection + todos os mocks |
| DELETE | \`/mocks/collections/:id/clear\` | Zera mocks, mantém a collection |
| DELETE | \`/mocks/clear\` | Apaga **tudo** (todas collections + mocks) |

### Gerenciamento de Mocks (via AI API :3334)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/mocks\` | Lista todos (ou \`?collectionId=<id>\`) |
| GET | \`/mocks/:id\` | Mock completo |
| POST | \`/mocks\` | Cria (veja body abaixo) |
| PUT | \`/mocks/:id\` | Edita campos parciais |
| DELETE | \`/mocks/:id\` | Remove |

**POST /mocks — body:**
\`\`\`json
{
  "collectionId": "<uuid>",
  "method": "GET",
  "path": "/users/:id",
  "name": "Get user by ID",
  "group": "Users",
  "script": "return { status: 200, body: { id: ctx.params.id, name: 'Alice' } };"
}
\`\`\`

**Campos:** \`method\` (GET\\|POST\\|PUT\\|PATCH\\|DELETE\\|HEAD\\|OPTIONS), \`path\` (com params tipo \`/users/:id\`), \`name\` (opcional), \`group\` (opcional), \`script\` (corpo de função JS que recebe \`ctx\` e retorna a resposta).

**Validação de duplicidade:** dentro de uma mesma collection, não é permitido ter dois mocks com o mesmo \`method\` + \`path\`. \`POST /mocks\` e \`PUT /mocks/:id\` retornam \`409 Conflict\` se o endpoint já existir.

### Script do mock

O script recebe **dois argumentos**: \`ctx\` (request) e \`db\` (banco in-memory da collection).

**\`ctx\`**: \`{ method, path, params, query, headers, body }\`

**\`db\`** — store in-memory compartilhado por todos os mocks da mesma collection:
- \`db.set(key, value)\`, \`db.get(key)\`, \`db.delete(key)\`, \`db.has(key)\`
- \`db.list(prefix)\` — array de todos os valores cujas chaves começam com \`prefix\`
- \`db.keys(prefix)\`, \`db.clear()\`, \`db.size()\`

Exemplo — CRUD real entre mocks:
\`\`\`js
// POST /users — cria e persiste
const user = { id: String(db.size() + 1), ...ctx.body };
db.set('user:' + user.id, user);
return { status: 201, body: user };

// GET /users/:id — lê do db
const user = db.get('user:' + ctx.params.id);
if (!user) return { status: 404, body: { error: 'not_found' } };
return { status: 200, body: user };
\`\`\`

Suporta async/await.

---

## Favoritos

Tipos: \`site\` · \`slack\` · \`grid\` · \`dash\` · \`github\`.

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/favorites\` | Lista com busca e filtros (ver query params abaixo) |
| GET | \`/favorites/:id\` | Favorito completo |
| POST | \`/favorites\` | Cria \`{ type, title, url, category, tags?, note? }\` |
| PUT | \`/favorites/:id\` | Edita campos parciais |
| PUT | \`/favorites/:id/access\` | Registra acesso (incrementa \`accessCount\`) |
| DELETE | \`/favorites/:id\` | Remove |

**Query params de busca (\`GET /favorites\`):**

- \`q=<texto>\` — busca livre em \`title\`, \`url\`, \`note\`, \`category\` e \`tags\`
- \`type=<tipo>\` — filtra por tipo; pode repetir (\`type=site&type=github\`)
- \`category=<texto>\` — filtra por categoria (substring, case-insensitive)
- \`tag=<tag>\` — filtra por tag; pode repetir (\`tag=produto&tag=api\`) — exige todas as tags informadas
- \`sortBy=accessCount|createdAt|lastAccessed|title\` — ordenação (padrão: \`accessCount\`)
- \`order=asc|desc\` — direção (padrão: \`desc\`)

**Campos:**
- \`type\` (obrigatório): \`"site"\` | \`"slack"\` | \`"grid"\` | \`"dash"\` | \`"github"\`
- \`title\` (obrigatório)
- \`url\` (obrigatório)
- \`category\` (obrigatório)
- \`tags\` (array de strings, opcional)
- \`note\` (markdown/texto, opcional)
- \`accessCount\` (número, gerenciado automaticamente)
- \`lastAccessed\` (ISO string, atualizado via \`PUT /favorites/:id/access\`)

**Fluxos comuns:**

\`\`\`
# Buscar favoritos de produto
GET /favorites?category=produto&sortBy=accessCount&order=desc

# Buscar sites e dashboards sobre API
GET /favorites?q=api&type=site&type=dash

# Cadastrar novo favorito
POST /favorites { type: "site", title: "DocMap docs", url: "...", category: "docs", tags: ["produto"] }
\`\`\`


---

## Canvas (Blueprint) — lousa realtime local

Apelido: blueprint = canvas. Quando o usuário disser blueprint, use o canvas abaixo.

### Abas (leia antes de ler ou desenhar)

O blueprint tem ABAS: cada aba é uma lousa própria (um tema).

1. Descubra onde o usuário está: \`curl -s http://127.0.0.1:3334/canvas/tabs\`
   → \`focus.tabId\` é a aba que ele está vendo (\`shown:false\` = nenhuma tela
   aberta; é a última que ele viu). \`focus.ambiguous:true\` = duas telas em abas
   diferentes: pergunte qual.
2. FIXE a aba: guarde o \`tabId\` e mande \`?tab=<id>\` (leitura) ou \`"tab":"<id>"\`
   (POST /canvas/shapes) em TODA chamada da tarefa. Sem \`tab\`, o servidor usa a
   aba em foco NAQUELE instante: se o usuário trocar de aba no meio, você
   desenha na outra.
3. Confira o eco: toda resposta traz \`tab {id,title}\` e \`resolvedBy\`
   (\`param\` = você fixou; \`focus\` = veio do foco) e \`focusTabId\`. Se \`tab.id\`
   não for o que você fixou, pare e avise o usuário.
4. Outra aba de propósito: use o id dela (lista em GET /canvas/tabs); aba
   nova: \`POST /canvas/tabs {"title":"…"}\` e use o \`id\` devolvido.
5. \`frame.png\` só existe para abas que alguma tela está mostrando (ou mostrou);
   \`X-Canvas-Stale: 1\` = imagem mais velha que o conteúdo, prefira o
   \`/canvas/snapshot?tab=\` (texts).
6. Na ligação de voz, cada fala traz \`screen.canvasTab\`: a aba que estava na
   tela quando o usuário falou. Use esse id como \`tab\`.

Erros: 404 \`tab_not_found\` traz a lista de abas válidas; \`clear\` exige \`tab\`
(400 \`tab_required\`); 409 \`tab_broken\` = arquivo da aba ilegível (somente
leitura, preservado); 413 \`tab_too_large\` = a aba passaria de 20MB (crie outra).

\`\`\`bash
T=$(curl -s http://127.0.0.1:3334/canvas/tabs | jq -r .focus.tabId)
curl -s "http://127.0.0.1:3334/canvas/snapshot?tab=$T" | jq '{tab, texts}'
curl -s -X POST http://127.0.0.1:3334/canvas/shapes -H 'Content-Type: application/json' \\
  -d "{\\"tab\\":\\"$T\\",\\"shapes\\":[{\\"kind\\":\\"note\\",\\"text\\":\\"próximo passo\\"}]}"
\`\`\`

O docmap tem uma lousa infinita no próprio computador (o blueprint): você e a IA
desenham no mesmo board e as mudanças aparecem ao vivo via WebSocket.
O docmap **não é exposto na rede** — só aceita conexões do próprio PC.

Motor: Quickdraw vendored no app (MIT, zero dependencias, 100% offline na
LAN — nenhum CDN externo).

### Acesso

- **Navegador local**: \`http://127.0.0.1:3333/canvas\`
- **Rail do docmap**: botao "Blueprint" (antes "Canvas") na barra lateral (iframe da mesma pagina)

### Ferramentas (toolbar do board)

Caneta com pressao (caneta) / velocidade (mouse), marca-texto, formas
(retangulo, elipse, triangulo, diamante, hexagono, estrela) com traço reto
por padrão (o ondulado hand-drawn está no menu de estilo), setas com curva
arrastavel, linha, texto, sticky notes, imagens (colar/arrastar — vao
embutidas no documento; o botão de inserir por arquivo fica oculto),
laser pointer (efemero, nao salva), selecao
(mover/redimensionar/rotacionar/duplicar), pan + zoom (scroll/pinch),
palm rejection (com stylus, o dedo move a camera e a caneta desenha),
undo/redo por gesto, export PNG (menu ⋮ → "Export as PNG").
Tema claro/escuro casado com o docmap (papel, grid e seleção nos tokens da
UI; botão Tema no topo, acompanha a preferência salva).

O botão **+ Nota** adiciona um cartão vinculado a uma nota existente. O cartão
mostra uma prévia formatada do conteúdo; **Abrir** mostra o editor original.
Em notas longas, a roda do mouse ou o trackpad rola a prévia sob o cursor.
Selecionar o cartão permite movê-lo, redimensioná-lo ou trocar a nota vinculada.
Excluir o cartão não exclui a nota. A prévia consulta a nota original a cada
5 segundos e ao voltar à janela. O pacote JSON inclui as notas vinculadas e
suas imagens anexadas. A prévia é uma camada da interface e não aparece na
exportação PNG da lousa.

### Endpoints (AI API :3334; a UI :3333 também aceita)

Sem \`tab\`, as rotas por aba usam a aba em foco e ecoam qual foi.

| Metodo | Endpoint | Descricao |
|--------|----------|-----------|
| GET | \`/canvas/tabs\` | \`{ focus, tabs:[{id,title,shapes,updatedAt,viewers,broken,focused}] }\` |
| POST | \`/canvas/tabs\` | \`{title}\` → 201 \`{tab}\`; 409 \`title_taken\`/\`tab_limit\` (30); 422 \`invalid_title\` |
| PUT | \`/canvas/tabs/:id\` | \`{title}\` → renomeia |
| DELETE | \`/canvas/tabs/:id\` | Só a tela (403 na AI API); 409 \`last_tab\`; arquivo vai para a lixeira |
| POST | \`/canvas/tabs/:id/show\` | Pede às telas para abrir a aba (a tela mostra "Abrir"; não troca sozinha) |
| GET | \`/canvas/info?tab=\` | \`{ vendor, peers, shapes, updatedAt, hasFrame, stale, broken, tab, resolvedBy, focusTabId }\` |
| GET | \`/canvas/snapshot?tab=\` | Documento + textos extraídos (leitura precisa p/ IA) |
| GET | \`/canvas/frame.png?tab=\` | PNG atual da aba (visão p/ IA) |
| POST | \`/canvas/shapes\` | \`{tab?, shapes}\` — IA desenha na aba |
| POST | \`/canvas/clear?tab=\` | Apaga a aba para quem a vê (\`tab\` obrigatório) |
| GET | \`/canvas/export?tab=\` ou \`?all=1\` | Pacote JSON v1 (uma aba) ou v2 (todas) |
| POST | \`/canvas/export?tab=\` ou \`?all=1\` | Grava em \`~/Downloads/docmap-blueprint-<aba>-<data>.json\` (ou \`-todas-\`) |
| POST | \`/canvas/import?mode=new\` | Body = pacote; cria aba(s) nova(s) (padrão) |
| POST | \`/canvas/import?mode=replace&tab=\` | Substitui UMA aba (só pacote de uma aba) |
| POST | \`/canvas/import-pick\` | Diálogo nativo de arquivo (só a tela) |
| GET | \`/canvas\` · \`/canvas/ws\` | Página e WebSocket (só a UI :3333) |
| POST | \`/canvas/frame?tab=\` | A tela envia o frame da aba (só a UI :3333) |

### Protocolo WS \`/canvas/ws[?tab=<id>]\` (UI :3333)

Cada conexão (uma por tela) assina UMA aba; \`?tab=\` assina já no open (sem
ele, vale o último foco). Trocar de aba usa o mesmo socket.

**Cliente → servidor:**

- \`{ "type": "subscribe", "tabId": "<id>" }\` — troca de aba
- \`{ "type": "diff", "tabId": "<id>", "diff": {...} }\` — edições locais; se o
  \`tabId\` não for o assinado, volta \`error tab_mismatch\` + snapshot novo
- \`{ "type": "presence", "shown": bool, "input"?: bool }\` — lousa visível e input

**Servidor → cliente:**

- \`{ "type": "snapshot", "tabId", "snapshot", "reason": "sync|clear|import" }\`
- \`{ "type": "diff", "tabId", "diff" }\` — só para quem assina a aba
- \`{ "type": "peers", "tabId", "count" }\`
- \`{ "type": "tabs", "tabs": [...], "focusTabId" }\` — todas as telas (selo de atividade)
- \`{ "type": "tab-removed", "tabId", "fallbackTabId" }\` · \`{ "type": "show", "tabId", "title" }\`
- \`{ "type": "error", "code", "message" }\` — mensagem recusada (nunca some calada)

Regras: diffs remotos nao poluem o undo local; conflito resolve por
last-writer-wins por record; diffs sao validados (forma + ate 5MB) e o
servidor recusa o que faria a aba passar de 20MB antes de aceitar.

### Foco (qual aba o usuário está vendo)

Derivado da presença, nunca gravado como verdade: entre as telas com a lousa
visível vale a de input mais recente (foco, clique, tecla, troca de aba). Se
nenhuma tela mostra o canvas, vale o último foco salvo (\`source:"last"\`,
\`shown:false\`). \`screens\` lista as telas; \`ambiguous:true\` quando duas telas
visíveis em abas diferentes tiveram input nos últimos 30 s. Cada janela fica
na sua aba.

### IA vendo a aba (visão + dados)

- \`GET /canvas/frame.png?tab=\` — **os olhos**: PNG da aba, downscaled p/
  ~1568px. Headers \`X-Canvas-Tab\`, \`X-Canvas-Tab-Title\` (URL-encoded),
  \`X-Canvas-Stale: 0|1\`, \`X-Canvas-Updated-At\`, \`X-Canvas-Shapes\`. 404
  \`no_frame_yet\` se nenhuma tela mostrou a aba ainda (ou ela está vazia).
- \`GET /canvas/snapshot?tab=\` — **a precisão**: \`{ snapshot, texts, shapes,
  updatedAt, tab, resolvedBy, focusTabId }\`, \`texts\` = \`[{ id, kind, text, x, y }]\`
  com \`kind\` em \`text|note|label\`.

As telas exportam a aba que estão vendo (debounce ~3s) via
\`POST /canvas/frame?tab=\` (PNG, max 8MB). Limpar ou substituir a aba descarta
o frame dela.

  ### IA desenhando — \`POST /canvas/shapes\` (na aba)

  Aplica na hora na aba e difunde a quem a vê (a página oferece
  **Desfazer** ao detectar os shapes). Fluxo sugerido: fixe a aba, consulte
  \`GET /canvas/frame.png?tab=\` e/ou \`/canvas/snapshot?tab=\` para escolher
  coordenadas livres, depois poste.

  Body \`{ tab?, shapes: [...] }\` (max 50 por request; \`tab\` no body ou em
  \`?tab=\`, não os dois diferentes). Kinds:

| Kind | Campos | Efeito |
|------|--------|--------|
| \`text\` | \`text*\`, \`x?\`, \`y?\`, \`color?\`, \`size?\` (\`s/m/l/xl\`), \`font?\` | Texto digitado |
| \`note\` | \`text*\`, \`x?\`, \`y?\`, \`color?\`, \`font?\` | Sticky note |
| \`geo\` | \`geo?\` (\`rectangle/ellipse/triangle/diamond/hexagon/star\`), \`label?\`, \`w?\`, \`h?\`, \`x?\`, \`y?\`, \`color?\`, \`size?\`, \`fill?\`, \`font?\`, \`dash?\`, \`url?\` | Forma (default 220×140, traço reto); \`url\` = link http(s) aberto no navegador ao clicar no selo |
| \`arrow\`/\`line\` | \`x2*\`, \`y2*\`, \`x1?\`, \`y1?\`, \`bend?\`, \`color?\`, \`size?\` | Seta/linha por endpoints |

- Cores: \`black/grey/light-violet/violet/blue/light-blue/yellow/orange/green/light-green/light-red/red\`
  (default \`black\`); fontes: \`draw/sans/serif/mono\` (default \`draw\`, traço à mão).
- Traço (\`dash\` em geo): \`solid/dashed/dotted/draw\` (default \`solid\`,
  reto). Use \`draw\` só quando quiser o ondulado hand-drawn de propósito.
- \`x/y\` omitidos → empilha abaixo do conteúdo existente (cursor automático).
  Coordenadas em px do board; textos até 500 chars, labels até 200.
- Resposta \`{ ok: true, ids, count, tab, resolvedBy, focusTabId }\` com os ids
  gerados (\`shape:ai-…\`).

\`\`\`bash
# Fluxograma mínimo: duas caixas + seta (posicionamento automático)
curl -X POST http://127.0.0.1:3334/canvas/shapes \\
  -H "Content-Type: application/json" \\
  -d '{"tab":"main","shapes":[
    {"kind":"geo","geo":"rectangle","label":"coleta","color":"blue"},
    {"kind":"geo","geo":"ellipse","label":"pronto","color":"green"},
    {"kind":"text","text":"gerado pela IA","size":"s","color":"grey"}
  ]}'

# Setas precisam de endpoints (veja o snapshot para coordenadas livres)
curl -X POST "http://127.0.0.1:3334/canvas/shapes?tab=main" \\
  -H "Content-Type: application/json" \\
  -d '{"shapes":[{"kind":"arrow","x1":100,"y1":100,"x2":300,"y2":200,"color":"red"}]}'
\`\`\`

### Forma vinculada a macro (botão no canvas)

Uma forma \`geo\` pode ser vinculada a uma macro: o record ganha o campo
\`macroId\` (só o id; título e \`inputLabel\` vêm da macro) e a lousa mostra um
selo de executar no canto da forma. Na UI: selecione a forma → "Vincular
macro" no topo. Clicar no selo chama \`POST /macros/:id/run\`; macros com
\`inputLabel\` pedem o valor antes. O aviso final tem "Ver saída", que abre a
saída completa (stdout e stderr, com copiar); se a macro sair com código
diferente de 0, o painel abre sozinho. Se a macro
for apagada, o selo fica cinza ("não encontrada"). O vínculo persiste no
board e entra no desfazer. Hoje o vínculo é criado pela UI, não pelo
\`POST /canvas/shapes\`.

### Forma vinculada a link (abre no navegador)

Uma forma \`geo\` também pode ter um link: o record ganha o campo \`url\`
(http/https, sem espaços, até 2000 chars) e a lousa mostra um selo ↗ no canto
da forma (à esquerda do selo da macro, se houver os dois). Na UI: selecione a
forma → "Vincular link" no topo; endereço sem esquema vira \`https://\`. Clicar
no selo chama \`POST /system/open-url\` e abre no navegador padrão. Diferente
da macro, o link também pode ser criado pela IA: \`url\` no \`geo\` de
\`POST /canvas/shapes\` (valor inválido, como \`javascript:\`, retorna 400).

### Copiar e colar na lousa

Cmd/Ctrl + C/X/V funcionam na lousa e nos campos de texto dela. Copiar formas
põe o **texto** delas no clipboard do sistema (as formas inteiras, com estilo
e vínculos, ficam num clipboard interno e voltam ao colar no canvas). Colar
texto de fora cria uma forma de texto na posição do cursor.

### Abas persistidas (um arquivo por aba)

O servidor salva cada aba sozinho, com debounce curto, num arquivo próprio
em \`<dataDir>/canvas/\` (filesystem: pode passar de 64 KiB com imagens):

- \`board.json\` = aba \`main\` (o mesmo arquivo de antes das abas: nada migra);
- \`tabs/<tabId>.json\` = demais abas (\`tabId\` = \`main\` ou \`t-<8 hex>\`);
- \`tabs.json\` = índice (ordem, títulos, \`lastFocusedTabId\`);
- \`trash/<tabId>-<data>.json\` = aba excluída (nada se apaga de vez).

Restart restaura todas as abas. Arquivo de aba ilegível NUNCA vira lousa
vazia: a aba fica somente leitura (409 \`tab_broken\`) e o arquivo é
preservado. Arquivo em \`tabs/\` fora do índice volta como "Recuperada <id>".
Limite: 30 abas; 20MB por aba. O canvas não entra no \`/graph\` nem no backup
do sistema (use \`GET /canvas/export?all=1\` como cópia manual).

### Exportar e importar

- Uma aba: \`{ kind: 'docmap-blueprint', version: 1, exportedAt, tab: { title }, snapshot, macros, notes }\`.
- Todas: \`{ kind: 'docmap-blueprint', version: 2, exportedAt, tabs: [{ title, snapshot }], macros, notes }\`
  (macros e notas sem repetição; o app antigo recusa v2 com "versão não suportada").

Import \`mode=new\` (padrão) cria uma aba nova por item (título do pacote, ou
"Importada <data>"; título repetido ganha " 2"). \`mode=replace&tab=<id>\`
substitui uma aba para quem a vê (só pacote de uma aba). Aceita também o
legado \`docmap-canvas\` e um \`board.json\` cru (\`{ version: 1, snapshot }\`).
Macros: mesmo id → reaproveita; mesmo nome e script → reaproveita; senão
cria (\`deploy-importada\`) e remapeia o \`macroId\`. Notas existentes são
reaproveitadas sem sobrescrever alterações locais; as demais são criadas com
imagens remapeadas. Resposta: \`{ ok, mode, shapes, tabs:[{id,title,shapes}],
macrosCreated, macrosReused, notesCreated, notesReused }\`.

### Quick start

\`\`\`bash
# Abas e foco
curl -s http://127.0.0.1:3334/canvas/tabs

# Aba nova para um tema
curl -s -X POST http://127.0.0.1:3334/canvas/tabs -H 'Content-Type: application/json' -d '{"title":"Pagamentos"}'

# Ver a aba (visão): salva o PNG
curl -o board.png "http://127.0.0.1:3334/canvas/frame.png?tab=main"

# Ler textos da aba (dados)
curl -s "http://127.0.0.1:3334/canvas/snapshot?tab=main" | jq '{tab, texts}'

# Apagar uma aba inteira (exige tab)
curl -X POST "http://127.0.0.1:3334/canvas/clear?tab=main"
\`\`\`

### Rede

- A UI (\`:3333\`) binda em \`127.0.0.1\` por padrão (somente local).
- Sem override: não existe \`DOCMAP_HOST\`. Requisições com \`Host\` fora de
  loopback recebem 403.
- A AI API (\`:3334\`) continua exclusiva em \`127.0.0.1\` (loopback).

### Breaking change (v15)

O canvas ganhou abas. \`POST /canvas/clear\` sem \`tab\` passa a dar 400
\`tab_required\`; \`POST /canvas/import\` cria uma aba nova por padrão (o
comportamento antigo de substituir é \`mode=replace&tab=<id>\`); o WS manda
\`tabId\` em \`snapshot\`/\`diff\`/\`peers\` e espera \`tabId\` nos diffs; o canvas
responde também na AI API (:3334). Sem \`tab\`, leitura e \`shapes\` continuam
funcionando na aba em foco, com eco de qual foi usada.

### Breaking change (v13)

O canvas virou lousa única persistida: endpoints \`/canvas/proposals*\`,
\`/canvas/collections*\`, \`/canvas/drawings*\` e deep links \`#drawing/<id>\`
foram removidos, junto com o kind \`drawing\` no \`/graph\`. A IA desenha
sempre direto via \`POST /canvas/shapes\` e o servidor salva cada mudança
em \`<dataDir>/canvas/board.json\`. Desenhos e collections antigos são
purgados pela migração de schema v15 (conteúdo perdido, sem volta).

### Breaking change (v12)

O módulo de diagramas Mermaid foi removido (endpoints \`/diagrams*\`,
modo Diagramas na UI, deep links \`#diagram/<id>\`). Os diagramas foram
migrados para desenhos do canvas (collection "Estudos", tags preservadas).
No \`/graph\`, o kind \`diagram\` virou \`drawing\`; deep link agora é
\`#drawing/<id>\`. Chaves órfãs \`["diagrams", ...]\` são purgadas pela
migração de schema v10.

### Breaking change (v11)

Os endpoints de push de HTML (\`POST /canvas/push\`, \`/canvas/inspect\`,
\`/canvas/import-file\`) foram removidos — o canvas agora é lousa, nao
renderizador de HTML.

---

## Debug Audit — log efemero para agentes

Buffer in-memory (sem persistencia) para IA/agentes instrumentarem codigo e
inspecionarem dados arbitrarios. Tudo expira em 1 hora (TTL) e o buffer
global tem limite de 1000 entradas (ring buffer).

Importante: o DEBUG **nao exige Origin** e nao bloqueia curl/servicos sem
header — rode de qualquer processo local. Endpoint disponivel em duas
portas: :3334 (AI API) e :3333 (server da UI), mesma semantica.

### Endpoints (portas :3334 e :3333)

| Metodo | Endpoint | Descricao |
|--------|----------|-----------|
| POST | \`/debug\` | Envia um payload de debug (tamem \`/debug/api\` na :3333) |
| GET | \`/debug/:sessionId\` | Lista entradas da sessao (na UI: \`/debug/api/:sessionId\`) |

### POST /debug — body

\`\`\`json
{
  "sessionId": "agent-123",
  "payload": { "qualquer": "json" }
}
\`\`\`

Sem header \`Origin\`? Tambem funciona — nenhuma checagem bloqueia logs.

Dica: para renderizar com título/nível na timeline do Debug UI, marque o
payload com \`type\` (\`log\`, \`error\`, \`warning\`, \`decision\`, \`todo\`) e
\`title\`:

\`\`\`json
{
  "sessionId": "agent-123",
  "payload": {
    "type": "error",
    "title": "store rejeitou título vazio",
    "input": { "title": "" }
  }
}
\`\`\`

Opcionalmente, inclua \`link\` no nivel externo do body para ligar a entrada a
uma transicao. Esse metadado fica separado de \`payload\`, que continua sendo
JSON livre; a interface nunca interpreta campos do payload como vinculos.

\`\`\`json
{
  "sessionId": "agent-123",
  "payload": {
    "type": "info",
    "title": "registro persistido"
  },
  "link": {
    "traceId": "job-a1b2",
    "from": { "id": "worker.process", "label": "processarRegistro()" },
    "to": { "id": "storage.put", "label": "storage.put()" }
  }
}
\`\`\`

Use o mesmo \`traceId\` nas entradas da mesma operacao. Em cada entrada,
\`from\` e \`to\` descrevem a transicao daquele evento. O mapa desenha essas
ligacoes explicitas em azul. Quando a origem ou o destino forem desconhecidos,
omita \`link\`: a interface coloca a entrada na sequencia de chegada da sessao,
em tracejado laranja, sem afirmar relacao causal. Mantenha \`link\` fora de
\`payload\`; nao crie uma chave \`flow\` dentro do payload.

Resposta **201**:

\`\`\`json
{ "seq": 1, "ts": "HH:MM:SS.mmm" }
\`\`\`

- \`sessionId\`: escolhido pelo agente/IA.
- \`payload\`: qualquer JSON, sem validacao.
- \`link\` (opcional): metadado externo que conecta origem e destino sem alterar o payload.
- \`seq\`: numero crescente dentro da sessao; cada sessao comeca em \`1\`.
- \`ts\`: timestamp formatado como \`HH:MM:SS.mmm\`.

### GET /debug/:sessionId

Resposta: array de entradas ordenadas por \`seq\`:

\`\`\`json
[
  { "seq": 1, "ts": "14:32:10.042", "sessionId": "agent-123", "payload": { ... }, "link": { "traceId": "...", "from": { ... }, "to": { ... } } }
]
\`\`\`

### UI

Abra pelo app no botao **Debug** do rail lateral. A pagina mostra:

- contagem de sessoes e entradas;
- cards de sessao com copiar/excluir;
- timeline e mapa do caminho; cada cartao representa um log e mostra origem e
  destino. O mapa permite arrastar cartoes, navegar pelo fundo e ajustar o zoom;
  logs sem vinculo explicito aparecem conectados pela ordem da sessao;
- atualizacao automatica a cada 2 segundos.

## Monitores — vigias autônomos com orçamento e timeline

Um monitor é um objetivo que vence a cada N minutos. O docmap **não chama
LLM** e **não conhece suas fontes**: ele é o relógio + ledger. O agente
conectado faz long-poll e só gasta tokens quando um run é entregue.

### Ciclo do agente

1. **Inbox (long-poll)** — segura a conexão, não gasta token:
\`\`\`bash
curl -s "http://127.0.0.1:3334/monitors/inbox?agent=<seu-nome>&wait=600"
\`\`\`
- \`{ "due": false }\` = nada vencido; chame de novo imediatamente.
- \`{ "due": true, "run": ..., "prompt": ..., "remainingBudget": ... }\` =
  assuma o run e execute.
- \`meta.paused\`/\`halted\`/\`review\`/\`done\` > 0 ou \`evaluation.code\`:
  se o SEU monitor está parado, **pare e avise o humano**. Nunca chame
  \`/resume\` por conta própria.

2. **Assumir um monitor específico**:
\`\`\`bash
curl -s -X POST "http://127.0.0.1:3334/monitors/<id>/tick" \
  -H 'Content-Type: application/json' -d '{"agent":"<seu-nome>"}'
\`\`\`

3. **Heartbeat** a cada ~5 min (renova o lease):
\`\`\`bash
curl -s -X POST "http://127.0.0.1:3334/monitors/runs/<runId>/heartbeat" \
  -H 'Content-Type: application/json' -d '{"agent":"<seu-nome>"}'
\`\`\`

4. **Reportar sempre** (inclusive sem novidade):
\`\`\`bash
curl -s -X POST "http://127.0.0.1:3334/monitors/runs/<runId>/report" \
  -H 'Content-Type: application/json' -d '{
    "status": "no-change",
    "summary": "Nada novo desde o cursor.",
    "state": { "cursor": "<novo>", "memory": "<resumo curto>" },
    "criteria": [{ "index": 1, "done": true, "evidence": "..." }],
    "usage": { "tokensIn": 1200, "tokensOut": 300, "costUsd": 0.01 }
  }'
\`\`\`
- \`status\`: \`no-change\` | \`done\` | \`failed\`.
- \`report\`: markdown completo opcional (fica no filesystem, abre na timeline).
- \`state.cursor\`: evita reprocessar o que já viu.
- \`state.memory\`: resumo operacional para a próxima execução.
- \`usage\` é autodeclarado; o docmap usa para cortar o orçamento.
- Para \`done\`, envie \`criteria\` com **todos** os \`doneCriteria\` marcados (\`index\` 1-based ou \`text\` igual). O docmap responde **422** com \`missing\` se faltar algum.

5. **Concluir**: \`done\` exige \`evidence\` e todos os critérios marcados. Com
\`requireDoneApproval\` ligado (padrão: desligado), o monitor vai para \`review\` e o humano
decide em \`POST /monitors/<id>/decide\` com
\`{"decision":"accept|reject"}\`.

### Endpoints

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/monitors\` | Lista monitores com status, próxima execução e uso do dia |
| POST | \`/monitors\` | Cria \`{ title, objective, intervalMinutes?, guardrails?, doneCriteria?, limits?, tags? }\` |
| GET | \`/monitors/:id\` | Monitor + \`runs\` |
| PUT | \`/monitors/:id\` | Edita campos parciais (inclusive limites) |
| DELETE | \`/monitors/:id\` | Remove monitor, runs e relatórios |
| GET | \`/monitors/inbox?agent=&wait=600\` | Long-poll: entrega o próximo run vencido |
| POST | \`/monitors/:id/tick\` | Assumir um monitor específico agora |
| POST | \`/monitors/:id/kick\` | Antecipa o próximo vencimento (humano) |
| POST | \`/monitors/:id/pause\` | Pausa \`{ reason? }\` |
| POST | \`/monitors/:id/resume\` | Retoma (só humano; 409 se prazo venceu) |
| POST | \`/monitors/:id/status\` | Troca manual \`{ status: active\\|paused\\|done }\` — **só UI :3333** (403 na :3334); reabre um monitor concluído por engano |
| POST | \`/monitors/:id/decide\` | Aceita/rejeita conclusão em review |
| GET | \`/monitors/:id/prompt\` | Prompt markdown copiável |
| GET | \`/monitors/:id/runs?limit=100\` | Timeline (mais recente primeiro) |
| GET | \`/monitors/runs/:runId\` | Run avulso |
| POST | \`/monitors/runs/:runId/heartbeat\` | Renova o lease |
| POST | \`/monitors/runs/:runId/report\` | Fecha o run com resultado e uso |
| GET | \`/monitors/runs/:runId/report\` | Relatório markdown salvo |

**UI humana**: \`GET /monitors\` retorna \`deepLink\`
\`http://127.0.0.1:3333/#monitor/<id>\`.

### Guardrails e paradas (aplicados pelo docmap)

- **Lease**: cada run tem validade (default 15 min). Sem heartbeat/report, vira
  \`expired\`, conta como falha e pode parar o monitor.
- **Teto diário** de runs, tokens e custo; ao estourar, bloqueia até a
  meia-noite local (auto-reabre).
- **Falhas seguidas** (default 5) → \`halted\`.
- **Execuções sem novidade** (default 6) → \`paused\`.
- **Prazo final** (default 7 dias) → \`halted\`.
- \`paused\`, \`halted\`, \`review\` e \`done\` **não entregam tick**. Só o humano
  retoma ou decide.

## Fontes — temas vigiados por uma IA, lidos por todas as sessões

Um **tema de fontes** junta as fontes de um assunto (threads do Slack, docs,
planilhas, Jira...) e o histórico do que mudou nelas. O docmap **não chama
LLM** e **não conhece as fontes**: é só o ledger. Cada tema tem **dois papéis**:

- **IA registradora** (monitor/agendador, headless): **somente leitura nas
  fontes** — nunca escreve, comenta, reage, edita, move nem envia nada nelas.
  Lê pelos próprios conectores e grava aqui só **fatos com link**. Não julga,
  não aponta contradição, não interpreta impacto.
- **IA consumidora** (as sessões de cada tema): só **lê** o contexto. É ela
  quem **avisa o humano de qualquer contradição**, citando os links; sem
  evidência concreta, diz que não sabe.
- **Humano**: dá **parecer** (veredito + comentário) sobre um ou mais
  registros, só pela UI (:3333). Na AI API (:3334) a escrita de parecer é
  **403**: nenhuma IA grava parecer. Para a consumidora, parecer vigente é
  decisão tomada; registro novo que o contradiga → avisar o humano.

Nomes: módulo **Fontes**; agrupamento = **tema**; mudança gravada pela IA =
**registro** (\`entry\`); review humana = **parecer** (\`review\`).

Prompts copiáveis: \`GET /sources/topics/:id/prompt?role=recorder\` (padrão) e
\`?role=consumer\`. Os dois mandam carregar a skill conversa-curta
(\`curl http://127.0.0.1:3334/skills/conversa-curta\`) e **parar com erro
visível** se ela não vier (404 etc.).

### Ciclo da IA registradora

1. Ler o contexto desde o último cursor (com o papel, para filtrar guardrails;
   para \`role=recorder\` o contexto vem SEM pareceres):
\`\`\`bash
curl -s "http://127.0.0.1:3334/sources/topics/<id>/context?role=recorder&since=<cursor>"
\`\`\`
2. Olhar cada fonte com os seus conectores (só leitura) e **só o que a fonte
   manda observar** (\`watch\`; o resto não se registra). Fonte \`grid\` se lê
   pela skill/engine do Grid (\`grid-sharing:grid\`), nunca por fetch de navegador.
3. Fato novo → registro (refUrl obrigatório, \`summary\` até 280 caracteres):
\`\`\`bash
curl -s -X POST "http://127.0.0.1:3334/sources/topics/<id>/entries" \\
  -H 'Content-Type: application/json' -d '{
    "sourceId": "<sourceId>",
    "summary": "Até duas frases curtas.",
    "refUrl": "https://link-direto-do-fato",
    "supersedes": "<entryId antigo, opcional>",
    "attention": "info",
    "raw": "(opcional) trecho bruto — vai para arquivo, não para o KV"
  }'
\`\`\`
- Sem \`refUrl\` http(s), \`summary\` acima do teto, \`sourceId\` inexistente ou
  \`supersedes\` inexistente/de outro tema/já obsoleto → **422** com \`problems\`.
- \`supersedes\` marca o antigo como \`obsolete\` + \`supersededBy\` no mesmo commit.
- \`attention\` (opcional, padrão \`info\`): \`info\` | \`open\` | \`question\` | \`risk\` |
  \`divergence\` | \`blocker\`. Marque só quando o próprio fato (com o link)
  sustenta a marca. \`reviewing\`, \`resolved\` e \`dismissed\` são do humano
  (UI); a IA enviando esses valores recebe **422**.
4. Nada mudou → \`POST /sources/topics/<id>/seen\` com \`{"sourceId":"..."}\`.
5. Falhou ao acessar → \`POST .../seen\` com \`{"sourceId":"...","error":"..."}\`.

### Leitura das sessões (consumidora)

- \`GET /sources/topics/:id/context?role=consumer\` → \`sources[].current\`
  (vigentes por fonte; cada registro com parecer traz \`reviews: [{id, verdict}]\`),
  \`reviews\` (pareceres vigentes), \`changes\` e \`reviewChanges\` (só com
  \`since\`), \`attention\` (registros vigentes que pedem atenção: \`blocker\`,
  \`divergence\`, \`risk\`, \`question\`, \`open\`, \`reviewing\`; avise o humano
  primeiro; ausente com \`role=recorder\`), \`totals\` e \`cursor\` (guarde para
  o próximo \`since\`).
- Recortes: \`?since=<iso>\`, \`?day=yyyy-mm-dd\`, \`?source=<sourceId>\`.
- \`role\`: \`recorder\` | \`consumer\` filtra \`topic.guardrails\` pelo papel (já sem
  o prefixo) e devolve só os travados daquele papel. **Sem \`role\`**: todos os
  guardrails como gravados (com prefixo) e todos os travados.
- Parâmetro inválido → 422 (nunca é ignorado em silêncio).

### Endpoints

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | \`/sources/topics\` | Lista temas com fontes (\`state\` derivado) e \`summary\` |
| POST | \`/sources/topics\` | Cria \`{ title, description?, tags?, guardrails?, defaultGuardrails? }\` |
| GET | \`/sources/topics/:id\` | Tema + \`sources[]\` + \`lockedGuardrails\` + \`deepLink\` |
| PUT | \`/sources/topics/:id\` | Edita campos parciais |
| DELETE | \`/sources/topics/:id\` | Remove tema, fontes, histórico e arquivos raw |
| POST | \`/sources/topics/:id/sources\` | Adiciona fonte \`{ kind, title, url, watch?, watchNote? }\` |
| PUT | \`/sources/topics/:id/sources/:sourceId\` | Edita fonte |
| DELETE | \`/sources/topics/:id/sources/:sourceId\` | Remove fonte (409 se tiver histórico) |
| POST | \`/sources/topics/:id/seen\` | "Olhei" \`{ sourceId, error? }\` (sem criar registro) |
| POST | \`/sources/topics/:id/entries\` | Grava registro (só-acrescentar) |
| GET | \`/sources/topics/:id/entries?day=&source=&since=&status=&limit=\` | Histórico (\`status\`: \`current\` padrão, \`obsolete\`, \`all\`) |
| GET | \`/sources/topics/:id/entries/:entryId\` | Registro avulso |
| GET | \`/sources/topics/:id/entries/:entryId/raw\` | Conteúdo bruto (text/plain) |
| PUT | \`/sources/topics/:id/entries/:entryId/attention\` | Status do registro \`{ attention }\` — **só UI :3333** (403 na :3334); o fato não muda, só o status |
| POST | \`/sources/topics/:id/reviews\` | Parecer \`{ entryIds[], verdict, comment?, supersedes? }\` — **só UI :3333** (403 na :3334) |
| GET | \`/sources/topics/:id/reviews?status=&since=\` | Pareceres (\`current\` padrão, \`obsolete\`, \`all\`) |
| GET | \`/sources/topics/:id/reviews/:reviewId\` | Parecer avulso |
| GET | \`/sources/topics/:id/context?role=&since=&day=&source=\` | Contexto compacto para sessões |
| GET | \`/sources/topics/:id/prompt?role=recorder\\|consumer\` | Prompt markdown copiável |
| GET | \`/sources/topics/:id/stream\` | SSE sem payload: \`event: change\` (refaça o GET) |
| GET | \`/sources/stream\` | SSE de qualquer tema |
| GET | \`/sources/defaults\` | Guardrails padrão/travados, \`kind\`s e tetos |

- \`kind\`: \`slack\` | \`jira\` | \`doc\` (Google Docs) | \`sheet\` (Google Sheets) |
  \`grid\` (arquivos do MELI) | \`outro\`; \`url\` http(s) obrigatória.
- \`watch\`: lista não vazia de \`conteudo\` | \`comentarios\` | \`anexos\` |
  \`historico-de-versoes\` (fonte antiga sem o campo = \`["conteudo"]\`);
  \`watchNote\`: texto livre até 500 caracteres (422 se passar).
- Parecer: \`entryIds\` com 1 a 50 registros existentes **do mesmo tema**,
  \`verdict\` até 140 e \`comment\` até 2000 caracteres; sem link obrigatório.
  Só-acrescentar: \`supersedes\` marca o parecer antigo como obsoleto. Parecer
  não edita nem apaga registro: só anota.
- \`state\` da fonte (derivado, nunca gravado): \`pending\` (nunca olhada),
  \`ok\`, \`changed\` (registro nas últimas 24 h), \`error\` (última olhada falhou).
- Guardrails são texto; prefixo \`registro:\` ou \`consumo:\` limita ao papel.
  Todo tema novo recebe os padrão (contradição → consumo); \`defaultGuardrails:
  false\` desliga. A regra de somente leitura do registrador é **travada** (vem
  do código, aparece em \`lockedGuardrails\`).
- Registro e parecer não se editam nem se apagam (PUT/DELETE → 405; na AI API,
  escrita de parecer → 403).
- Backup do sistema (\`/system/backup\`) inclui o conteúdo bruto em \`files\`.

**UI humana**: \`deepLink\` \`http://127.0.0.1:3333/#source/<id>\`.

---

`;

const INTRO_END = '\n---\n\n## ';

const normalize = (value: string): string => value.trim().toLowerCase();

const splitFeatureParam = (value: string | null): readonly string[] =>
  value?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];

const introMarkdown = (manual: string): string => {
  const end = manual.indexOf(INTRO_END);
  return end === -1 ? manual : manual.slice(0, end + '\n---\n'.length);
};

const sectionMarkdown = (
  manual: string,
  feature: HeadlessManualFeature,
): string => {
  const marker = `## ${feature.heading}`;
  const start = manual.indexOf(marker);
  if (start === -1) return '';
  const next = manual.indexOf('\n## ', start + marker.length);
  return manual.slice(start, next === -1 ? undefined : next).trim();
};

export const parseHeadlessManualOptions = (
  url: URL,
): HeadlessManualOptions => {
  const features = [
    ...url.searchParams.getAll('feature'),
    ...splitFeatureParam(url.searchParams.get('features')),
  ].flatMap((value) => splitFeatureParam(value));
  return {
    features,
    role: url.searchParams.get('role'),
  };
};

export const selectHeadlessFeatures = (
  options: HeadlessManualOptions = {},
): readonly HeadlessManualFeature[] => {
  const requested = new Set((options.features ?? []).map(normalize));
  const role = options.role ? normalize(options.role) : '';

  if (!requested.size && !role) return HEADLESS_FEATURES;

  return HEADLESS_FEATURES.filter((feature) => {
    const featureMatches = requested.has(feature.id) ||
      requested.has(normalize(feature.title)) ||
      requested.has(normalize(feature.heading));
    if (requested.size) return featureMatches;
    return feature.roles?.includes(role as HeadlessManualRole) ?? false;
  });
};

export const unknownHeadlessFeatures = (
  options: HeadlessManualOptions = {},
): readonly string[] => {
  const known = new Set(
    HEADLESS_FEATURES.flatMap((feature) => [
      feature.id,
      normalize(feature.title),
      normalize(feature.heading),
    ]),
  );
  return (options.features ?? [])
    .map(normalize)
    .filter((feature) => !known.has(feature));
};

export const renderHeadlessManual = (
  options: HeadlessManualOptions = {},
): string => {
  const manual = headlessManualMarkdown();
  const selected = selectHeadlessFeatures(options);
  const allSelected = selected.length === HEADLESS_FEATURES.length &&
    !options.role &&
    !(options.features?.length);
  if (allSelected) return manual;

  const chunks = [
    introMarkdown(manual),
    selected.map((feature) => sectionMarkdown(manual, feature)).filter(Boolean)
      .join('\n\n---\n\n'),
  ].filter(Boolean);

  return `${chunks.join('\n\n')}\n`;
};

export const headlessCapabilities = () => ({
  name: 'docmap-headless-api',
  version: HEADLESS_MANUAL_VERSION,
  baseUrl: 'http://127.0.0.1:3334',
  endpoints: {
    capabilities: '/headless/capabilities',
    bootstrap: '/headless/bootstrap',
    manual: '/headless/manual',
  },
  filters: {
    feature: HEADLESS_FEATURES.map((feature) => feature.id),
    role: HEADLESS_ROLES,
    format: ['markdown', 'json'],
  },
  features: HEADLESS_FEATURES.map((feature) => ({
    id: feature.id,
    title: feature.title,
    summary: feature.summary,
    tags: feature.tags,
    ...(feature.roles ? { roles: feature.roles } : {}),
    manualUrl: `/headless/manual?feature=${feature.id}`,
  })),
});

export const headlessManualDocument = (
  options: HeadlessManualOptions = {},
) => {
  const selected = selectHeadlessFeatures(options);
  return {
    ...headlessCapabilities(),
    selectedFeatures: selected.map((feature) => feature.id),
    role: options.role ?? null,
    markdown: renderHeadlessManual(options),
  };
};

export const headlessBootstrapMarkdown = (): string =>
  `# docmap — Headless API

Base URL: \`http://127.0.0.1:3334\`

O docmap expõe uma Headless API local para agentes externos operarem notas,
tasks, macros, podcasts, mocks, canvas e demais recursos sem depender
da UI.

Antes de agir, descubra as capacidades atuais:

\`\`\`bash
curl http://127.0.0.1:3334/headless/capabilities
\`\`\`

Para carregar instruções completas:

\`\`\`bash
curl http://127.0.0.1:3334/headless/manual
\`\`\`

Para reduzir contexto, busque apenas a funcionalidade necessária:

\`\`\`bash
curl 'http://127.0.0.1:3334/headless/manual?feature=notes'
curl 'http://127.0.0.1:3334/headless/manual?feature=podcasts'
curl 'http://127.0.0.1:3334/headless/manual?feature=canvas'
\`\`\`

O canvas (blueprint) tem abas: comece por \`GET /canvas/tabs\` (aba em foco)
e mande \`?tab=<id>\` em toda chamada do canvas.

Use \`/skills\` somente para skills salvas pelo usuário no docmap. As instruções
do próprio docmap vivem em \`/headless/manual\`.
`;

# DocMap Desktop — Guia de Arquitetura

## Stack

- **Runtime**: Deno (TypeScript strict)
- **Desktop**: webview_deno — janela nativa via WebKit (macOS) / WebView2
  (Windows)
- **Persistência**: Deno KV built-in — zero dependências externas
- **Frontend**: D3.js, CSS puro, JS vanilla

## Servidores

| Porta | Propósito                                 | Acesso        |
| ----- | ----------------------------------------- | ------------- |
| 3333  | UI (serve HTML/CSS/JS + API da interface) | loopback      |
| 3334  | AI API (CRUD de notas para agentes)       | loopback only |

## Estrutura de módulos

```
src/
  main.ts              ← entry: inicializa KV, sobe servidores, abre janela
  kv.ts                ← singleton Deno KV (única exceção ao estado global)
  notes/               ← tipos, store KV, busca, exportação
  fs/                  ← walker e extração de links (funções puras)
  graph/               ← construção do grafo (função pura)
  podcasts/            ← tipos, store KV, pipeline de geração (edge-tts + ffmpeg), TTS
  study/               ← sessões de estudo em memória (IA publica, humano estuda)
  voice/               ← ligação de voz em memória (FAB no Blueprint ↔ qualquer IA)
  sources/             ← fontes por tema: IA registra fatos com link, sessões leem o contexto
  server/              ← servidor :3333 (handlers da UI)
  api/                 ← servidor :3334 (handlers da AI API)
  window/              ← webview e folder picker
ui/
  styles/              ← CSS por camada (tokens → layout → componentes)
  scripts/             ← JS por domínio (sem frameworks, sem bundler)
```

## Design system da UI ("Carta noturna")

- **Arquivos**: `ui/styles/fonts.css` (Archivo variável embutida em base64, OFL) →
  `tokens.css` (cores, raios, tipografia; tema escuro + claro) → `layout.css`
  (topbar + palco de **ilhas** + padrão de sidebar) → `components.css`
  (botões, campos, chips, estado vazio, modais) → um CSS por modo.
- **Regras**: âmbar (`--accent`) = ação primária/seleção, no máximo um por região;
  `--info` só foco/links; status só com `.status`; sem caixa-alta, sem emoji,
  texto ≥ 12px, sem hex solto fora de `tokens.css`. Ícones só via `ICON('nome')`
  (`ui/scripts/icons.js`).
- **Layout**: todo modo é um flex de ilhas (`--surface`, borda, `--r-island`)
  separadas por `--gap`. Páginas em iframe (`/canvas`, `/debug`) não herdam CSS:
  recebem `FONT_CSS`/`TOKENS_CSS`/`COMPONENTS_CSS` de
  `src/server/handlers/ui-shared.gen.ts`, gerado por `deno task bundle-ui`
  (rode sempre que mexer em `ui/styles/{fonts,tokens,components}.css`).

## Princípios

### Programação Funcional

- **Funções puras** para toda transformação de dados: `fs/`, `graph/`,
  `search/`, `notes/search.ts`, `notes/export.ts`
- **Side effects isolados** em: `notes/store.ts`,
  `server/handlers/`, `api/handlers/`, `window/`
- **Sem classes** — objetos simples + funções
- **Sem mutação** fora dos módulos de store e do estado local de runtime

### Isolamento de responsabilidade

Cada arquivo tem **uma única responsabilidade**. Se um arquivo ultrapassar ~100
linhas, é sinal de que precisa ser dividido.

### Tipagem

- `strict: true` em todos os arquivos
- Sem `any` — use `unknown` quando necessário e faça type narrowing explícito
- Tipos de domínio ficam em `types.ts` dentro do módulo correspondente
- Prefira `readonly` em tipos imutáveis

### Chaves do Deno KV

```
["_meta",          "schemaVersion"]              → number (versão do schema)
["_meta",          "update"]                     → UpdateStatus
["notes",          "_global_", noteId]           → Note
["categories",     "_global_", categoryId]       → Category (id=slug, com descrição)
["tasks",          "_global_", taskId]           → Task
["projects",       "_global_", projectId]        → Project
["favorites",      id]                           → Favorite
["tags",           "_global_", tagId]            → Tag (cadastro do vocabulário: id=slug, rótulo, descrição, origem humano|ia)
["diagrams",       "_global_", diagramId]        → Diagram
["macros",         "_global_", macroId]          → Macro
["macro_collections", id]                      → MacroCollection
["skills",         "_global_", skillId]          → Skill
["skill_collections", id]                      → SkillCollection
["podcasts",       "_global_", podcastId]        → Podcast (metadados; áudio MP3 vai no filesystem)
["trilhas",        "_global_", trilhaId]         → Trilha
["trilha_nodes",   "_global_", nodeId]           → TrilhaNode (status, claim, group)
["trilha_edges",   "_global_", edgeId]           → TrilhaEdge (DAG, sem ciclo)
["trilha_stickies","_global_", stickyId]         → TrilhaSticky
["trilha_refs",    "_global_", refId]            → TrilhaRef (kind+targetId; nodeId ausente = fixada na trilha)
["trilha_signals", "_global_", signalId]         → TrilhaSignal (blocker|warning|question|pending)
["trilha_events",  "_global_", trilhaId, iso, id]→ TrilhaEvent (log append-only, máx. 500)
["monitors",       "_global_", monitorId]        → Monitor (relógio, limites, estado e uso)
["monitor_runs",   monitorId, runId]             → MonitorRun (lease + timeline)
["monitor_runs_by_id", runId]                    → { monitorId, seq } (índice)
["source_topics",  "_global_", topicId]          → SourceTopic (tema: tags, guardrails)
["source_items",   topicId, sourceId]            → Source (fonte; estado é derivado)
["source_entries", topicId, day, at, entryId]    → SourceEntry (histórico só-acrescentar, partição por dia local)
["source_entry_ids", entryId]                    → EntryRef (índice por id)
["source_entries_by_source", topicId, sourceId, at, entryId] → EntryRef (índice)
["source_entries_by_topic",  topicId, at, entryId] → EntryRef (índice p/ since)
["source_reviews", topicId, day, at, reviewId]   → SourceReview (parecer humano, só-acrescentar)
["source_review_ids", reviewId]                  → ReviewRef (índice por id)
["source_reviews_by_entry", topicId, entryId, at, reviewId] → ReviewRef (índice)
["source_reviews_by_topic", topicId, at, reviewId] → ReviewRef (índice p/ since)
["mock_collections", id]                         → MockCollection
["mocks_data",     collectionId, mockId]         → Mock
```

> Notes são escopo global (`_global_`).

## Persistência e atualização

**Local dos dados (fixo, sobrevive a updates):**

```
macOS:   ~/Library/Application Support/docmap/data.sqlite3
Linux:   ~/.local/share/docmap/data.sqlite3
Windows: %APPDATA%\docmap\data.sqlite3
```

Definido em `src/config.ts`. NUNCA usar `Deno.openKv()` sem caminho — o default
é um hash do caminho do binário e muda a cada build, órfãozando os dados. Sempre
`openAppKv()` de `src/kv/path.ts`.

**Migração de schema:** `src/kv/migrate.ts` — chave `["_meta","schemaVersion"]`.
Cada migração leva de N para N+1. Adicione novas ao array `migrations`, nunca
edite as antigas.

**Podcasts (binários externos):** o módulo `src/podcasts/` escreve arquivos
fora do KV — o áudio MP3 fica em `<dataDir>/podcasts/<id>.mp3`
(KV tem limite de ~64 KiB/valor, áudio é maior). A geração depende de **3
binários externos não empacotados**: `edge-tts` (Python,
`pip install edge-tts`), `ffmpeg` e `ffprobe` (`brew install ffmpeg`). Paths
configuráveis via env `DOCMAP_EDGE_TTS`, `DOCMAP_FFMPEG`, `DOCMAP_FFPROBE`. O
endpoint `GET /podcasts/health` (função em `src/podcasts/health.ts`) verifica os
três e devolve instruções de instalação; o `POST /podcasts` faz fail-fast se
faltar algum. A geração é assíncrona: o POST retorna 202 e o pipeline
(`src/podcasts/pipeline.ts`) roda em background, gravando `status` no KV
(`generating`→`ready`/`error`) e emitindo eventos SSE. O roteiro pronto e os
slides podem ser enviados por agentes externos; o parser em
`src/podcasts/parser.ts` valida as tags `<Person1>…</Person1>`. Sempre 2+
personas com vozes pt-BR distintas.

**Trilhas (harness humano + IA):** `src/trilhas/` é o quadro compartilhado de
um objetivo: blocos (DAG) com `group`, **sinais** (bloqueio/aviso/pergunta/
pendência), **refs** para notas/skills/macros/podcasts/favoritos e o
**contexto** (`GET /trilhas/:id/context[?node=]`) que o agente lê para não
perder o fio. Estado derivado — `attention` (fila "o que pede olhar") e
`health` — é calculado por funções puras (`attention.ts`) e nunca persistido;
`layout.ts` (auto-layout por frente) idem. Refs guardam só `(kind, targetId)`:
título/tags vêm sempre do artefato original, sem cópia. `kind` inclui `source`
(tema do módulo Fontes): o contexto da trilha aponta para
`GET /sources/topics/:id/context?role=consumer`. Tempo real: `logEvent`
avisa os assinantes de `GET /trilhas/:id/stream` (SSE sem payload); a UI refaz
o GET. UI em módulos (`ui/scripts/trilhas-*.js`: head, map, canvas, nodes,
rail, signals, arsenal, embed, live). O modal de artefatos NÃO duplica telas:
carrega o próprio app em `/?embed=<note|skill|macro|podcast>:<id>`
(`workspace.js` + `embed.css`), então evolui junto com a tela original.
Para testar sem tocar no app real: `DOCMAP_UI_PORT`/`DOCMAP_API_PORT`/
`DOCMAP_MOCK_PORT` mudam as portas e `HOME` isola os dados.

**Monitors (vigias autônomos):** `src/monitors/` é relógio + ledger, não um
motor de IA. O docmap nunca chama LLM: agentes externos fazem long-poll em
`GET /monitors/inbox` e só recebem um run quando vence. O agente traz as
fontes/ferramentas e decide as próprias ações; o docmap guarda
`cursor`/`memory`, aplica limites (runs/tokens/custo por dia, falhas
seguidas, idle, prazo, lease) e recusa ticks quando o monitor está
`paused`/`halted`/`review`/`done`. `done` exige `evidence` e todos os
`doneCriteria` marcados no report (422 com `missing` se faltar). Regras
puras em `policy.ts` e `criteria.ts`;
troca manual de status pelo humano (`POST /monitors/:id/status`,
`active|paused|done`, só na UI :3333; 403 na AI API) em `status-change.ts` —
reabre um monitor que a IA concluiu por engano; leases/relatórios em `runs.ts`; relatórios completos ficam em
`<dataDir>/monitors/<id>/<runId>.md` (KV só guarda metadados). O prompt
copiável sai de `GET /monitors/:id/prompt`; a UI mostra timeline por run.

**Fontes (temas vigiados):** `src/sources/` segue a filosofia dos monitores:
ledger, não motor de IA. Nomes: módulo Fontes, agrupamento = tema, mudança
gravada pela IA = registro (`entry`), review humana = parecer (`review`). Um
tema junta fontes (`slack`, `jira`, `doc`, `sheet`, `grid`, `outro`; cada uma
com `watch` — o que observar, default `conteudo` para dados antigos — e
`watchNote`) e o histórico do que mudou nelas. Dois papéis por tema: a **IA
registradora** (headless) é somente leitura nas fontes e só grava fatos com
`refUrl` http(s) (`summary` até 280 caracteres, 422 com `problems` se faltar) e
`/seen`; a **IA consumidora** (as sessões) só lê `GET /sources/topics/:id/context`
(`?role=` filtra guardrails; `recorder` vem sem pareceres) e é quem avisa o
humano de contradições. **Parecer** (`store-reviews.ts`) aponta 1+ registros
do tema, é só-acrescentar (supersede) e só o humano grava:
`sourcesHandler(kv, side)` devolve 403 na escrita pela AI API, como o estudo. Prompts em
`GET /sources/topics/:id/prompt?role=recorder|consumer` (`prompt-*.ts`, puros).
Histórico só-acrescentar: supersede grava um registro novo e marca o antigo
`obsolete` no mesmo commit atômico (`store-entries.ts`); nada se edita nem se
apaga (fora excluir o tema inteiro). O registro principal é particionado por
dia local (`dayKey` de `monitors/time.ts`) e tem índices leves por id, fonte e
tema (`store-read.ts` escolhe o caminho). `raw` vai para
`<dataDir>/sources/<topicId>/<entryId>.txt` (`raw.ts`, anti path traversal).
Estado da fonte (`pending|ok|changed|error`) é derivado em `state.ts`, nunca
gravado. **Status do registro** (`attention`, `attention.ts`): um campo só —
`info|open|question|risk|divergence|blocker|reviewing|resolved|dismissed`; a IA
registradora abre com `info|open|question|risk|divergence|blocker` e o humano
troca qualquer um pela UI (`PUT .../entries/:id/attention`, 403 na AI API).
É a única mutação de um registro além do supersede (o fato nunca muda).
Pedem atenção os vigentes em `open|question|risk|divergence|blocker|reviewing`;
a contagem (`summary.attention` do tema, lista `attention` do contexto de
consumo) é derivada, nunca gravada; registro antigo sem o campo vale `info`. Guardrails padrão entram ao criar o tema (prefixo `consumo:`/
`registro:` limita ao papel); a regra de somente leitura do registrador é
travada (código, `LOCKED_GUARDRAILS`). Tempo real: `notifySources` avisa
`/sources/stream` e `/sources/topics/:id/stream` (SSE sem payload); a UI
(`ui/scripts/sources-*.js`, `sources*.css`) refaz o GET.

**Estudo (sessões temporárias):** `src/study/` guia o método SQ3R sobre um
conteúdo que a IA publica (`POST /study`, só na AI API). **Não usa o KV**: as
sessões vivem num `Map` em `sessions.ts` (única exceção de estado de runtime,
como os watchers das trilhas), somem após 12 h paradas e ficam fora do backup.
A regra é de mão única: a IA escreve **conteúdo** (seções, reforços) e lê o
**progresso**; o humano escreve o progresso (`PUT /study/:id/progress/:sec`,
só na UI). O mesmo `studyHandler(side)` atende `:3333` (`'ui'`) e `:3334`
(`'api'`) e devolve 403 para a escrita do lado errado. Tempo real: `rev`
sobe a cada mudança; `GET /study/:id/wait?since=` (long-poll, para agentes) e
`/study/:id/stream` (SSE sem payload, para a UI) avisam; quem recebe refaz o
GET. Validação em `validate*.ts` (puras, 422 com `problems`); nota/sinais e o
`summary.needs` que a IA lê vêm de `progress.ts` (puro). UI em
`ui/scripts/study-*.js` (read, api, sidebar, stage, actions, pomodoro) e
`study.css` + `study-stage.css`; o pomodoro (25/5/15) é só da tela. Teste
isolado: `DOCMAP_UI_PORT`/`DOCMAP_API_PORT` e `HOME` isolado; os servidores
sobem por `src/worker.ts` dentro de um `Worker` (ele usa `self.postMessage`).

**Voz (ligação com IA):** `src/voice/` é ledger + transporte, não motor de
IA (filosofia dos monitores): uma ligação por vez, em memória (`session.ts`,
fora do KV e do backup). Fluxo: FAB persistente em todas as telas
(`ui/scripts/voice-*.js` + `ui/styles/voice.css`, na moldura do app, oculto
em embed; arrastável, posição lembrada por tela via evento `docmap:mode` de
`app.js`; no clique confere `GET /voice/health` e mostra o que instalar)
captura o mic com `echoCancellation`; VAD por energia fecha
a fala após 550 ms de silêncio e corta fala longa em pedaços de até 9,5 s
(enviados em fila, em ordem); `POST /voice/audio` (WAV 16 kHz) →
`whisper-server` residente durante a ligação (`stt.ts`, `-fa -ac 512`: janela
de ~10 s, ~350 ms por fala; pedaço maior faz o whisper repetir frases).
Fala ≤ 2,5 s pede `verbose_json` e passa pelo filtro de confiança
(`model.ts`: ruído e o próprio bipe viram "E aí" com logprob ≈ -0,4); fala
longa usa `json` (~270 ms mais rápido). A IA externa faz long-poll em
`GET /voice/listen?after=&wait=` (ack implícito, nunca passa do já entregue)
e responde em `POST /voice/speak` (409 `stale` se o usuário já falou de novo);
o speak é dividido em frases (`speech-text.ts`), sintetizadas em paralelo por
um edge-tts residente (`tts-worker.ts`, Python do próprio edge-tts, 1 nova
tentativa em falha de rede; sem Python cai para a CLI) e tocadas via
`GET /voice/tts/:id`. **Recibo de reprodução** (`playback.ts`): a tela manda,
junto com o áudio da fala (header `X-Voice-Playback`), o que tocou inteiro e
onde cortou; cada fala nasce com `agentAudio {heard, notHeard}` quando algo
que a IA disse não foi ouvido. Regra conservadora: só conta como ouvido o que
a tela confirmou. Barge-in pausa o áudio e só descarta quando o whisper
confirma fala real (ruído retoma). Lados: `voiceHandler(side)` — tela
abre/encerra/fala (403 na AI API); IA ouve/responde (403 na UI). Prompt
agnóstico em `GET /voice/prompt` (speak + listen num comando só por turno).
Sem texto na tela: estado só pelo FAB; métricas no console (`voiceStats()`).
Ligação encerrada ainda entrega no `listen` as falas que a IA não leu.
Durante a ligação, clique no FAB pausa/retoma o microfone (a IA segue na
linha); encerrar é o botão pequeno sempre visível ao lado. **Tarefa longa**:
a IA chama `POST /voice/working {replyTo, text?}` (só AI API) antes de
trabalhar; `text` é o aviso escrito por ela, no idioma da conversa — o
DocMap nunca gera frase (agnóstico de idioma). A sessão guarda `working`
(some com o próximo speak ou fala do usuário) e a tela toca um som neutro
de espera a cada 12 s (`ui/scripts/voice-wait.js`); rede de segurança: IA
recebeu a fala (`deliveredSeq`) e ficou 4 s calada sem `working` → o mesmo
som, uma vez. Idioma do whisper em `DOCMAP_VOICE_LANG` (padrão `pt`).
Deps: `brew install whisper-cpp` + modelo ggml em `~/whisper-models` (ou
`DOCMAP_WHISPER_MODEL`); envs `DOCMAP_WHISPER_SERVER`,
`DOCMAP_WHISPER_AUDIO_CTX`, `DOCMAP_EDGE_TTS_PYTHON`, `DOCMAP_VOICE_TTS`,
`DOCMAP_VOICE_RATE`. Ao fechar a janela, `main.ts` pede `shutdown` ao worker,
que derruba whisper e edge-tts antes do `terminate`.

**Canvas (lousa única):** `src/canvas/` não usa o KV — o board persiste em
`<dataDir>/canvas/board.json` (`src/canvas/board-file.ts`, teto 20MB).
Toda mutação do hub (`src/canvas/hub.ts`) agenda save com debounce curto;
o boot (`src/worker.ts`) restaura o arquivo. Sem collections, sem desenhos
salvos, sem propostas — a IA desenha direto via `POST /canvas/shapes`.
Exportar/importar (`bundle.ts` puro, `transfer.ts` I/O, `transfer-routes.ts`):
pacote JSON com o snapshot + as macros vinculadas (com script); importar
substitui a lousa para todos e reaproveita/cria macros, remapeando `macroId`.

**Backup/restore:** `src/kv/backup.ts` — exporta/importa todo o KV em JSON.
Endpoints `/system/backup` e `/system/restore`. (O board do canvas fica fora
do backup — é arquivo em `<dataDir>/canvas/board.json`; idem os relatórios
dos monitores e os podcasts. O `raw` das Fontes ENTRA: seção opcional
`files` com caminho relativo `sources/<topicId>/<entryId>.txt`, validada
contra path traversal antes de gravar (`src/sources/backup-files.ts`);
backups antigos sem `files` continuam importando; `replace=true` limpa os
brutos antigos; bruto referenciado ausente vira `warnings` no export.)

**Env vars e `.env`:** apps GUI no macOS não herdam variáveis do shell
(`~/.zshrc`). `src/env.ts` lê um arquivo `.env` no diretório de dados do app
(ex.: `~/Library/Application Support/docmap/.env`) e define as vars via
`Deno.env.set()` antes de `config.ts` ser avaliado. Deve ser importado como
primeiro módulo em `main.ts` e `worker.ts`. Valores já definidas no ambiente têm
precedência.

**Auto-update:** `src/update/github.ts` checa GitHub Releases no boot;
`src/update/apply.ts` baixa o binário, valida SHA-256 e renomeia por cima do
atual. Configurar repo via `GITHUB_REPO` (env `DOCMAP_REPO`). Assets devem se
chamar `docmap-<os>-<arch>` (ex.: `docmap-macos-aarch64`) e ter um asset
`<nome>.sha256` ou `SHA256SUMS`. Bump `APP_VERSION` a cada release.

## Segurança

- **Path traversal**: qualquer caminho de arquivo externo deve ser validado
  antes de ler
- **Permissões Deno mínimas**: `--allow-read=<ROOT>` em produção, não
  `--allow-read` global
- **UI principal** (`:3333`) bind fixo em `127.0.0.1` (sem override por env);
  requisições com `Host` fora de loopback recebem 403
- **AI API** (`:3334`) bind exclusivo em `127.0.0.1` — nunca em `0.0.0.0`
- **Sem eval()** em qualquer módulo — especialmente nos handlers HTTP
- **Sanitização de HTML** obrigatória antes de inserir dados do usuário no DOM
  (`escHtml` / `renderMarkdown` em `dom.js`)

## Antipatterns — não faça isso

- ❌ Estado global mutável fora de `kv.ts`
- ❌ Escrever qualquer arquivo na pasta do projeto monitorado (read-only)
- ❌ Funções com mais de 30 linhas que fazem múltiplas coisas
- ❌ `default export` — use named exports para rastreabilidade
- ❌ Misturar lógica de domínio com lógica de HTTP nos handlers
- ❌ Inline styles via JS — toda estética fica no CSS
- ❌ `fetch` sem validação de path no servidor
- ❌ Commits de `deno.lock` modificado sem rodar `deno cache` antes
- ❌ Handlers que retornam dados sem `Content-Type` correto

## Padrão de handler HTTP

```ts
// Separar: lógica de domínio fica no store/engine, handler só orquestra
export const createNotesHandler =
  (deps: HandlerDeps) => async (req: Request): Promise<Response> => {
    const { kv } = deps;
    // ...
  };
```

## Padrão de resposta JSON

```ts
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
```

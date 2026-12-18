// ════ Migração de schema do KV ════
// Uma chave ["_meta","schemaVersion"] guarda a versão atual dos dados.
// Cada migração transforma o KV de N para N+1. Rodam em ordem no boot.

import { normalizeTags } from '../tags/normalize.ts';

const VERSION_KEY = ['_meta', 'schemaVersion'] as const;

type Migration = (kv: Deno.Kv) => Promise<void>;

// Índice = versão de destino. migrations[0] leva de v0 (vazio) para v1.
const migrations: Migration[] = [
  // v1 — baseline. Nada a fazer; estrutura inicial já é a corrente.
  async (_kv) => {},

  // v2 — adiciona config de AI. Default: ollama (provider local).
  async (kv) => {
    await kv.set(['ai', 'config'], { provider: 'ollama' });
  },

  // v3 — no-op (reservado para manter numeração de schema).
  async (_kv) => {},

  // v4 — podcasts ganham `withSlides` e `slideMap` (opcionais). Sem
  // transformação em dados existentes — podcasts antigos continuam válidos
  // (sem slides por padrão). Apenas reservamos a versão.
  async (_kv) => {},

  // v5 — tags como eixo de TEMA padronizado. Normaliza as tags já existentes
  // (notes, favorites, skills) para o formato slug e garante `tags: []` nos
  // domínios que ainda não tinham o campo (tasks, diagrams, macros, podcasts).
  // Idempotente: só reescreve entradas que de fato mudam.
  async (kv) => {
    // Quem já tinha o campo: normaliza os valores existentes.
    const tagged: Deno.KvKey[] = [
      ['notes', '_global_'],
      ['favorites'],
      ['skills', '_global_'],
    ];
    for (const prefix of tagged) {
      for await (const e of kv.list<{ tags?: readonly string[] }>({ prefix })) {
        const v = e.value;
        if (!v) continue;
        const tags = normalizeTags(v.tags);
        if (JSON.stringify(tags) !== JSON.stringify(v.tags ?? [])) {
          await kv.set(e.key, { ...v, tags });
        }
      }
    }
    // Quem não tinha: adiciona tags: [] (vazio, pronto pra ser preenchido).
    const untagged: Deno.KvKey[] = [
      ['tasks', '_global_'],
      ['diagrams', '_global_'],
      ['macros', '_global_'],
      ['podcasts', '_global_'],
    ];
    for (const prefix of untagged) {
      for await (const e of kv.list<{ tags?: readonly string[] }>({ prefix })) {
        const v = e.value;
        if (!v || Array.isArray(v.tags)) continue;
        await kv.set(e.key, { ...v, tags: [] });
      }
    }
  },

  // v6 — mocks ganham tags. Adiciona `tags: []` em mock_collections e mocks_data.
  async (kv) => {
    const prefixes: Deno.KvKey[] = [
      ['mock_collections'],
      ['mocks_data'],
    ];
    for (const prefix of prefixes) {
      for await (const e of kv.list<{ tags?: readonly string[] }>({ prefix })) {
        const v = e.value;
        if (!v || Array.isArray(v.tags)) continue;
        await kv.set(e.key, { ...v, tags: [] });
      }
    }
  },

  // v7 — workflows de agentes externos. As entidades usam prefixos novos no
  // KV, então não há dados antigos para transformar.
  async (_kv) => {},

  // v8 — o agente integrado (e seu provider LLM) foi removido do app. Deleta a
  // chave ["ai","config"] se existir. Idempotente: se a chave não existir (ou
  // já tiver sido deletada), não faz nada.
  async (kv) => {
    const entry = await kv.get<{ provider?: string }>(['ai', 'config']);
    if (entry.value) {
      await kv.delete(['ai', 'config']);
    }
  },

  // v9 — remove estado de pasta e comentários vinculados a arquivos externos.
  // Comentários de notas usam escopo global e são preservados.
  async (kv) => {
    await kv.delete(['workspace', 'last']);
    await kv.delete(['workspace', 'recent']);

    for await (const entry of kv.list<unknown>({ prefix: ['comments'] })) {
      const fileId = entry.key[2];
      if (typeof fileId === 'string' && fileId.startsWith('note:')) {
        await kv.set(['comments', '_global_', fileId], entry.value);
      }
      await kv.delete(entry.key);
    }
  },

  // v10 — módulo de diagramas Mermaid removido (substituído pela lousa).
  // Purga chaves órfãs ["diagrams", ...]. Idempotente.
  async (kv) => {
    for await (const entry of kv.list<unknown>({ prefix: ['diagrams'] })) {
      await kv.delete(entry.key);
    }
  },

  // v11 — tasks ganham `checklist: [{ id, text, done }]`. Tasks antigas
  // continuam válidas (campo opcional na leitura), mas a migração preenche
  // `checklist: []` para leitura uniforme. Idempotente.
  async (kv) => {
    for await (
      const entry of kv.list<{ checklist?: unknown }>({
        prefix: ['tasks', '_global_'],
      })
    ) {
      const v = entry.value;
      if (!v || Array.isArray(v.checklist)) continue;
      await kv.set(entry.key, { ...v, checklist: [] });
    }
  },

  // v12 — chats entre agentes. Prefixos novos, sem dados para transformar.
  async (_kv) => {},

  // v13 — chats ganham `tags: []` para aparecer no grafo por tema.
  // Idempotente: só preenche quem ainda não tem o campo.
  async (kv) => {
    for await (
      const entry of kv.list<{ tags?: unknown }>({
        prefix: ['agentchats', '_global_'],
      })
    ) {
      const v = entry.value;
      if (!v || Array.isArray(v.tags)) continue;
      await kv.set(entry.key, { ...v, tags: [] });
    }
  },

  // v14 — categorias de notas viram cadastro próprio com descrição.
  // Cria ["categories","_global_",<slug>] a partir dos textos livres já
  // usados (descrição nasce vazia, pronta pra edição) e normaliza
  // note.category para o slug. Retro-compatível e idempotente.
  async (kv) => {
    const { toCategoryId } = await import('../categories/slug.ts');
    const seen = new Map<string, string>();
    for await (
      const entry of kv.list<{ category?: unknown }>({
        prefix: ['notes', '_global_'],
      })
    ) {
      const v = entry.value;
      if (!v) continue;
      const raw = typeof v.category === 'string' && v.category.trim()
        ? v.category.trim()
        : 'general';
      const id = toCategoryId(raw);
      if (!seen.has(id)) seen.set(id, raw.slice(0, 60));
      if (v.category !== id) {
        await kv.set(entry.key, { ...v, category: id });
      }
    }
    const stamp = new Date().toISOString();
    if (!seen.has('general')) seen.set('general', 'general');
    for (const [id, name] of seen) {
      const current = await kv.get<unknown>(['categories', '_global_', id]);
      if (current.value) continue;
      await kv.set(['categories', '_global_', id], {
        id,
        name,
        description: '',
        createdAt: stamp,
        updatedAt: stamp,
      });
    }
  },

  // v15 — canvas vira lousa única persistida em arquivo
  // (<dataDir>/canvas/board.json). Purga as chaves órfãs da biblioteca
  // removida (canvas_collections, canvas_drawings) e o diretório legado de
  // desenhos. Os desenhos antigos se perdem (aceito) — sem migração de
  // conteúdo. Idempotente.
  async (kv) => {
    const { dataDir } = await import('../config.ts');
    for await (
      const entry of kv.list<unknown>({ prefix: ['canvas_collections'] })
    ) {
      await kv.delete(entry.key);
    }
    for await (
      const entry of kv.list<unknown>({ prefix: ['canvas_drawings'] })
    ) {
      await kv.delete(entry.key);
    }
    await Deno.remove(`${dataDir()}/drawings`, { recursive: true }).catch(
      () => {},
    );
  },

  // v16 — módulo de workflows removido (substituído do zero).
  // Purga chaves órfãs: workflows, workflow_nodes, workflow_edges,
  // workflow_runs, agent_sessions, workflow_events, workflow_questions,
  // workflow_macro_archives. Idempotente.
  async (kv) => {
    const prefixes: Deno.KvKey[] = [
      ['workflows'],
      ['workflow_nodes'],
      ['workflow_edges'],
      ['workflow_runs'],
      ['agent_sessions'],
      ['workflow_events'],
      ['workflow_questions'],
      ['workflow_macro_archives'],
    ];
    for (const prefix of prefixes) {
      for await (const entry of kv.list<unknown>({ prefix })) {
        await kv.delete(entry.key);
      }
    }
  },

  // v17 — trilhas (objetivo visual editável humano+IA). Prefixos novos
  // (trilhas, trilha_nodes, trilha_edges), sem dados para transformar.
  async (_kv) => {},

  // v18 — critérios de pronto do bloco viram objetos { id, text, done }.
  // Converte strings antigas (done nasce false) e completa objetos
  // parciais. Idempotente: só reescreve quem de fato muda.
  async (kv) => {
    for await (
      const entry of kv.list<{ doneCriteria?: unknown }>({
        prefix: ['trilha_nodes', '_global_'],
      })
    ) {
      const v = entry.value;
      if (!v || !Array.isArray(v.doneCriteria)) continue;
      const converted = v.doneCriteria.map((item: unknown) => {
        if (typeof item === 'string') {
          return { id: crypto.randomUUID(), text: item, done: false };
        }
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          return {
            id: typeof o.id === 'string' && o.id ? o.id : crypto.randomUUID(),
            text: typeof o.text === 'string' ? o.text : '',
            done: o.done === true,
          };
        }
        return { id: crypto.randomUUID(), text: '', done: false };
      });
      if (JSON.stringify(converted) !== JSON.stringify(v.doneCriteria)) {
        await kv.set(entry.key, { ...v, doneCriteria: converted });
      }
    }
  },

  // v19 — cadernos (tours salvos com artefatos). Prefixo novo
  // (notebooks), corpo em <dataDir>/notebooks/<id>.json.
  // Sem dados para transformar.
  async (_kv) => {},

  // v20 — caderno vira "reels" (1 ideia por tela). O formato antigo (v6) é
  // descartado: purga as metas ["notebooks", …] e o diretório de corpos.
  // Recomeço limpo. Idempotente.
  async (kv) => {
    const { dataDir } = await import('../config.ts');
    for await (const entry of kv.list<unknown>({ prefix: ['notebooks'] })) {
      await kv.delete(entry.key);
    }
    await Deno.remove(`${dataDir()}/notebooks`, { recursive: true }).catch(
      () => {},
    );
  },

  // v21 — cadernos e codetour removidos do app. Purga as metas
  // ["notebooks", …] e os diretórios de corpos/áudios. Idempotente.
  async (kv) => {
    const { dataDir } = await import('../config.ts');
    for await (const entry of kv.list<unknown>({ prefix: ['notebooks'] })) {
      await kv.delete(entry.key);
    }
    for (const dir of ['notebooks', 'codetour']) {
      await Deno.remove(`${dataDir()}/${dir}`, { recursive: true }).catch(
        () => {},
      );
    }
  },

  // v22 — trilhas ganham guardrails próprias (lista inline).
  // Backfill: trilhas antigas sem o campo ganham `guardrails: []`.
  // Idempotente.
  async (kv) => {
    for await (
      const entry of kv.list<{ guardrails?: unknown }>({
        prefix: ['trilhas', '_global_'],
      })
    ) {
      const v = entry.value;
      if (!v || Array.isArray(v.guardrails)) continue;
      await kv.set(entry.key, { ...v, guardrails: [] });
    }
  },

  // v23 — monitors (vigias autônomos com lease, orçamento e timeline).
  // Prefixos novos (monitors, monitor_runs), sem dados para transformar.
  async (_kv) => {},

  // v24 — tags viram vocabulário gerenciado: cadastro próprio em
  // ["tags","_global_",<slug>] (id = slug, rótulo, descrição, origem). A
  // migração registra TUDO que já está em uso, então nenhuma tag antiga vira
  // erro para o usuário ou para a IA. Retro-compatível por construção:
  // leitura nunca consulta o cadastro. Idempotente (ensureTags só cria quem
  // falta).
  async (kv) => {
    const { ensureTags } = await import('../tags/store.ts');
    const { TAGGED_PREFIXES, tagsOfRaw } = await import('../tags/usage.ts');
    const raws: unknown[] = [];
    for (const { prefix } of TAGGED_PREFIXES) {
      for await (const entry of kv.list<unknown>({ prefix })) {
        const value = entry.value as { tags?: unknown } | null;
        if (!value) continue;
        raws.push(...tagsOfRaw(value.tags));
      }
    }
    await ensureTags(kv, raws, 'human');
  },
];

export const CURRENT_SCHEMA = migrations.length;

export const runMigrations = async (kv: Deno.Kv): Promise<number> => {
  const entry = await kv.get<number>(VERSION_KEY);
  let version = entry.value ?? 0;

  while (version < CURRENT_SCHEMA) {
    await migrations[version](kv);
    version += 1;
    await kv.set(VERSION_KEY, version);
  }

  return version;
};

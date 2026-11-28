// ════ Fontes — o ledger que uma IA mantém e todas as sessões leem ════
// O docmap NÃO chama LLM e NÃO conhece as fontes (Slack, Jira, docs...).
// Uma IA externa traz o conteúdo pelos conectores dela e grava aqui só
// fatos com link. As sessões de cada tema leem um lugar só: o contexto.

export type SourceKind = 'slack' | 'jira' | 'doc' | 'sheet' | 'grid' | 'outro';

// O que a IA registradora deve observar na fonte. O que não está aqui NÃO
// é registrado. Fonte antiga (sem `watch`) vale como ['conteudo'].
export type WatchPreset =
  | 'conteudo'
  | 'comentarios'
  | 'anexos'
  | 'historico-de-versoes';

// Estado derivado (nunca persistido): calculado em state.ts.
//   pending → nunca foi olhada pela IA
//   ok      → olhada, sem mudança recente
//   changed → teve registro novo dentro da janela recente
//   error   → a última tentativa de olhar falhou
export type SourceState = 'pending' | 'ok' | 'changed' | 'error';

// current = vigente; obsolete = substituído por um registro mais novo.
export type EntryStatus = 'current' | 'obsolete';

// Sinalização do registro — UM campo, editável pelo humano na UI.
// A IA registradora só abre com info|open|question|risk|divergence|blocker;
// `reviewing|resolved|dismissed` são do humano (triagem). Ver attention.ts.
export type AttentionStatus =
  | 'info' // informativo (padrão): não pede atenção
  | 'open' // pede atenção, sem tipo específico
  | 'question' // a IA precisa de uma decisão/esclarecimento
  | 'risk' // pode virar problema, ainda não bloqueia
  | 'divergence' // contradiz outra fonte, doc ou combinado
  | 'blocker' // algo impede o andamento
  | 'reviewing' // humano viu e está tratando
  | 'resolved' // tratado
  | 'dismissed'; // falso alarme

export type Source = {
  readonly id: string;
  readonly topicId: string;
  readonly kind: SourceKind;
  readonly title: string;
  readonly url: string;
  readonly watch?: readonly WatchPreset[]; // opcional: dados antigos não têm
  readonly watchNote?: string;
  readonly lastSeenAt: string | null;
  readonly lastChangeAt: string | null;
  readonly lastError?: string;
  readonly lastErrorAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
};

// Na resposta, `watch` sempre vem preenchido (default aplicado).
export type SourceView = Source & {
  readonly state: SourceState;
  readonly watch: readonly WatchPreset[];
};

export type SourceTopic = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly guardrails: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type SourceEntry = {
  readonly id: string;
  readonly topicId: string;
  readonly sourceId: string;
  readonly at: string; // ISO de quando a IA gravou
  readonly day: string; // yyyy-mm-dd local — partição da chave
  readonly summary: string;
  readonly refUrl: string;
  readonly status: EntryStatus;
  // Ausente em registros antigos: vale 'info'. Muda só pela UI (humano).
  readonly attention?: AttentionStatus;
  readonly supersedes?: string;
  readonly supersededBy?: string;
  readonly hasRaw: boolean;
};

// Referência leve guardada nos índices (sem summary nem raw).
export type EntryRef = {
  readonly topicId: string;
  readonly sourceId: string;
  readonly day: string;
  readonly at: string;
};

export type TopicInput = {
  readonly title: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly guardrails: readonly string[];
};

export type TopicPatch = Partial<TopicInput>;

export type SourceInput = {
  readonly kind: SourceKind;
  readonly title: string;
  readonly url: string;
  readonly watch: readonly WatchPreset[];
  readonly watchNote?: string;
};

export type SourcePatch = Partial<SourceInput>;

export type EntryInput = {
  readonly sourceId: string;
  readonly summary: string;
  readonly refUrl: string;
  readonly supersedes?: string;
  readonly attention?: AttentionStatus;
  readonly raw?: string;
};

export type SeenInput = {
  readonly sourceId: string;
  readonly error?: string;
};

export type EntryStatusFilter = EntryStatus | 'all';

// ════ Parecer (review) — veredito humano sobre um ou mais registros ════
// Só o humano grava (UI :3333). Não edita nem apaga registros: só anota.
// Só-acrescentar; mudar de ideia = parecer novo com `supersedes`.
export type SourceReview = {
  readonly id: string;
  readonly topicId: string;
  readonly at: string;
  readonly day: string;
  readonly entryIds: readonly string[];
  readonly verdict: string;
  readonly comment: string;
  readonly status: EntryStatus;
  readonly supersedes?: string;
  readonly supersededBy?: string;
};

export type ReviewRef = {
  readonly topicId: string;
  readonly day: string;
  readonly at: string;
};

export type ReviewInput = {
  readonly entryIds: readonly string[];
  readonly verdict: string;
  readonly comment: string;
  readonly supersedes?: string;
};

export type EntryQuery = {
  readonly day?: string;
  readonly source?: string;
  readonly since?: string;
  readonly status: EntryStatusFilter;
  readonly limit: number;
};

export type Parsed<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problems: readonly string[] };

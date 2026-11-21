// ════ Estudo — sessões temporárias publicadas pela IA e estudadas por você ════
// A IA escreve o conteúdo (seções); você escreve o progresso (perguntas,
// explicações, conferência). Nada vai para o KV: a sessão vive na memória do
// processo e some sozinha. O docmap nunca chama LLM.

export type StudyPhase = 'ask' | 'read' | 'explain' | 'check';

export type StudySectionKind = 'base' | 'reinforcement';

export type StudySection = {
  readonly id: string;
  readonly heading: string;
  /** Frases curtas. Um item entre ``` ... ``` vira bloco de código. */
  readonly body: readonly string[];
  /** Pontos essenciais: viram o gabarito da conferência. */
  readonly keyPoints: readonly string[];
  readonly kind: StudySectionKind;
  /** Por que a IA reforçou esta seção (só em reforços). */
  readonly reason?: string;
  readonly addedAt: string;
  readonly updatedAt: string;
};

export type SectionProgress = {
  readonly phase: StudyPhase;
  readonly question: string;
  readonly skipped: boolean;
  readonly explanation: string;
  readonly pasted: boolean;
  readonly peeks: number;
  /** Índices dos keyPoints que o usuário marcou como cobertos. */
  readonly covered: readonly number[];
  readonly updatedAt: string;
};

export type StudySession = {
  readonly id: string;
  readonly title: string;
  readonly order: readonly string[];
  readonly sections: Readonly<Record<string, StudySection>>;
  readonly progress: Readonly<Record<string, SectionProgress>>;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Muda a cada alteração, de conteúdo ou de progresso. */
  readonly rev: number;
  /** Muda só quando a IA publica ou edita conteúdo. */
  readonly contentRev: number;
};

export type SectionInput = {
  readonly id?: string;
  readonly heading: string;
  readonly body: readonly string[];
  readonly keyPoints: readonly string[];
  readonly reason?: string;
};

export type SectionPatch = {
  readonly heading?: string;
  readonly body?: readonly string[];
  readonly keyPoints?: readonly string[];
  readonly reason?: string;
};

export type PublishInput = {
  readonly title: string;
  readonly sections: readonly SectionInput[];
};

export type AddSectionsInput = {
  readonly sections: readonly SectionInput[];
  readonly afterId?: string;
};

export type ProgressPatch = {
  readonly phase?: StudyPhase;
  readonly question?: string;
  readonly skipped?: boolean;
  readonly explanation?: string;
  readonly pasted?: boolean;
  readonly peeks?: number;
  readonly covered?: readonly number[];
};

export type Parsed<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly problems: readonly string[] };

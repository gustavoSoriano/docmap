// Tag do vocabulário gerenciado — cadastro central de temas.
// O `id` é o slug estável (a MESMA forma gravada dentro dos registros);
// o `name` é o rótulo de exibição; a descrição dá contexto à IA e ao humano.
//
// O cadastro é camada de GESTÃO, não dependência de leitura: filtros, grafo e
// Arsenal continuam casando tags pelo slug dentro de cada registro. Uma tag
// em uso sem cadastro é uma "órfã" — segue válida até ser registrada.
export type TagOrigin = 'human' | 'ia';

export type Tag = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly origin: TagOrigin;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type CreateTagInput = {
  readonly name: string;
  readonly description?: string;
};

export type TagUsageKind =
  | 'agentchat'
  | 'favorite'
  | 'macro'
  | 'mock'
  | 'mock_collection'
  | 'monitor'
  | 'note'
  | 'podcast'
  | 'skill'
  | 'source_topic'
  | 'task'
  | 'trilha';

export type TagUsage = {
  readonly total: number;
  readonly byKind: Readonly<Partial<Record<TagUsageKind, number>>>;
};

export type TagWithUsage = Tag & { readonly uses: TagUsage };

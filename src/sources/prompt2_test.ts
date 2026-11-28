import { buildSourcesPrompt } from './prompt.ts';
import type { Source, SourceTopic } from './types.ts';
import { assert } from './test_helpers.ts';

const topic: SourceTopic = {
  id: 'abc',
  title: 't',
  description: '',
  tags: [],
  guardrails: [],
  createdAt: '',
  updatedAt: '',
};

const grid: Source = {
  id: 'g1',
  topicId: 'abc',
  kind: 'grid',
  title: 'spec do widget',
  url: 'https://grid.example.com/f/1',
  watch: ['conteudo', 'historico-de-versoes'],
  watchNote: 'só a seção de contrato',
  lastSeenAt: null,
  lastChangeAt: null,
  createdAt: '',
  updatedAt: '',
};

Deno.test('sources/prompt(recorder): observar por fonte, dica do grid, sem parecer', () => {
  const md = buildSourcesPrompt('recorder', topic, [grid], Date.now());
  assert(md.includes('observe SÓ: conteúdo, histórico de versões'), 'watch');
  assert(md.includes('NÃO deve ser registrado'), 'o resto não se registra');
  assert(md.includes('só a seção de contrato'), 'watchNote');
  assert(
    md.includes('grid-sharing:grid') && md.includes('não vinculante'),
    'dica grid',
  );
  assert(md.includes('context?role=recorder'), 'curl com role');
  assert(md.includes('NUNCA grava parecer'), 'não grava parecer');
});

Deno.test('sources/prompt(consumer): parecer é palavra final; role no curl', () => {
  const md = buildSourcesPrompt('consumer', topic, [grid], Date.now());
  assert(md.includes('## PARECER É A PALAVRA FINAL DO HUMANO'), 'seção');
  assert(md.includes('não reabra a discussão'), 'não reabre');
  assert(md.includes('contradiga um parecer vigente'), 'avisa contradição');
  assert(md.includes('context?role=consumer'), 'curl com role');
  assert(!md.includes('observe SÓ'), 'observar é da registradora');
  assert(!md.includes('`reviews`') || md.includes('reviews'), 'cita reviews');
});

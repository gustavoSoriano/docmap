import { withDefaultGuardrails } from './defaults.ts';
import { buildSourcesPrompt, parsePromptRole } from './prompt.ts';
import type { Source, SourceTopic } from './types.ts';
import { assert } from './test_helpers.ts';

const topic: SourceTopic = {
  id: 'abc',
  title: 'contrato-cupons',
  description: 'Contrato do widget.',
  tags: ['cupons'],
  guardrails: withDefaultGuardrails(['nunca citar valores internos']),
  createdAt: '',
  updatedAt: '',
};

const sources: Source[] = [{
  id: 's1',
  topicId: 'abc',
  kind: 'jira',
  title: 'ABC-123',
  url: 'https://jira.example.com/browse/ABC-123',
  lastSeenAt: null,
  lastChangeAt: null,
  createdAt: '',
  updatedAt: '',
}];

const SKILL_CURL = 'http://127.0.0.1:3334/skills/conversa-curta';

for (const role of ['recorder', 'consumer'] as const) {
  Deno.test(`sources/prompt(${role}): conversa curta e parada visível se 404`, () => {
    const md = buildSourcesPrompt(role, topic, sources, Date.now());
    assert(md.includes('curl') && md.includes(SKILL_CURL), 'curl da skill');
    assert(md.includes('404'), 'cita o 404');
    assert(md.includes('**PARE**'), 'manda parar');
    assert(md.includes('NUNCA siga sem o padrão em silêncio'), 'sem silêncio');
    assert(md.includes('duas frases curtas'), 'duas frases curtas');
    assert(md.includes(sources[0].url), 'lista a fonte com link');
    assert(md.includes('nunca citar valores internos'), 'guardrail do usuário');
  });
}

Deno.test('sources/prompt(recorder): somente leitura é a regra nº 1', () => {
  const md = buildSourcesPrompt('recorder', topic, sources, Date.now());
  const readOnly = md.indexOf('SOMENTE LEITURA');
  assert(readOnly > 0 && readOnly < md.indexOf('Passo 0'), 'vem antes de tudo');
  assert(md.includes('NÃO EXECUTE e avise o humano'), 'na dúvida não executa');
  assert(md.includes('"supersedes"'), 'explica supersedes');
  assert(md.includes('/seen'), 'explica seen');
  assert(md.includes('NUNCA altere RFC'), 'não altera RFC/código');
  assert(!md.includes('AVISE, NUNCA ESCONDA'), 'não avisa contradição');
  assert(
    md.includes('O aviso ao humano fica com as sessões de consumo'),
    'papel',
  );
  assert(md.includes('Sinalize o que pede atenção'), 'explica attention');
});

Deno.test('sources/prompt(consumer): contradição em seção própria', () => {
  const md = buildSourcesPrompt('consumer', topic, sources, Date.now());
  assert(md.includes('## CONTRADIÇÃO: AVISE, NUNCA ESCONDA'), 'seção');
  assert(md.includes('diga "não sei"'), 'sem evidência, não sei');
  assert(!md.includes('Somente leitura nas fontes'), 'travado é do registro');
});

Deno.test('sources/prompt: role inválido é recusado', () => {
  assert(parsePromptRole(null).ok, 'sem role = recorder');
  assert(!parsePromptRole('admin').ok, 'admin recusado');
});

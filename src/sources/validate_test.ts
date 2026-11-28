import { LIMITS } from './limits.ts';
import { parseEntryInput, parseEntryQuery } from './validate-entry.ts';
import { parseSourceInput } from './validate-source.ts';
import { parseTopicInput } from './validate-topic.ts';
import { assert, assertEquals } from './test_helpers.ts';

const okEntry = {
  sourceId: 's1',
  summary: 'Contrato v2 publicado.',
  refUrl: 'https://example.com/doc#v2',
};

Deno.test('sources/validate: refUrl é obrigatório', () => {
  const { refUrl: _omit, ...noLink } = okEntry;
  const parsed = parseEntryInput(noLink);
  assert(!parsed.ok, 'sem refUrl deveria falhar');
  assert(
    parsed.problems.some((p) => p.startsWith('refUrl é obrigatório')),
    `problems: ${parsed.problems.join(' | ')}`,
  );
});

Deno.test('sources/validate: refUrl precisa ser http(s) válido', () => {
  for (const refUrl of ['ftp://x.com/a', 'javascript:alert(1)', 'não é url']) {
    const parsed = parseEntryInput({ ...okEntry, refUrl });
    assert(!parsed.ok, `${refUrl} deveria falhar`);
    assert(
      parsed.problems.some((p) => p.includes('URL http(s) válida')),
      `problems de ${refUrl}: ${parsed.problems.join(' | ')}`,
    );
  }
  assert(parseEntryInput(okEntry).ok, 'entrada válida deveria passar');
});

Deno.test('sources/validate: summary acima do teto vira problema', () => {
  const summary = 'a'.repeat(LIMITS.summary + 1);
  const parsed = parseEntryInput({ ...okEntry, summary });
  assert(!parsed.ok, 'summary longo deveria falhar');
  assert(
    parsed.problems.some((p) => p.includes(`passa de ${LIMITS.summary}`)),
    `problems: ${parsed.problems.join(' | ')}`,
  );
  const exact = parseEntryInput({ ...okEntry, summary: 'b'.repeat(280) });
  assert(exact.ok, '280 caracteres cabem');
});

Deno.test('sources/validate: acumula todos os problemas de uma vez', () => {
  const parsed = parseEntryInput({ summary: '', raw: 42 });
  assert(!parsed.ok, 'deveria falhar');
  assertEquals(parsed.problems.length, 4, 'sourceId, summary, refUrl, raw');
});

Deno.test('sources/validate: tema normaliza tags e exige título', () => {
  const parsed = parseTopicInput({ title: 'X', tags: ['Programação', 'x y'] });
  assert(parsed.ok, 'tema válido');
  assertEquals(parsed.value.tags, ['programacao', 'x-y']);
  assert(!parseTopicInput({ tags: [] }).ok, 'sem título deveria falhar');
});

Deno.test('sources/validate: fonte exige kind conhecido e url http(s)', () => {
  const bad = parseSourceInput({ kind: 'email', title: 't', url: 'x' });
  assert(!bad.ok, 'deveria falhar');
  assertEquals(bad.problems.length, 2, 'kind e url');
});

Deno.test('sources/validate: filtros inválidos viram 422, não são ignorados', () => {
  const q = parseEntryQuery(
    new URLSearchParams('day=25/11&since=ontem&status=velho&limit=0'),
  );
  assert(!q.ok, 'deveria falhar');
  assertEquals(q.problems.length, 4, 'day, since, status, limit');
  const ok = parseEntryQuery(new URLSearchParams('status=all&day=2026-11-25'));
  assert(ok.ok && ok.value.status === 'all', 'status=all aceito');
});

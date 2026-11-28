import { LIMITS } from './limits.ts';
import { parseSourceInput, parseSourcePatch } from './validate-source.ts';
import { watchOrDefault } from './validate-watch.ts';
import { assert, assertEquals } from './test_helpers.ts';

const base = {
  kind: 'grid',
  title: 'spec',
  url: 'https://grid.example.com/f/1',
};

Deno.test('sources/watch: kind grid é aceito e watch ausente vira conteudo', () => {
  const parsed = parseSourceInput(base);
  assert(parsed.ok, 'grid deveria ser válido');
  assertEquals(parsed.value.watch, ['conteudo']);
});

Deno.test('sources/watch: presets em ordem canônica, sem repetir', () => {
  const parsed = parseSourceInput({
    ...base,
    watch: ['anexos', 'conteudo', 'anexos'],
    watchNote: 'só o time de back',
  });
  assert(parsed.ok, 'válido');
  assertEquals(parsed.value.watch, ['conteudo', 'anexos']);
  assertEquals(parsed.value.watchNote, 'só o time de back');
});

Deno.test('sources/watch: lista vazia, preset desconhecido e nota longa = 422', () => {
  for (const watch of [[], ['tudo'], 'conteudo']) {
    const parsed = parseSourceInput({ ...base, watch });
    assert(!parsed.ok, `watch ${JSON.stringify(watch)} deveria falhar`);
  }
  const long = parseSourceInput({
    ...base,
    watchNote: 'x'.repeat(LIMITS.watchNote + 1),
  });
  assert(!long.ok && long.problems[0].includes('watchNote'), 'nota longa');
  const patch = parseSourcePatch({ watch: ['comentarios'] });
  assert(
    patch.ok && patch.value.watch?.[0] === 'comentarios',
    'patch de watch',
  );
});

Deno.test('sources/watch: fonte antiga sem campo lê como conteudo', () => {
  assertEquals(watchOrDefault(undefined), ['conteudo']);
  assertEquals(watchOrDefault([]), ['conteudo']);
});

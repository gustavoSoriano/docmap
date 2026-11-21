import { studyHandler } from './handler.ts';
import { LIMITS } from './limits.ts';
import { resetStudyForTests, sweepIdle } from './sessions.ts';
import { levelOf, signalsOf } from './progress.ts';
import { slugify } from './build.ts';
import { parseProgress } from './validate-progress.ts';
import type { SectionProgress } from './types.ts';

const assert: (condition: unknown, message: string) => asserts condition = (
  condition,
  message,
) => {
  if (!condition) throw new Error(message);
};

const api = studyHandler('api');
const ui = studyHandler('ui');

type Side = typeof api;

const call = (
  side: Side,
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> => {
  const url = new URL(`http://127.0.0.1:3334${path}`);
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  return side(new Request(url, init), url);
};

// Helper de teste: o formato da resposta é verificado pelos asserts de cada caso.
// deno-lint-ignore no-explicit-any
const asJson = async (res: Response): Promise<any> => await res.json();

const section = (heading: string, extra: Record<string, unknown> = {}) => ({
  heading,
  body: ['Frase curta.'],
  keyPoints: ['Ponto a', 'Ponto b'],
  ...extra,
});

const publish = async (sections = [section('Cache'), section('Fila')]) => {
  const res = await call(api, 'POST', '/study', { title: 'Tema', sections });
  assert(res.status === 201, `publicar deveria dar 201, deu ${res.status}`);
  return await asJson(res);
};

const fresh = async (fn: () => Promise<void>) => {
  resetStudyForTests();
  try {
    await fn();
  } finally {
    resetStudyForTests();
  }
};

Deno.test('publica, lista e lê o detalhe com progresso em branco', () =>
  fresh(async () => {
    const created = await publish();
    assert(
      created.sections.join() === 'cache,fila',
      'ids viram slug do título',
    );
    assert(created.deepLink.endsWith(`#study/${created.id}`), 'deepLink');

    const list = await asJson(await call(ui, 'GET', '/study'));
    assert(list.length === 1 && list[0].total === 2, 'lista com 1 sessão');

    const detail = await asJson(await call(ui, 'GET', `/study/${created.id}`));
    assert(detail.sections[0].progress.phase === 'ask', 'começa em ask');
    assert(detail.summary.checked === 0, 'nada conferido ainda');
  }));

Deno.test('payload inválido volta 422 com a lista de problemas', () =>
  fresh(async () => {
    const res = await call(api, 'POST', '/study', {
      title: '',
      sections: [{ heading: 'x', body: [], keyPoints: ['a'] }],
    });
    assert(res.status === 422, 'esperava 422');
    const out = await asJson(res);
    assert(out.problems.length >= 2, 'título e body vazios são problemas');

    const bad = await call(api, 'POST', '/study', '{nao-e-json');
    assert(bad.status === 400, 'JSON quebrado deve dar 400, não ser engolido');
  }));

Deno.test('ids explícitos repetidos dão 409; derivados não colidem', () =>
  fresh(async () => {
    const dup = await call(api, 'POST', '/study', {
      title: 'T',
      sections: [section('A', { id: 'x' }), section('B', { id: 'x' })],
    });
    assert(dup.status === 409, 'id repetido deve dar 409');
    const created = await publish([section('Mesmo'), section('Mesmo')]);
    assert(created.sections.join() === 'mesmo,mesmo-2', 'slug sem colisão');
  }));

Deno.test('a UI não escreve conteúdo e a IA não escreve progresso', () =>
  fresh(async () => {
    const created = await publish();
    const aiOnUi = await call(ui, 'POST', '/study', {
      title: 'x',
      sections: [section('A')],
    });
    assert(aiOnUi.status === 403, 'UI não publica');
    const progOnApi = await call(
      api,
      'PUT',
      `/study/${created.id}/progress/cache`,
      { phase: 'read' },
    );
    assert(progOnApi.status === 403, 'IA não grava progresso');
    const delOnApi = await call(api, 'DELETE', `/study/${created.id}`);
    assert(delOnApi.status === 403, 'IA não descarta a sessão do usuário');
  }));

Deno.test('progresso: grava, filtra índices inválidos e a IA lê', () =>
  fresh(async () => {
    const { id } = await publish();
    const put = await call(ui, 'PUT', `/study/${id}/progress/cache`, {
      phase: 'check',
      question: 'Por que o cache expira?',
      explanation: 'Porque dados velhos enganam.',
      covered: [1, 1, 0, 9],
      peeks: 2,
    });
    assert(put.status === 200, 'gravar progresso');
    const out = await asJson(put);
    assert(out.progress.covered.join() === '0,1', 'dedup, ordena e filtra');

    const seen = await asJson(await call(api, 'GET', `/study/${id}`));
    const cache = seen.sections[0];
    assert(cache.status.level === 'strong', '2 de 2 é forte');
    assert(cache.status.signals.includes('peeked'), 'espiada vira sinal');
    assert(cache.progress.explanation.includes('velhos'), 'IA lê a explicação');
  }));

Deno.test('seção fraca aparece em summary.needs com o que faltou', () =>
  fresh(async () => {
    const { id } = await publish();
    await call(ui, 'PUT', `/study/${id}/progress/fila`, {
      phase: 'check',
      covered: [0],
    });
    const detail = await asJson(await call(api, 'GET', `/study/${id}`));
    const need = detail.summary.needs[0];
    assert(need.sectionId === 'fila', 'fila precisa de reforço');
    assert(need.missed.join() === 'Ponto b', 'faltou o ponto b');
    assert(need.level === 'partial', '1 de 2 é parcial');
  }));

Deno.test('a IA reforça no meio da ordem e edita uma seção', () =>
  fresh(async () => {
    const { id } = await publish();
    const add = await call(api, 'POST', `/study/${id}/sections`, {
      afterId: 'cache',
      sections: [section('Reforço de cache', { reason: 'Faltou o TTL' })],
    });
    assert(add.status === 201, 'reforço publicado');
    const out = await asJson(add);
    assert(out.order.join() === 'cache,reforco-de-cache,fila', 'ordem');

    const detail = await asJson(await call(ui, 'GET', `/study/${id}`));
    assert(detail.sections[1].kind === 'reinforcement', 'kind do reforço');

    const edit = await call(api, 'PUT', `/study/${id}/sections/fila`, {
      body: ['Nova frase.'],
    });
    assert(edit.status === 200, 'edição');
    const bad = await call(api, 'POST', `/study/${id}/sections`, {
      afterId: 'nao-existe',
      sections: [section('X')],
    });
    assert(bad.status === 422, 'afterId inexistente');
  }));

Deno.test('wait: devolve na hora se já mudou e acorda quando muda', () =>
  fresh(async () => {
    const { id, rev } = await publish();
    const now = await asJson(
      await call(api, 'GET', `/study/${id}/wait?since=0&wait=5`),
    );
    assert(now.changed === true, 'rev atual > since devolve já');

    const pending = call(api, 'GET', `/study/${id}/wait?since=${rev}&wait=5`);
    await new Promise((r) => setTimeout(r, 30));
    await call(ui, 'PUT', `/study/${id}/progress/cache`, { phase: 'read' });
    const woke = await asJson(await pending);
    assert(woke.changed === true, 'progresso do usuário acorda a IA');
    assert(woke.sections[0].progress.phase === 'read', 'traz o novo estado');

    const quiet = await asJson(
      await call(api, 'GET', `/study/${id}/wait?since=${woke.rev}&wait=0`),
    );
    assert(quiet.changed === false, 'sem mudança, sem payload pesado');
  }));

Deno.test('sessão parada some; o teto descarta a mais antiga', () =>
  fresh(async () => {
    const { id } = await publish();
    assert(sweepIdle(Date.now() + LIMITS.idleMs + 1000) === 1, 'idle varrido');
    assert((await call(ui, 'GET', `/study/${id}`)).status === 404, 'sumiu');

    const first = await publish();
    for (let i = 0; i < LIMITS.sessions; i += 1) await publish();
    const gone = await call(ui, 'GET', `/study/${first.id}`);
    assert(gone.status === 404, 'a mais antiga saiu quando passou do teto');
    const list = await asJson(await call(ui, 'GET', '/study'));
    assert(list.length === LIMITS.sessions, 'teto respeitado');
  }));

Deno.test('descartar e recomeçar são do usuário', () =>
  fresh(async () => {
    const { id } = await publish();
    await call(ui, 'PUT', `/study/${id}/progress/cache`, { phase: 'check' });
    await call(ui, 'DELETE', `/study/${id}/progress`);
    const detail = await asJson(await call(ui, 'GET', `/study/${id}`));
    assert(detail.sections[0].progress.phase === 'ask', 'progresso zerado');
    const del = await asJson(await call(ui, 'DELETE', `/study/${id}`));
    assert(del.ok === true, 'descartou');
    assert((await call(ui, 'GET', `/study/${id}`)).status === 404, '404');
  }));

Deno.test('export em markdown e instrução para a IA', () =>
  fresh(async () => {
    const { id } = await publish();
    await call(ui, 'PUT', `/study/${id}/progress/cache`, {
      phase: 'check',
      explanation: 'Do meu jeito.',
      covered: [0],
    });
    const md = await (await call(ui, 'GET', `/study/${id}/export`)).text();
    assert(md.includes('Do meu jeito.'), 'explicação no export');
    assert(md.includes('- [x] Ponto a'), 'ponto coberto marcado');
    assert(md.includes('- [ ] Ponto b'), 'ponto faltante aberto');

    const prompt = await (await call(api, 'GET', '/study/prompt')).text();
    assert(prompt.includes('POST http') || prompt.includes('/study'), 'prompt');
    assert(prompt.includes(`/wait?since=`), 'ensina o long-poll');
  }));

Deno.test('funções puras: nota, sinais, slug e validação de progresso', () => {
  assert(levelOf(0.8) === 'strong' && levelOf(0.4) === 'partial', 'níveis');
  assert(levelOf(0.39) === 'weak', 'abaixo de 40% é fraca');
  assert(slugify('Contrato da API: ação!') === 'contrato-da-api-acao', 'slug');
  const p: SectionProgress = {
    phase: 'check',
    question: 'Por que?',
    skipped: false,
    explanation: '',
    pasted: true,
    peeks: 1,
    covered: [],
    updatedAt: '',
  };
  const s = signalsOf(p);
  for (const k of ['short-question', 'peeked', 'pasted', 'empty-explanation']) {
    assert(s.includes(k), `sinal ${k}`);
  }
  assert(!parseProgress({ phase: 'x' }).ok, 'fase inválida');
  assert(!parseProgress({ peeks: -1 }).ok, 'peeks negativo');
  assert(parseProgress({ covered: [0, 2] }).ok, 'covered válido');
});

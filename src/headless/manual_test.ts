import { headlessHandler } from './handler.ts';
import {
  headlessCapabilities,
  renderHeadlessManual,
  selectHeadlessFeatures,
} from './manual.ts';

const assert: (
  condition: unknown,
  message: string,
) => asserts condition = (condition, message) => {
  if (!condition) throw new Error(message);
};

const request = (path: string): Response => {
  const url = new URL(`http://127.0.0.1:3334${path}`);
  return headlessHandler(new Request(url), url);
};

Deno.test('headless capabilities expose feature discovery', () => {
  const caps = headlessCapabilities();
  assert(caps.name === 'docmap-headless-api', 'nome incorreto');
  assert(
    caps.endpoints.manual === '/headless/manual',
    'manualUrl principal ausente',
  );
  assert(
    caps.filters.feature.includes('notes'),
    'notes deveria ser feature filtravel',
  );
});

Deno.test('headless manual can be filtered by feature', () => {
  const manual = renderHeadlessManual({ features: ['podcasts'] });
  assert(
    manual.includes('## Podcasts'),
    'manual filtrado deveria conter podcasts',
  );
  assert(
    !manual.includes('## Chats'),
    'manual filtrado nao deveria conter chats',
  );
});

Deno.test('macro manual documents collections and composed execution', () => {
  const manual = renderHeadlessManual({ features: ['macros'] });
  assert(
    manual.includes('/macros/collections'),
    'manual de macros deveria documentar collections',
  );
  assert(
    manual.includes('run_macro') && manual.includes('runMacro'),
    'manual de macros deveria documentar helpers de composição',
  );
  assert(
    manual.includes('inputLabel') && manual.includes('DOCMAP_INPUT'),
    'manual de macros deveria documentar parametro unico',
  );
  assert(
    manual.includes('macro_not_found'),
    'manual de macros deveria documentar erro de referência ausente',
  );
});

Deno.test('skills manual documents headless POST and PUT', () => {
  const manual = renderHeadlessManual({ features: ['skills'] });
  assert(manual.includes('## Skills'), 'manual deveria conter skills');
  assert(
    manual.includes('| POST | `/skills` |'),
    'manual deveria documentar criacao de skills',
  );
  assert(
    manual.includes('| PUT | `/skills/:nameOrId` |'),
    'manual deveria documentar edicao de skills',
  );
  assert(
    !manual.includes('## Skills (read-only)'),
    'manual nao deveria marcar skills como read-only',
  );
});

Deno.test('headless role selection resolves features', () => {
  const selected = selectHeadlessFeatures({ features: ['notes'] });
  assert(
    selected.map((feature) => feature.id).includes('notes'),
    'notes deveria ser selecionado por feature',
  );
});

Deno.test('trilhas manual documents nodes and edges', () => {
  const manual = renderHeadlessManual({ features: ['trilhas'] });
  assert(
    manual.includes('## Trilhas'),
    'manual deveria conter trilhas',
  );
  assert(
    manual.includes('/trilhas/:id/nodes'),
    'manual deveria documentar nós',
  );
  assert(
    manual.includes('/trilhas/:id/edges'),
    'manual deveria documentar arestas',
  );
  assert(
    manual.includes('/trilhas/:id/next'),
    'manual deveria documentar next',
  );
  assert(
    manual.includes('heartbeat'),
    'manual deveria documentar heartbeat',
  );
  assert(
    manual.includes('/trilhas/:id/events'),
    'manual deveria documentar eventos',
  );
});

Deno.test('headless handler returns markdown by default', async () => {
  const res = request('/headless/manual?feature=canvas');
  assert(res.status === 200, 'status deveria ser 200');
  assert(
    res.headers.get('content-type')?.includes('text/markdown'),
    'content-type deveria ser markdown',
  );
  const body = await res.text();
  assert(body.includes('## Canvas'), 'body deveria conter canvas');
  assert(!body.includes('## Podcasts'), 'body nao deveria conter podcasts');
});

Deno.test('headless handler returns short bootstrap', async () => {
  const res = request('/headless/bootstrap');
  assert(res.status === 200, 'status deveria ser 200');
  const body = await res.text();
  assert(
    body.includes('/headless/capabilities'),
    'bootstrap deveria apontar capabilities',
  );
  assert(
    !body.includes('## Podcasts'),
    'bootstrap nao deveria incluir manual completo',
  );
});

Deno.test('headless handler returns json when requested', async () => {
  const res = request('/headless/manual?feature=notes&format=json');
  const body = await res.json();
  assert(res.status === 200, 'status deveria ser 200');
  assert(
    body.selectedFeatures.includes('notes'),
    'json deveria listar feature selecionada',
  );
  assert(
    body.markdown.includes('## Notas'),
    'json deveria incluir markdown renderizado',
  );
});

Deno.test('canvas manual teaches tabs: focus, pinning, echo and errors', () => {
  const manual = renderHeadlessManual({ features: ['canvas'] });
  for (
    const needle of [
      '### Abas (leia antes de ler ou desenhar)',
      'GET /canvas/tabs',
      'focus.tabId',
      'resolvedBy',
      'tab_not_found',
      'tab_required',
      'tab_broken',
      'tab_too_large',
      'X-Canvas-Stale',
      'screen.canvasTab',
      'mode=replace',
      '?all=1',
      'Breaking change (v15)',
      'http://127.0.0.1:3334/canvas/shapes',
    ]
  ) {
    assert(manual.includes(needle), `manual de canvas deveria citar ${needle}`);
  }
  assert(!manual.includes('restart limpa'), 'canvas não é mais efêmero');
  assert(
    !manual.includes('docmap-canvas-<data>'),
    'nome do arquivo exportado é docmap-blueprint-…',
  );
});

Deno.test('bootstrap points agents to canvas tabs', async () => {
  const body = await request('/headless/bootstrap').text();
  assert(body.includes('GET /canvas/tabs'), 'bootstrap deveria citar as abas');
});

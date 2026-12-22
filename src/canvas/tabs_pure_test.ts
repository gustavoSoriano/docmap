// Partes puras das abas: caminhos (anti traversal), índice, foco e resolução.

import { deriveFocus } from './focus.ts';
import { isTabId, newTabId, tabFilePath, tabIdFromFileName } from './tab-path.ts';
import { resolveTab } from './tab-resolve.ts';
import {
  addTab,
  defaultIndex,
  freeTitle,
  MAX_TABS,
  removeTab,
  renameTab,
  type TabsIndex,
  validateTitle,
} from './tabs-index.ts';
import { parseIndex, withOrphans } from './tabs-index-parse.ts';

const assert: (c: unknown, m?: string) => asserts c = (c, m = 'falhou') => {
  if (!c) throw new Error(m);
};
const eq = (a: unknown, e: unknown): void => {
  if (JSON.stringify(a) !== JSON.stringify(e)) {
    throw new Error(`esperado ${JSON.stringify(e)}, recebido ${JSON.stringify(a)}`);
  }
};

const NOW = '2026-12-02T12:00:00.000Z';
const paths = { mainFile: '/d/canvas/board.json', baseDir: '/d/canvas' };

const two = (): TabsIndex => {
  const r = addTab(defaultIndex(NOW), { id: 't-3f2a9c01', title: 'Pagamentos', createdAt: NOW });
  assert('index' in r, 'addTab');
  return r.index;
};

Deno.test('tab-path: só main ou t-<8 hex>; nada vira caminho fora da pasta', () => {
  for (const ok of ['main', 't-3f2a9c01', newTabId()]) assert(isTabId(ok), ok);
  for (const bad of ['', 'Main', 't-3F2A9C01', 't-123', '../board', 't-3f2a9c01/../x', 'main.json', 't-3f2a9c0g']) {
    assert(!isTabId(bad), `deveria recusar ${bad}`);
  }
  eq(tabFilePath(paths, 'main'), '/d/canvas/board.json');
  eq(tabFilePath(paths, 't-3f2a9c01'), '/d/canvas/tabs/t-3f2a9c01.json');
  let threw = false;
  try {
    tabFilePath(paths, '../../etc/passwd');
  } catch {
    threw = true;
  }
  assert(threw, 'id inválido deveria lançar antes de virar caminho');
  eq(tabIdFromFileName('t-3f2a9c01.json'), 't-3f2a9c01');
  eq(tabIdFromFileName('t-3f2a9c01.json.tmp'), null);
  eq(tabIdFromFileName('main.json'), null);
});

Deno.test('tabs-index: título 1–60, único sem diferenciar maiúsculas', () => {
  const index = two();
  eq('error' in validateTitle('  ', index) && validateTitle('  ', index), {
    error: 'invalid_title',
    message: 'title deve ter de 1 a 60 caracteres',
  });
  assert('error' in validateTitle('x'.repeat(61), index), '61 chars');
  const clash = validateTitle('PAGAMENTOS', index);
  assert('error' in clash && clash.error === 'title_taken', 'duplicado');
  eq(validateTitle('Pagamentos', index, 't-3f2a9c01'), { title: 'Pagamentos' });
  eq(validateTitle('  Nova   aba ', index), { title: 'Nova aba' });
  eq(freeTitle('Pagamentos', index), 'Pagamentos 2');
});

Deno.test('tabs-index: limite de abas, renomear e remover', () => {
  let index = defaultIndex(NOW);
  for (let i = 1; i < MAX_TABS; i++) {
    const r = addTab(index, { id: `t-${String(i).padStart(8, '0')}`, title: `Aba ${i}`, createdAt: NOW });
    assert('index' in r, `aba ${i}`);
    index = r.index;
  }
  const over = addTab(index, { id: 't-ffffffff', title: 'Demais', createdAt: NOW });
  assert('error' in over && over.error === 'tab_limit', 'limite');
  const renamed = renameTab(two(), 't-3f2a9c01', 'Cobrança');
  assert('index' in renamed && renamed.index.tabs[1].title === 'Cobrança', 'renomeia');
  const last = removeTab(defaultIndex(NOW), 'main');
  assert('error' in last && last.error === 'last_tab', 'recusa a última');
  const focused = { ...two(), lastFocusedTabId: 't-3f2a9c01' };
  const removed = removeTab(focused, 't-3f2a9c01');
  assert('index' in removed, 'remove');
  eq(removed.index.lastFocusedTabId, 'main');
});

Deno.test('tabs-index: parse recusa lixo e conserta último foco inválido', () => {
  assert('error' in parseIndex(null), 'null');
  assert('error' in parseIndex({ version: 2, tabs: [] }), 'versão');
  assert('error' in parseIndex({ version: 1, tabs: [{ id: '../x', title: 'a', createdAt: NOW }] }), 'id');
  const dup = { id: 'main', title: 'a', createdAt: NOW };
  assert('error' in parseIndex({ version: 1, tabs: [dup, dup] }), 'repetido');
  const ok = parseIndex({ version: 1, tabs: [dup], lastFocusedTabId: 't-00000000' });
  assert('index' in ok && ok.index.lastFocusedTabId === 'main', 'foco cai na primeira');
});

Deno.test('tabs-index: órfãs voltam como "Recuperada <id>" mesmo acima do limite', () => {
  const index = withOrphans(defaultIndex(NOW), ['main', 't-0000000a'], NOW);
  eq(index.tabs.map((t) => t.title), ['Principal', 'Recuperada t-0000000a']);
});

Deno.test('focus: tela visível com input mais recente vence; sem tela, último foco', () => {
  const now = 100_000;
  const none = deriveFocus([], 'main', now);
  eq([none.tabId, none.source, none.shown], ['main', 'last', false]);
  const hidden = deriveFocus([{ tabId: 't-1', shown: false, lastInputAt: now }], 'main', now);
  eq([hidden.tabId, hidden.source], ['main', 'last']);
  eq(hidden.screens, [{ tabId: 't-1', shown: false }]);
  const f = deriveFocus([
    { tabId: 'a', shown: true, lastInputAt: now - 60_000 },
    { tabId: 'b', shown: true, lastInputAt: now - 1_000 },
    { tabId: null, shown: true, lastInputAt: now },
  ], 'main', now);
  eq([f.tabId, f.source, f.shown, f.ambiguous], ['b', 'screen', true, false]);
  eq(f.since, new Date(now - 1_000).toISOString());
});

Deno.test('focus: duas telas visíveis em abas diferentes com input recente = ambíguo', () => {
  const now = 100_000;
  const f = deriveFocus([
    { tabId: 'a', shown: true, lastInputAt: now - 5_000 },
    { tabId: 'b', shown: true, lastInputAt: now - 2_000 },
  ], 'main', now);
  assert(f.ambiguous && f.tabId === 'b', 'ambíguo, foco na mais recente');
  const same = deriveFocus([
    { tabId: 'a', shown: true, lastInputAt: now - 5_000 },
    { tabId: 'a', shown: true, lastInputAt: now - 2_000 },
  ], 'main', now);
  assert(!same.ambiguous, 'mesma aba não é ambíguo');
});

Deno.test('resolve: explícito vence; sem tab usa o foco; inexistente lista as abas', () => {
  const index = two();
  const byParam = resolveTab('t-3f2a9c01', index, 'main');
  assert('tab' in byParam && byParam.resolvedBy === 'param', 'param');
  const byFocus = resolveTab(null, index, 't-3f2a9c01');
  assert('tab' in byFocus && byFocus.tab.id === 't-3f2a9c01' && byFocus.resolvedBy === 'focus', 'foco');
  const missing = resolveTab('t-1234abcd', index, 'main');
  assert('status' in missing && missing.status === 404, '404');
  eq(missing.body.error, 'tab_not_found');
  assert(missing.body.message.includes('t-3f2a9c01 (Pagamentos)'), missing.body.message);
  eq(missing.body.tabs?.length, 2);
});

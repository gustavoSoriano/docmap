import {
  headlessCapabilities,
  renderHeadlessManual,
} from '../headless/manual.ts';
import { assert } from './test_helpers.ts';

Deno.test('sources/manual: feature registrada e trecho filtrável', () => {
  const caps = headlessCapabilities();
  assert(caps.filters.feature.includes('sources'), 'sources nas capabilities');
  const manual = renderHeadlessManual({ features: ['sources'] });
  assert(manual.includes('## Fontes'), 'seção de fontes');
  assert(!manual.includes('## Podcasts'), 'filtro não vaza outras seções');
  assert(manual.includes('?role=consumer'), 'documenta os dois prompts');
  assert(manual.includes('/sources/topics/:id/seen'), 'documenta seen');
});

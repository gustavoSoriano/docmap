import { addUtterance, newVoiceSession } from './queue.ts';
import { parseVoiceScreen } from './screen.ts';

const assert: (c: unknown, m: string) => asserts c = (c, m) => {
  if (!c) throw new Error(m);
};

const header = (v: unknown) => encodeURIComponent(JSON.stringify(v));

Deno.test('X-Voice-Screen: carimba modo e aba do blueprint (com acento)', () => {
  const s = parseVoiceScreen(
    header({ mode: 'canvas', canvasTab: { id: 't-3f2a9c01', title: 'Cobrança' } }),
  );
  assert(s?.canvasTab?.title === 'Cobrança', 'título com acento');
  assert(parseVoiceScreen(null) === null, 'sem header = null');
  assert(parseVoiceScreen(header({ mode: 'notes' }))?.canvasTab === null, 'sem aba');
  for (const bad of ['{quebrado', header({ mode: 'X Y' }), header({ mode: 'canvas', canvasTab: { id: '../x', title: 'a' } })]) {
    let threw = false;
    try {
      parseVoiceScreen(bad);
    } catch {
      threw = true;
    }
    assert(threw, `deveria recusar ${bad}`);
  }
});

Deno.test('fala nasce com a tela do momento em que foi dita', () => {
  const screen = { mode: 'canvas', canvasTab: { id: 'main', title: 'Principal' } };
  const r = addUtterance(newVoiceSession('t', 0), { clientId: 'a', text: 'olha o canvas', screen }, 1);
  assert(r.ok && r.session.utterances[0].screen?.canvasTab?.id === 'main', 'screen gravado');
  const plain = addUtterance(newVoiceSession('t', 0), { clientId: 'b', text: 'oi' }, 1);
  assert(plain.ok && plain.session.utterances[0].screen === null, 'sem tela = null');
});

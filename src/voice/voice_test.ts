import { voiceHandler } from './handler.ts';
import { cleanTranscript } from './model.ts';
import { splitSentences } from './speech-text.ts';
import {
  ackAgent,
  addChunk,
  addUtterance,
  endSession,
  markDelivered,
  newVoiceSession,
  startRecording,
  stopRecording,
} from './queue.ts';
import {
  commitVoice,
  getVoice,
  resetVoiceForTests,
  startVoice,
} from './session.ts';

const assert: (condition: unknown, message: string) => asserts condition = (
  condition,
  message,
) => {
  if (!condition) throw new Error(message);
};

const api = voiceHandler('api');
const ui = voiceHandler('ui');

const call = (
  side: typeof api,
  method: string,
  path: string,
  body?: unknown,
) => {
  const url = new URL(`http://127.0.0.1:3334${path}`);
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  return side(new Request(url, init), url);
};

// deno-lint-ignore no-explicit-any
const asJson = async (res: Response): Promise<any> => await res.json();

/** Simula a tela: fala já transcrita entra na fila. */
const say = (clientId: string, text: string): number => {
  const s = getVoice();
  assert(s, 'sem ligação');
  const r = addUtterance(s, { clientId, text }, Date.now());
  assert(r.ok, `fala recusada: ${!r.ok && r.code}`);
  commitVoice(r.session);
  return r.seq;
};

const fresh = (fn: () => Promise<void>) => async () => {
  resetVoiceForTests();
  startVoice();
  try {
    await fn();
  } finally {
    resetVoiceForTests();
  }
};

Deno.test('fila: seq cresce na ordem e reenvio com o mesmo clientId não duplica', () => {
  const s0 = newVoiceSession('t', 0);
  const a = addUtterance(s0, { clientId: 'a', text: 'oi' }, 1);
  assert(a.ok && a.seq === 1, 'primeira fala deveria ter seq 1');
  const b = addUtterance(a.session, { clientId: 'b', text: 'tudo bem?' }, 2);
  assert(b.ok && b.seq === 2, 'segunda fala deveria ter seq 2');
  const again = addUtterance(b.session, { clientId: 'a', text: 'oi' }, 3);
  assert(
    again.ok && again.seq === 1,
    'reenvio deveria devolver o seq original',
  );
  assert(again.session.utterances.length === 2, 'reenvio não pode duplicar');
});

Deno.test('fila: after maior que o entregue não confirma fala que a IA não viu', () => {
  let s = newVoiceSession('t', 0);
  const a = addUtterance(s, { clientId: 'a', text: 'um' }, 1);
  assert(a.ok, 'fala a');
  s = markDelivered(a.session, a.seq);
  const b = addUtterance(s, { clientId: 'b', text: 'dois' }, 2);
  assert(b.ok, 'fala b');
  s = ackAgent(b.session, 99, 3);
  assert(
    s.agentCursor === 1,
    `cursor deveria parar em 1, ficou ${s.agentCursor}`,
  );
});

Deno.test('fila: resposta a fala antiga vira stale; ligação encerrada recusa', () => {
  let s = newVoiceSession('t', 0);
  for (const id of ['a', 'b']) {
    const r = addUtterance(s, { clientId: id, text: id }, 1);
    assert(r.ok, 'fala');
    s = r.session;
  }
  const old = addChunk(s, { id: 'c1', text: 'resposta', replyTo: 1 }, 2);
  assert(
    !old.ok && old.code === 'stale',
    'resposta à fala 1 deveria ser stale',
  );
  const ok = addChunk(s, { id: 'c2', text: 'resposta', replyTo: 2 }, 2);
  assert(ok.ok, 'resposta à fala mais nova deveria entrar');
  const ended = addChunk(endSession(s), { id: 'c3', text: 'x' }, 3);
  assert(
    !ended.ok && ended.code === 'ended',
    'ligação encerrada deveria recusar',
  );
});

Deno.test(
  'listen: entrega pelo menos uma vez até a IA confirmar com after',
  fresh(async () => {
    say('a', 'primeira');
    const first = await asJson(await call(api, 'GET', '/voice/listen?wait=0'));
    assert(first.utterances.length === 1, 'deveria entregar a fala');
    const retry = await asJson(await call(api, 'GET', '/voice/listen?wait=0'));
    assert(retry.utterances.length === 1, 'sem after (reconexão) a fala volta');
    const acked = await asJson(
      await call(api, 'GET', '/voice/listen?after=1&wait=0'),
    );
    assert(acked.utterances.length === 0, 'com after=1 a fala sai da fila');
  }),
);

Deno.test(
  'listen: long-poll acorda com a fala nova',
  fresh(async () => {
    const pending = call(api, 'GET', '/voice/listen?wait=5');
    await new Promise((r) => setTimeout(r, 30));
    say('a', 'acordou?');
    const body = await asJson(await pending);
    assert(
      body.utterances[0]?.text === 'acordou?',
      'long-poll deveria devolver a fala',
    );
  }),
);

Deno.test(
  'listen: encerrar a ligação libera quem está esperando',
  fresh(async () => {
    const pending = call(api, 'GET', '/voice/listen?wait=5');
    await new Promise((r) => setTimeout(r, 30));
    const res = await call(ui, 'POST', '/voice/end');
    assert(res.status === 200, `end deveria dar 200, deu ${res.status}`);
    const body = await asJson(await pending);
    assert(body.ended === true, 'listen deveria voltar com ended');
  }),
);

Deno.test(
  'speak: 409 quando o usuário já falou de novo',
  fresh(async () => {
    say('a', 'pergunta');
    say('b', 'na verdade, outra');
    const res = await call(api, 'POST', '/voice/speak', {
      text: 'resposta',
      replyTo: 1,
    });
    assert(res.status === 409, `deveria dar 409, deu ${res.status}`);
    await res.body?.cancel();
  }),
);

Deno.test(
  'lados: a tela não ouve/responde e a IA não fala pelo usuário',
  fresh(async () => {
    for (
      const [side, method, path] of [
        [ui, 'GET', '/voice/listen'],
        [ui, 'POST', '/voice/speak'],
        [api, 'POST', '/voice/audio?clientId=x'],
        [api, 'POST', '/voice/interrupt'],
        [api, 'POST', '/voice/record/start?turnId=x'],
        [api, 'POST', '/voice/record/stop?turnId=x'],
        [api, 'POST', '/voice/end'],
      ] as const
    ) {
      const res = await call(side, method, path);
      assert(
        res.status === 403,
        `${method} ${path} deveria dar 403, deu ${res.status}`,
      );
      await res.body?.cancel();
    }
  }),
);

Deno.test(
  'interrupção: a próxima fala chega marcada',
  fresh(async () => {
    const res = await call(ui, 'POST', '/voice/interrupt');
    assert(res.status === 200, 'interrupt deveria dar 200');
    say('a', 'espera, para');
    const body = await asJson(await call(api, 'GET', '/voice/listen?wait=0'));
    assert(
      body.utterances[0]?.interrupted === true,
      'fala deveria vir com interrupted',
    );
  }),
);

Deno.test('transcrição: descarta marcações e alucinações do whisper', () => {
  assert(cleanTranscript(' [BLANK_AUDIO] ') === '', 'marcação vazia');
  assert(
    cleanTranscript('Legendas pela comunidade Amara.org') === '',
    'legenda',
  );
  assert(
    cleanTranscript(' (risos) Bora testar ') === 'Bora testar',
    'texto real fica',
  );
});

Deno.test('transcrição: frase curta com baixa confiança (ruído/bipe) cai; fala real fica', () => {
  // Valores medidos: ruído rosa e bipe viraram "E aí" com logprob -0,49 e -0,35.
  assert(
    cleanTranscript(' E aí', -0.49) === '',
    'ruído vira "E aí" e deve cair',
  );
  assert(
    cleanTranscript(' E aí', -0.35) === '',
    'bipe vira "E aí" e deve cair',
  );
  assert(
    cleanTranscript(' E aí, Claudinho?', -0.05) === 'E aí, Claudinho?',
    'fala curta confiante fica',
  );
  const longa = 'acho que o problema está no detector de voz da tela';
  assert(
    cleanTranscript(longa, -0.5) === longa,
    'frase longa tolera menos confiança',
  );
  assert(
    cleanTranscript(longa, -1.2) === '',
    'confiança muito baixa sempre cai',
  );
});

Deno.test('fila: a tela marca interrupção na própria fala confirmada', () => {
  const s = newVoiceSession('t', 0);
  const r = addUtterance(
    s,
    { clientId: 'a', text: 'para', interrupted: true },
    1,
  );
  assert(
    r.ok && r.session.utterances[0].interrupted,
    'fala deveria vir interrompida',
  );
  const n = addUtterance(r.session, { clientId: 'b', text: 'segue' }, 2);
  assert(
    n.ok && !n.session.utterances[1].interrupted,
    'a próxima não herda a marca',
  );
});

Deno.test('recibo: sem confirmação da tela nada conta como ouvido', () => {
  let s = newVoiceSession('t', 0);
  const u1 = addUtterance(s, { clientId: 'a', text: 'pergunta' }, 1);
  assert(u1.ok, 'fala 1');
  s = u1.session;
  for (
    const [id, text] of [['c1', 'frase um'], ['c2', 'frase dois três quatro'], [
      'c3',
      'frase final',
    ]]
  ) {
    const c = addChunk(s, { id, text }, 2);
    assert(c.ok, `trecho ${id}`);
    s = c.session;
  }
  const u2 = addUtterance(s, {
    clientId: 'b',
    text: 'espera',
    interrupted: true,
    playback: { played: ['c1'], cut: { id: 'c2', ratio: 0.5 } },
  }, 3);
  assert(u2.ok, 'fala 2');
  const audio = u2.session.utterances[1].agentAudio;
  assert(audio, 'deveria haver recibo');
  assert(audio.heard[0] === 'frase um', 'c1 tocou inteiro');
  assert(audio.heard[1] === 'frase dois…', 'metade de c2 foi ouvida');
  assert(
    audio.notHeard.join('|') === 'frase dois três quatro|frase final',
    'c2 cortado e c3 nunca tocou',
  );
  const semRecibo = addUtterance(s, { clientId: 'c', text: 'oi?' }, 3);
  assert(
    semRecibo.ok &&
      semRecibo.session.utterances[1].agentAudio?.notHeard.length === 3,
    'sem recibo, nada foi ouvido',
  );
});

Deno.test(
  'recibo: tudo tocado inteiro = sem agentAudio; header inválido = 400',
  fresh(async () => {
    let s = newVoiceSession('t', 0);
    const u1 = addUtterance(s, { clientId: 'a', text: 'pergunta' }, 1);
    assert(u1.ok, 'fala 1');
    const c = addChunk(u1.session, { id: 'c1', text: 'resposta' }, 2);
    assert(c.ok, 'trecho');
    s = c.session;
    const ok = addUtterance(s, {
      clientId: 'b',
      text: 'show',
      playback: { played: ['c1'], cut: null },
    }, 3);
    assert(ok.ok && ok.session.utterances[1].agentAudio === null, 'ouviu tudo');
    const url = new URL('http://127.0.0.1:3333/voice/audio?clientId=z');
    const res = await ui(
      new Request(url, {
        method: 'POST',
        headers: { 'X-Voice-Playback': '{quebrado' },
        body: 'x',
      }),
      url,
    );
    assert(
      res.status === 400,
      `header inválido deveria dar 400, deu ${res.status}`,
    );
    await res.body?.cancel();
  }),
);

Deno.test('gravação: bloqueia resposta antiga até parar e emite fim de turno', () => {
  let s = newVoiceSession('t', 0);
  const u0 = addUtterance(s, { clientId: 'a', text: 'antiga' }, 1);
  assert(u0.ok, 'fala antiga');
  s = u0.session;
  const started = startRecording(
    s,
    { turnId: 'turno-1', interrupted: true },
    2,
  );
  assert(started.ok, 'deveria começar a gravar');
  s = started.session;
  assert(s.recording?.turnId === 'turno-1', 'gravação ativa');
  const old = addChunk(s, { id: 'velha', text: 'resposta velha' }, 3);
  assert(!old.ok && old.code === 'stale', 'resposta antiga deveria ser stale');
  const p1 = addUtterance(s, {
    clientId: 'p1',
    text: 'primeira parte',
    turnId: 'turno-1',
  }, 4);
  assert(p1.ok, 'pedaço 1');
  s = p1.session;
  assert(
    s.utterances.at(-1)?.interrupted === true,
    'primeiro pedaço marcado como interrupção',
  );
  const early = addChunk(s, { id: 'cedo', text: 'resposta cedo' }, 5);
  assert(
    !early.ok && early.code === 'stale',
    'não pode responder enquanto grava',
  );
  const stopped = stopRecording(s, 'turno-1', 6);
  assert(stopped.ok, 'deveria parar a gravação');
  s = stopped.session;
  assert(s.recording === null, 'gravação encerrada');
  assert(s.turnEnds.length === 1, 'deveria emitir um fim de turno');
  assert(s.turnEnds[0].turnId === 'turno-1', 'turnId do fim');
  assert(s.turnEnds[0].replyTo === p1.seq, 'replyTo é a última fala');
  const ok = addChunk(s, {
    id: 'resposta',
    text: 'agora sim',
    replyTo: s.turnEnds[0].replyTo,
  }, 7);
  assert(ok.ok, 'depois do fim de turno a resposta entra');
});

Deno.test('gravação silenciosa: sem fim de turno, mas resposta antiga continua bloqueada', () => {
  let s = newVoiceSession('t', 0);
  const u0 = addUtterance(s, { clientId: 'a', text: 'oi' }, 1);
  assert(u0.ok, 'fala');
  s = u0.session;
  const started = startRecording(s, { turnId: 'mudo' }, 2);
  assert(started.ok, 'grava');
  const stopped = stopRecording(started.session, 'mudo', 3);
  assert(stopped.ok && stopped.turnEndSeq === null, 'silêncio não vira turno');
  assert(
    stopped.session.turnEnds.length === 0,
    'silêncio não emite turnEnd',
  );
  s = stopped.session;
  const old = addChunk(s, { id: 'velha', text: 'resposta velha' }, 4);
  assert(
    !old.ok && old.code === 'stale',
    'resposta anterior não pode voltar depois do clique',
  );
  const next = startRecording(s, { turnId: 'turno-2' }, 5);
  assert(next.ok, 'nova gravação');
  const u2 = addUtterance(next.session, {
    clientId: 'b',
    text: 'nova',
    turnId: 'turno-2',
  }, 6);
  assert(u2.ok, 'fala nova');
  const end2 = stopRecording(u2.session, 'turno-2', 7);
  assert(end2.ok && end2.turnEndSeq !== null, 'fim do turno novo');
  const answer = addChunk(end2.session, {
    id: 'resposta-2',
    text: 'ok',
    replyTo: u2.seq,
  }, 8);
  assert(answer.ok, 'resposta nova é aceita');
});

Deno.test(
  'listen: pedaços chegam durante a gravação e turnEnd fecha o turno',
  fresh(async () => {
    const started = await call(
      ui,
      'POST',
      '/voice/record/start?turnId=turno-1&interrupted=1',
    );
    assert(
      started.status === 200,
      `record/start deveria dar 200, deu ${started.status}`,
    );
    await started.body?.cancel();
    const s = getVoice();
    assert(s, 'sessão');
    const u = addUtterance(s, {
      clientId: 'p1',
      text: 'olha o arquivo',
      turnId: 'turno-1',
    }, Date.now());
    assert(u.ok, 'pedaço');
    commitVoice(u.session);
    const first = await asJson(await call(api, 'GET', '/voice/listen?wait=0'));
    assert(first.utterances[0]?.turnId === 'turno-1', 'turnId na fala');
    assert(first.utterances[0]?.interrupted === true, 'interrupção na fala');
    assert(first.turnEnds.length === 0, 'ainda não terminou');
    const waiting = call(
      api,
      'GET',
      `/voice/listen?after=${first.utterances[0].seq}&wait=5`,
    );
    await new Promise((r) => setTimeout(r, 30));
    const stopped = await call(ui, 'POST', '/voice/record/stop?turnId=turno-1');
    assert(
      stopped.status === 200,
      `record/stop deveria dar 200, deu ${stopped.status}`,
    );
    const stopBody = await asJson(stopped);
    assert(typeof stopBody.turnEndSeq === 'number', 'deveria ter turnEndSeq');
    const body = await asJson(await waiting);
    assert(
      body.turnEnds.length === 1,
      'long-poll deveria acordar com turnEnds',
    );
    assert(body.turnEnds[0].turnId === 'turno-1', 'turnId do fim');
    assert(body.turnEnds[0].replyTo === u.seq, 'replyTo do fim');
    const acked = await asJson(
      await call(
        api,
        'GET',
        `/voice/listen?after=${body.turnEnds[0].seq}&wait=0`,
      ),
    );
    assert(acked.turnEnds.length === 0, 'turnEnd confirmado sai da fila');
  }),
);

Deno.test('frases: a primeira fica sozinha; pedaços curtos depois juntam', () => {
  const parts = splitSentences(
    'Boa! Deixa eu olhar o arquivo de voz agora. Ok. Achei o problema no detector.',
  );
  assert(
    parts[0] === 'Boa!',
    `primeira deveria ficar sozinha: ${JSON.stringify(parts)}`,
  );
  assert(parts.length === 3, `esperava 3 partes: ${JSON.stringify(parts)}`);
  assert(
    parts[1] === 'Deixa eu olhar o arquivo de voz agora. Ok.',
    `"Ok." junta com a anterior: ${JSON.stringify(parts)}`,
  );
  assert(
    splitSentences('**negrito** e `código`')[0] === 'negrito e código',
    'marcação sai',
  );
});

Deno.test(
  'listen: ligação encerrada ainda entrega falas não lidas',
  fresh(async () => {
    say('a', 'falei depois que a IA saiu');
    const end = await call(ui, 'POST', '/voice/end');
    await end.body?.cancel();
    const body = await asJson(await call(api, 'GET', '/voice/listen?wait=0'));
    assert(body.ended === true, 'deveria avisar que acabou');
    assert(
      body.utterances[0]?.text === 'falei depois que a IA saiu',
      'a fala não pode sumir',
    );
  }),
);

Deno.test(
  'working: marca, aparece no retrato e some com a resposta',
  fresh(async () => {
    say('a', 'roda os testes todos');
    const res = await call(api, 'POST', '/voice/working', { replyTo: 1 });
    assert(res.status === 200, `working deveria dar 200, deu ${res.status}`);
    await res.body?.cancel();
    let snap = await asJson(await call(ui, 'GET', '/voice'));
    assert(snap.working === true, 'retrato deveria mostrar trabalhando');
    const sp = await call(api, 'POST', '/voice/speak', {
      text: 'pronto, passou tudo',
      replyTo: 1,
    });
    await sp.body?.cancel();
    snap = await asJson(await call(ui, 'GET', '/voice'));
    assert(snap.working === false, 'a resposta encerra o trabalhando');
  }),
);

Deno.test(
  'working: usuário falar de novo limpa; resposta velha é stale; tela recebe 403',
  fresh(async () => {
    say('a', 'pesquisa isso');
    const w = await call(api, 'POST', '/voice/working', {});
    await w.body?.cancel();
    say('b', 'esquece, outra coisa');
    const snap = await asJson(await call(ui, 'GET', '/voice'));
    assert(snap.working === false, 'fala nova limpa o trabalhando');
    const old = await call(api, 'POST', '/voice/working', { replyTo: 1 });
    assert(
      old.status === 409,
      `working para fala antiga deveria dar 409, deu ${old.status}`,
    );
    await old.body?.cancel();
    const fromUi = await call(ui, 'POST', '/voice/working', {});
    assert(
      fromUi.status === 403,
      `tela não marca working (deu ${fromUi.status})`,
    );
    await fromUi.body?.cancel();
  }),
);

Deno.test(
  'working: o aviso vem da IA (qualquer idioma) e vira fala',
  fresh(async () => {
    say('a', 'run the whole test suite');
    const res = await call(api, 'POST', '/voice/working', {
      text: 'On it, this will take a minute.',
      replyTo: 1,
    });
    await res.body?.cancel();
    const snap = await asJson(await call(ui, 'GET', '/voice?afterChunk=0'));
    assert(snap.working === true, 'segue trabalhando depois do aviso falado');
    assert(snap.chunks.length === 1, 'o aviso vira um trecho de fala');
  }),
);

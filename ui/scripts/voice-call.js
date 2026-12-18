// Ligação de voz: controle pelo FAB (uma ligação por vez). Fora da ligação o
// clique abre e copia o prompt; dentro dela, cada clique alterna gravar/parar.
// Na gravação explícita, o microfone captura e envia pedaços enquanto o
// usuário fala; a IA ouve antes do clique de parar e só responde no fim do
// turno (turnEnd). Interromper a IA é explícito e imediato: corta o áudio sem
// esperar whisper. Erro nunca é engolido: console + toast + FAB vermelho.

var VCALL = { on: false, recording: false, epoch: 0, es: null, lastChunk: 0,
  lastSent: 0, lastReplied: 0, dropBefore: 0, posting: 0, turn: null,
  chain: Promise.resolve(), prompt: '', turnId: null, turnInterrupted: false,
  turnSentInterrupt: false };

fetch('/voice/prompt').then(function(r){ return r.ok ? r.text() : ''; })
  .then(function(t){ VCALL.prompt = t; })
  .catch(function(err){ console.error('[voice] prompt indisponível', err); });

function vcOk(r){
  if (!r.ok) return r.text().then(function(t){ throw new Error(r.status + ' ' + t); });
  return r.json();
}
function vcFail(msg, err){
  console.error('[voice] ' + msg, err);
  toast('Voz: ' + msg);
  vfab.dataset.state = 'error';
}
function vcRefreshState(){
  var audioPending = !!VP.playing || VP.queue.length > 0;
  var waiting = VCALL.posting > 0 || VCALL.lastSent > VCALL.lastReplied;
  var s = !VCALL.on ? 'off'
    : VCALL.recording ? 'user'
    : audioPending ? 'agent'
    // O aviso falado do `working` conta como resposta, mas a IA segue trabalhando.
    : VW.working ? 'working' : waiting ? 'thinking' : 'ready';
  vfab.dataset.state = s;
  vfab.dataset.muted = 'off';
  vfabWrap.classList.toggle('in-call', VCALL.on);
}

function vcAgentBusy(){
  return !!VP.playing || VP.queue.length > 0 || VCALL.posting > 0 ||
    VCALL.lastSent > VCALL.lastReplied || VW.working;
}

// Chamado ainda dentro do clique (gesto do usuário), antes de qualquer espera:
// clipboard e áudio só são liberados pelo navegador durante o gesto.
function vcCopyPrompt(){
  if (!VCALL.prompt || !navigator.clipboard || !navigator.clipboard.writeText) {
    return Promise.resolve(false);
  }
  return navigator.clipboard.writeText(VCALL.prompt).then(function(){ return true; }, function(err){
    console.error('[voice] não copiei o prompt', err);
    return false;
  });
}

function vcStart(){
  vfab.dataset.state = 'connecting';
  var copied = vcCopyPrompt();
  var ctxReady = vcEnsureCtx();
  vcCheckHealth().then(function(ready){
    if (!ready) { vfab.dataset.state = 'off'; return; }
    return ctxReady
      .then(function(){ return fetch('/voice/start', { method: 'POST' }).then(vcOk); })
      .then(vcOpenMic)
      .then(function(){
        VCALL.epoch++;
        VCALL.chain = Promise.resolve();
        VCALL.posting = 0;
        VCALL.on = true; VCALL.recording = false;
        VCALL.turnId = null; VCALL.turnInterrupted = false;
        VC.onSegment = vcOnSegment;
        vcWaitStart();
        VCALL.es = new EventSource('/voice/stream');
        VCALL.es.addEventListener('change', vcSync);
        VCALL.es.onerror = function(e){ console.warn('[voice] SSE caiu; reconectando', e); };
        vcSync(); vcRefreshState();
        return copied;
      })
      .then(function(ok){
        toast(ok ? 'Ligação aberta. Prompt copiado: cole na sua IA. Clique no botão para gravar.'
          : 'Ligação aberta. Prompt em 127.0.0.1:3334/voice/prompt. Clique no botão para gravar.');
      });
  }).catch(function(err){ vcStop(); vcFail(vcMicMessage(err), err); });
}

function vcStop(){
  var wasOn = VCALL.on;
  VCALL.epoch++;
  VCALL.on = false; VCALL.recording = false; VCALL.turnId = null;
  VCALL.chain = Promise.resolve(); VCALL.posting = 0;
  vcCaptureDiscard();
  vcWaitStop();
  vcStopPlayback(); vcCloseMic();
  if (VCALL.es) { VCALL.es.close(); VCALL.es = null; }
  fetch('/voice/end', { method: 'POST' }).then(vcOk)
    .catch(function(err){ if (wasOn) vcFail('falha ao encerrar', err); else console.error('[voice] end', err); });
  vcRefreshState();
}

// Na ligação aberta, clique alterna: começa a gravar / para e envia o turno.
// Durante a fala da IA, começar a gravar já interrompe o áudio na hora.
function vcStartRecord(){
  if (!VCALL.on || VCALL.recording) return;
  var epoch = VCALL.epoch;
  var busy = vcAgentBusy();
  var t0 = performance.now();
  if (VP.playing || VP.queue.length) {
    vcCutPlayback();
    window.voiceMetrics.push({ bargeStopMs: Math.round(performance.now() - t0) });
  }
  var turnId = crypto.randomUUID();
  VCALL.recording = true;
  VCALL.turnId = turnId;
  VCALL.turnInterrupted = busy;
  VCALL.turnSentInterrupt = false;
  // Resposta pendente da fala anterior não pode voltar a tocar neste turno.
  if (VCALL.lastSent > 0) {
    VCALL.dropBefore = Math.max(VCALL.dropBefore, VCALL.lastSent + 1);
  }
  vcCaptureStart();
  VCALL.chain = VCALL.chain.then(function(){
    if (VCALL.epoch !== epoch) return null;
    var q = '/voice/record/start?turnId=' + encodeURIComponent(turnId) +
      (busy ? '&interrupted=1' : '');
    return fetch(q, { method: 'POST' }).then(vcOk);
  }).then(function(r){
    if (r && VCALL.epoch === epoch) {
      console.info('[voice] gravação iniciada', turnId, busy ? '(interrompeu a IA)' : '');
    }
  }).catch(function(err){
    if (VCALL.epoch !== epoch) return;
    vcFail('falha ao iniciar gravação', err);
    if (VCALL.recording && VCALL.turnId === turnId) vcStopRecord();
  });
  vcRefreshState();
}

function vcStopRecord(){
  if (!VCALL.recording) return;
  var epoch = VCALL.epoch;
  var turnId = VCALL.turnId;
  VCALL.recording = false;
  vcCaptureStop(); // emite o último pedaço (se houver fala) na fila em ordem
  VCALL.turnId = null;
  var stopAt = performance.now();
  VCALL.chain = VCALL.chain.then(function(){
    if (VCALL.epoch !== epoch) return null;
    return fetch('/voice/record/stop?turnId=' + encodeURIComponent(turnId), {
      method: 'POST',
    }).then(vcOk);
  }).then(function(r){
    if (!r || VCALL.epoch !== epoch) return;
    console.info('[voice] gravação encerrada', turnId,
      r.turnEndSeq ? '(fim de turno ' + r.turnEndSeq + ')' : '(sem fala)');
  }).catch(function(err){
    if (VCALL.epoch !== epoch) return;
    vcFail('falha ao encerrar gravação', err);
  });
  vcRefreshState();
}

vfab.addEventListener('click', function(){
  if (vcConsumeDrag()) return; // foi arrasto, não clique
  if (!VCALL.on) { vcStart(); return; }
  if (VCALL.recording) vcStopRecord(); else vcStartRecord();
});
document.getElementById('vfab-end').addEventListener('click', vcStop);

function vcPostAudio(wav, clientId, turnId, barge, attempt){
  var q = '/voice/audio?clientId=' + clientId + '&turnId=' +
    encodeURIComponent(turnId) + (barge ? '&interrupted=1' : '');
  var headers = { 'Content-Type': 'audio/wav', 'X-Voice-Playback': vcPlaybackHeader() };
  return fetch(q, { method: 'POST', headers: headers, body: wav })
    .then(vcOk)
    .catch(function(err){
      if (attempt >= 2) throw err;
      console.warn('[voice] reenviando fala (mesmo clientId, sem duplicar)', err);
      return new Promise(function(r){ setTimeout(r, 400 * (attempt + 1)); })
        .then(function(){ return vcPostAudio(wav, clientId, turnId, barge, attempt + 1); });
    });
}

// Cada pedaço fechado na captura vira uma fala do turno. A tela mantém a fila
// em ordem (VCALL.chain) e cada resposta registra o seq para a IA responder.
function vcOnSegment(frames, speechMs){
  if (!VCALL.on || !VCALL.turnId || !frames || !frames.length) return;
  var epoch = VCALL.epoch;
  var turnId = VCALL.turnId;
  var tEnd = performance.now();
  var barge = VCALL.turnInterrupted && !VCALL.turnSentInterrupt;
  if (barge) VCALL.turnSentInterrupt = true;
  var wav = vcWav(frames, VC.rate), clientId = crypto.randomUUID();
  VCALL.posting++; vcRefreshState();
  VCALL.chain = VCALL.chain.then(function(){
    if (VCALL.epoch !== epoch) return null;
    return vcPostAudio(wav, clientId, turnId, barge, 0);
  }).then(function(r){
    if (r === null || VCALL.epoch !== epoch) return;
    VCALL.posting--;
    if (r.skipped) {
      console.info('[voice] STT descartou "' + r.heard + '" (logprob ' + r.logprob + ')');
      vcRefreshState();
      return;
    }
    VCALL.lastSent = Math.max(VCALL.lastSent, r.seq);
    VCALL.dropBefore = Math.max(VCALL.dropBefore, r.seq);
    vcDropRepliesBefore(r.seq);
    var now = performance.now();
    VCALL.turn = { seq: r.seq, end: tEnd, queued: now, m: { seq: r.seq, sttMs: r.sttMs,
      speechToQueue: Math.round(now - tEnd), speechMs: Math.round(speechMs) } };
    window.voiceMetrics.push(VCALL.turn.m);
    console.info('[voice] fala', r.seq, 'na fila', barge ? '(interrompeu a IA)' : '');
    vcRefreshState();
  }, function(err){
    if (VCALL.epoch !== epoch) return;
    VCALL.posting--;
    vcFail('falha ao transcrever', err);
  });
}

var vcSyncing = false, vcSyncAgain = false;
function vcSync(){
  if (!VCALL.on) return;
  if (vcSyncing) { vcSyncAgain = true; return; }
  vcSyncing = true;
  fetch('/voice?afterChunk=' + VCALL.lastChunk).then(vcOk).then(function(s){
    vfab.dataset.agent = s.agentOnline ? 'on' : 'off';
    if (!s.active) { vcStop(); vcFail('a ligação caiu no servidor', s); return; }
    (s.chunks || []).forEach(vcOnChunk);
    vcWaitUpdate(s);
    vcRefreshState();
  }).catch(function(err){ vcFail('falha ao sincronizar', err); }).then(function(){
    vcSyncing = false;
    if (vcSyncAgain) { vcSyncAgain = false; vcSync(); }
  });
}

function vcOnChunk(c){
  VCALL.lastChunk = Math.max(VCALL.lastChunk, c.seq);
  VCALL.lastReplied = Math.max(VCALL.lastReplied, c.replyTo);
  if (VCALL.recording) {
    console.info('[voice] trecho ignorado durante a gravação', c.id);
    return;
  }
  if (c.replyTo < VCALL.dropBefore) { console.info('[voice] trecho descartado (interrompido)', c.id); return; }
  var turn = VCALL.turn && VCALL.turn.seq === c.replyTo ? VCALL.turn : null;
  if (turn && turn.m.queueToReply === undefined) turn.m.queueToReply = Math.round(performance.now() - turn.queued);
  vcEnqueue(c, function(t){
    if (!turn || turn.m.speechToAudio !== undefined) return;
    turn.m.speechToAudio = Math.round(t - turn.end);
    console.info('[voice] turno', turn.m);
  });
}

// Ligação de voz: controle (FAB persistente em todas as telas). Liga/desliga,
// manda cada fala, sincroniza respostas (SSE sem payload + GET) e decide
// interrupção. Erro nunca é engolido: console + toast + FAB vermelho.

var VCALL = { on: false, es: null, lastChunk: 0, lastSent: 0, lastReplied: 0,
  dropBefore: 0, posting: 0, turn: null, barge: false, segmenting: false, paused: false,
  chain: Promise.resolve(), prompt: '' };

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
  var waiting = VCALL.posting > 0 || VCALL.lastSent > VCALL.lastReplied;
  var s = !VCALL.on ? 'off' : VC.speaking ? 'user' : VP.playing ? 'agent'
    // O aviso falado do `working` conta como resposta, mas a IA segue trabalhando.
    : VW.working ? 'working' : waiting ? 'thinking' : 'listening';
  vfab.dataset.state = s;
  vfab.dataset.muted = VCALL.on && VCALL.paused ? 'on' : 'off';
  vfabWrap.classList.toggle('in-call', VCALL.on);
}

// Pausar = microfone mudo com a ligação aberta (alguém veio falar com você).
// A IA continua na linha e o áudio dela continua tocando.
function vcTogglePause(){
  VCALL.paused = !VCALL.paused;
  VC.paused = VCALL.paused;
  if (VCALL.paused && VC.speaking) {
    VC.speaking = false; VC.buf = []; VC.voiced = 0; VCALL.barge = false;
    vcResumePlayback(); // o que estava sendo dito não era para a IA
  }
  console.info('[voice] microfone', VCALL.paused ? 'pausado' : 'retomado');
  vcRefreshState();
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
        VCALL.on = true; VCALL.paused = false; VC.paused = false;
        vcWaitStart();
        VC.onStart = vcOnSpeechStart; VC.onEnd = vcOnSpeechEnd;
        VCALL.es = new EventSource('/voice/stream');
        VCALL.es.addEventListener('change', vcSync);
        VCALL.es.onerror = function(e){ console.warn('[voice] SSE caiu; reconectando', e); };
        vcSync(); vcRefreshState();
        return copied;
      })
      .then(function(ok){
        toast(ok ? 'Ligação aberta. Prompt copiado: cole na sua IA'
          : 'Ligação aberta. Prompt em 127.0.0.1:3334/voice/prompt');
      });
  }).catch(function(err){ vcStop(); vcFail(vcMicMessage(err), err); });
}

function vcStop(){
  var wasOn = VCALL.on;
  VCALL.on = false; VCALL.paused = false; VC.paused = false;
  vcWaitStop();
  vcStopPlayback(); vcCloseMic();
  if (VCALL.es) { VCALL.es.close(); VCALL.es = null; }
  fetch('/voice/end', { method: 'POST' }).then(vcOk)
    .catch(function(err){ if (wasOn) vcFail('falha ao encerrar', err); else console.error('[voice] end', err); });
  vcRefreshState();
}

vfab.addEventListener('click', function(){
  if (vcConsumeDrag()) return; // foi arrasto, não clique
  if (VCALL.on) vcTogglePause(); else vcStart();
});
document.getElementById('vfab-end').addEventListener('click', vcStop);

// Detector disparou: pausa a IA, mas ainda não sabe se é fala de verdade.
function vcOnSpeechStart(){
  var waiting = VCALL.posting > 0 || VCALL.lastSent > VCALL.lastReplied;
  var t0 = performance.now();
  var paused = vcHoldPlayback();
  VCALL.barge = paused || waiting || VP.queue.length > 0;
  if (paused) window.voiceMetrics.push({ bargeStopMs: Math.round(performance.now() - t0) });
  vcRefreshState();
}

function vcPostAudio(wav, clientId, barge, attempt){
  var q = '/voice/audio?clientId=' + clientId + (barge ? '&interrupted=1' : '');
  var headers = { 'Content-Type': 'audio/wav', 'X-Voice-Playback': vcPlaybackHeader() };
  return fetch(q, { method: 'POST', headers: headers, body: wav })
    .then(vcOk)
    .catch(function(err){
      if (attempt >= 2) throw err;
      console.warn('[voice] reenviando fala (mesmo clientId, sem duplicar)', err);
      return new Promise(function(r){ setTimeout(r, 400 * (attempt + 1)); })
        .then(function(){ return vcPostAudio(wav, clientId, barge, attempt + 1); });
    });
}

// Fala (ou pedaço de fala longa, more=true) fechou. Só depois do whisper
// confirmar é que respostas antigas caem; ruído só retoma o áudio pausado.
// Os envios vão em fila (VCALL.chain) para o seq seguir a ordem da fala.
function vcOnSpeechEnd(frames, speechMs, more){
  var tEnd = performance.now();
  var barge = VCALL.barge;
  var tail = VCALL.segmenting;
  VCALL.barge = false;
  VCALL.segmenting = more;
  if (!more && !tail && speechMs < VC_MIN_SPEECH_MS) {
    console.info('[voice] ruído curto ignorado', Math.round(speechMs), 'ms');
    vcResumePlayback(); vcRefreshState();
    return;
  }
  if (!more) vcBeep();
  var wav = vcWav(frames, VC.rate), clientId = crypto.randomUUID();
  VCALL.posting++; vcRefreshState();
  VCALL.chain = VCALL.chain.then(function(){
    return vcPostAudio(wav, clientId, barge, 0);
  }).then(function(r){
    VCALL.posting--;
    if (r.skipped) {
      console.info('[voice] STT descartou "' + r.heard + '" (logprob ' + r.logprob + ')');
      if (!more) vcResumePlayback();
      vcRefreshState();
      return;
    }
    VCALL.lastSent = Math.max(VCALL.lastSent, r.seq);
    VCALL.dropBefore = Math.max(VCALL.dropBefore, r.seq);
    vcDropRepliesBefore(r.seq);
    var now = performance.now();
    VCALL.turn = { seq: r.seq, end: tEnd, queued: now, m: { seq: r.seq, sttMs: r.sttMs,
      speechToQueue: Math.round(now - tEnd) } };
    window.voiceMetrics.push(VCALL.turn.m);
    console.info('[voice] fala', r.seq, 'na fila', barge ? '(interrompeu a IA)' : '', more ? '(continua)' : '');
    vcRefreshState();
  }, function(err){
    VCALL.posting--;
    if (!more) vcResumePlayback();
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
  if (c.replyTo < VCALL.dropBefore) { console.info('[voice] trecho descartado (interrompido)', c.id); return; }
  var turn = VCALL.turn && VCALL.turn.seq === c.replyTo ? VCALL.turn : null;
  if (turn && turn.m.queueToReply === undefined) turn.m.queueToReply = Math.round(performance.now() - turn.queued);
  vcEnqueue(c, function(t){
    if (!turn || turn.m.speechToAudio !== undefined) return;
    turn.m.speechToAudio = Math.round(t - turn.end);
    console.info('[voice] turno', turn.m);
  });
}

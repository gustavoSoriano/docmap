// Ligação de voz: reprodução da IA pelo mesmo AudioContext do microfone
// (liberado no clique, sem bloqueio de autoplay). Se o WebView não decodificar
// o MP3, cai para <audio>. Barge-in PAUSA; só descarta quando o whisper
// confirma fala real. Guarda o recibo (played/cut) do que o usuário ouviu.

// played/cut = recibo do que o usuário ouviu (vai junto com a próxima fala).
var VP = { queue: [], playing: null, held: false, played: [], cut: null };

function vcLoad(item){
  return fetch('/voice/tts/' + encodeURIComponent(item.id)).then(function(r){
    if (!r.ok) return r.text().then(function(t){ throw new Error(r.status + ' ' + t); });
    return r.arrayBuffer();
  }).then(function(ab){
    var copy = ab.slice(0);
    return new Promise(function(res, rej){ VC.ctx.decodeAudioData(ab, res, rej); })
      .then(function(b){ item.buf = b; }, function(err){
        console.warn('[voice] decodeAudioData falhou; usando <audio>', err);
        item.url = URL.createObjectURL(new Blob([copy], { type: 'audio/mpeg' }));
      });
  }).catch(function(err){ item.failed = true; vcFail('falha ao gerar a voz', err); });
}

function vcEnqueue(chunk, onFirstAudio){
  var item = { id: chunk.id, replyTo: chunk.replyTo, offset: 0, onFirstAudio: onFirstAudio };
  item.ready = vcLoad(item);
  VP.queue.push(item);
  console.info('[voice] trecho recebido', chunk.id, 'resposta a', chunk.replyTo);
  vcPump();
}

function vcPlay(item){
  if (item.buf) {
    var src = VC.ctx.createBufferSource();
    src.buffer = item.buf;
    src.connect(VC.ctx.destination);
    src.onended = function(){ if (VP.playing === item) vcPlayEnded(); };
    item.t0 = VC.ctx.currentTime - item.offset;
    item.node = src;
    src.start(0, item.offset);
    return Promise.resolve();
  }
  if (!item.el) item.el = new Audio(item.url);
  item.el.onended = function(){ if (VP.playing === item) vcPlayEnded(); };
  return item.el.play();
}

function vcPlayEnded(){
  var item = VP.playing;
  VP.playing = null; VC.gate = 1;
  VP.played.push(item.id);
  if (VP.played.length > 30) VP.played.shift();
  if (item.url) URL.revokeObjectURL(item.url);
  vcRefreshState(); vcPump();
}

function vcPump(){
  if (VP.playing || VP.held || !VP.queue.length || VC.speaking) return;
  var item = VP.queue[0];
  item.ready.then(function(){
    if (VP.queue[0] !== item || VP.playing || VP.held || VC.speaking) return;
    VP.queue.shift();
    if (item.failed) { vcPump(); return; }
    VP.playing = item; VC.gate = 2;
    vcPlay(item).then(function(){
      if (item.started) return;
      item.started = true;
      if (item.onFirstAudio) item.onFirstAudio(performance.now());
    }, function(err){
      VP.playing = null; VC.gate = 1;
      vcFail('não consegui tocar a voz', err);
      vcPump();
    });
    vcRefreshState();
  });
}

/** Barge-in provável: pausa e devolve o trecho à frente da fila. */
function vcHoldPlayback(){
  VP.held = true;
  var item = VP.playing;
  if (!item) return false;
  VP.playing = null; VC.gate = 1;
  var ratio = 0;
  if (item.node) {
    item.offset = Math.max(0, VC.ctx.currentTime - item.t0);
    ratio = item.offset / item.buf.duration;
    item.node.onended = null;
    try { item.node.stop(); } catch (err) { console.error('[voice] falha ao parar áudio', err); }
    item.node = null;
  } else if (item.el) {
    item.el.pause();
    ratio = item.el.duration ? item.el.currentTime / item.el.duration : 0;
  }
  VP.cut = { id: item.id, ratio: Math.round(ratio * 100) / 100 };
  VP.queue.unshift(item);
  console.info('[voice] pausado', item.id);
  return true;
}

/** Era ruído: segue de onde parou. */
function vcResumePlayback(){
  if (!VP.held) return;
  VP.held = false; VP.cut = null;
  console.info('[voice] retomando (não era fala)');
  vcPump();
}

/** Fala confirmada: respostas a falas anteriores ficaram obsoletas. */
function vcDropRepliesBefore(seq){
  VP.held = false; VP.cut = null;
  var before = VP.queue.length;
  VP.queue = VP.queue.filter(function(it){ return it.replyTo >= seq; });
  if (before > VP.queue.length) console.info('[voice] descartados', before - VP.queue.length, 'trechos antigos');
  vcPump();
}

/** Recibo para o servidor: o que tocou inteiro e onde cortou. */
function vcPlaybackHeader(){
  return JSON.stringify({ played: VP.played.slice(-30), cut: VP.cut });
}

/** Fim da ligação: para tudo. */
function vcStopPlayback(){
  vcHoldPlayback();
  VP.queue.forEach(function(it){ if (it.url) URL.revokeObjectURL(it.url); });
  VP.playing = null; VP.queue = []; VP.held = false; VP.cut = null; VC.gate = 1;
}

// Retorno imediato (< 100 ms) de que a fala foi ouvida. O mic fica surdo
// durante o bipe: sem isso o próprio bipe virava "E aí" no whisper.
function vcBeep(){
  if (!VC.ctx) return;
  VC.deafUntil = performance.now() + 300;
  var t = VC.ctx.currentTime, osc = VC.ctx.createOscillator(), g = VC.ctx.createGain();
  osc.frequency.value = 660;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.04, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  osc.connect(g); g.connect(VC.ctx.destination);
  osc.start(t); osc.stop(t + 0.09);
}

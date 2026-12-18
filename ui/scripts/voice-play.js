// Ligação de voz: reprodução da IA pelo mesmo AudioContext do microfone
// (liberado no clique, sem bloqueio de autoplay). Se o WebView não decodificar
// o MP3, cai para <audio>. Interrupção agora é explícita (clique no FAB para
// gravar): corta o áudio na hora e guarda o recibo do que tocou/cortou.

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
  VP.playing = null;
  VP.played.push(item.id);
  if (VP.played.length > 30) VP.played.shift();
  vcRefreshState(); vcPump();
}

function vcPump(){
  if (VP.playing || VP.held || !VP.queue.length) return;
  if (typeof VCALL !== 'undefined' && VCALL.recording) return;
  var item = VP.queue[0];
  item.ready.then(function(){
    if (VP.queue[0] !== item || VP.playing || VP.held) return;
    if (typeof VCALL !== 'undefined' && VCALL.recording) return;
    VP.queue.shift();
    if (item.failed) { vcPump(); return; }
    VP.playing = item;
    vcPlay(item).then(function(){
      if (item.started) return;
      item.started = true;
      if (item.onFirstAudio) item.onFirstAudio(performance.now());
    }, function(err){
      VP.playing = null;
      vcFail('não consegui tocar a voz', err);
      vcPump();
    });
    vcRefreshState();
  });
}

/** Para o trecho atual e calcula o recibo (ratio tocado). */
function vcCutItem(item){
  var ratio = 0;
  if (item.node) {
    item.offset = Math.max(0, VC.ctx.currentTime - item.t0);
    ratio = item.buf.duration ? item.offset / item.buf.duration : 0;
    item.node.onended = null;
    try { item.node.stop(); } catch (err) { console.error('[voice] falha ao parar áudio', err); }
    item.node = null;
  } else if (item.el) {
    item.el.onended = null;
    item.el.pause();
    ratio = item.el.duration ? item.el.currentTime / item.el.duration : 0;
    if (item.url) URL.revokeObjectURL(item.url);
  }
  VP.cut = { id: item.id, ratio: Math.round(Math.max(0, Math.min(1, ratio)) * 100) / 100 };
}

/** Interrupção explícita do usuário: corta a fala e descarta o resto da fila. */
function vcCutPlayback(){
  var item = VP.playing;
  VP.playing = null; VP.held = false;
  if (item) {
    vcCutItem(item);
    console.info('[voice] áudio interrompido', item.id);
  }
  var before = VP.queue.length;
  VP.queue.forEach(function(it){
    if (it.url) URL.revokeObjectURL(it.url);
    if (it.node) {
      it.node.onended = null;
      try { it.node.stop(); } catch (err) { console.error('[voice] falha ao parar áudio', err); }
    }
  });
  VP.queue = [];
  if (!item && before) console.info('[voice] descartados', before, 'trechos antigos');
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
  vcCutPlayback();
  VP.played = []; VP.cut = null; VP.held = false;
}

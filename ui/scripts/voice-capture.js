// Ligação de voz: microfone + VAD por energia + WAV 16 kHz. Sem dependências:
// RMS por quadro, piso de ruído adaptativo, pré-roll para não cortar o início
// da fala. O cancelamento de eco é o do próprio WebKit (echoCancellation).

var VC_FRAME = 2048;          // amostras por quadro (~43 ms a 48 kHz)
var VC_MIN_LOUD = 0.012;      // RMS mínimo para contar como voz
var VC_START_MS = 120;        // voz contínua para abrir a fala
var VC_BARGE_MS = 220;        // idem enquanto a IA fala (evita eco)
var VC_END_MS = 550;          // silêncio que fecha a fala
var VC_PREROLL_MS = 300;
// O whisper roda com janela de ~10 s (-ac 512): fala longa vai em pedaços.
// Depois de 6,5 s corta na primeira pausa curta; em 9,5 s corta de qualquer jeito.
var VC_SOFT_SEG_MS = 6500;
var VC_SOFT_PAUSE_MS = 200;
var VC_SEG_MAX_MS = 9500;
var VC_MIN_SPEECH_MS = 600;   // menos que isso é tosse/clique/eco
var VC = { ctx: null, stream: null, src: null, node: null, rate: 48000,
  speaking: false, voiced: 0, silent: 0, noise: 0.004, pre: [], buf: [],
  gate: 1, deafUntil: 0, paused: false, onStart: null, onEnd: null };

function vcEnsureCtx(){
  if (!VC.ctx) VC.ctx = new (window.AudioContext || window.webkitAudioContext)();
  VC.rate = VC.ctx.sampleRate;
  return VC.ctx.resume();
}

function vcOpenMic(){
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return Promise.reject(new Error('getUserMedia indisponível nesta janela'));
  }
  return navigator.mediaDevices.getUserMedia({ audio: {
    echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1
  } }).then(function(stream){
    VC.stream = stream;
    VC.src = VC.ctx.createMediaStreamSource(stream);
    VC.node = VC.ctx.createScriptProcessor(VC_FRAME, 1, 1);
    VC.node.onaudioprocess = function(e){ vcFrame(e.inputBuffer.getChannelData(0)); };
    VC.src.connect(VC.node);
    VC.node.connect(VC.ctx.destination); // saída fica em silêncio
  });
}

function vcCloseMic(){
  if (VC.node) { VC.node.onaudioprocess = null; VC.node.disconnect(); }
  if (VC.src) VC.src.disconnect();
  if (VC.stream) VC.stream.getTracks().forEach(function(t){ t.stop(); });
  VC.node = VC.src = VC.stream = null;
  VC.speaking = false; VC.buf = []; VC.pre = []; VC.voiced = 0;
}

function vcFrame(input){
  if (VC.paused) return; // microfone pausado pelo usuário
  if (!VC.speaking && performance.now() < VC.deafUntil) return;
  var f = new Float32Array(input);
  var sum = 0;
  for (var i = 0; i < f.length; i++) sum += f[i] * f[i];
  var rms = Math.sqrt(sum / f.length);
  var frameMs = VC_FRAME / VC.rate * 1000;
  var loud = rms > Math.max(VC.noise * 3, VC_MIN_LOUD) * VC.gate;
  if (!VC.speaking) {
    if (!loud) VC.noise = VC.noise * 0.95 + rms * 0.05;
    VC.pre.push(f);
    if (VC.pre.length * frameMs > VC_PREROLL_MS) VC.pre.shift();
    VC.voiced = loud ? VC.voiced + 1 : 0;
    if (VC.voiced * frameMs >= (VC.gate > 1 ? VC_BARGE_MS : VC_START_MS)) {
      VC.speaking = true; VC.buf = VC.pre; VC.pre = []; VC.silent = 0;
      if (VC.onStart) VC.onStart();
    }
    return;
  }
  VC.buf.push(f);
  VC.silent = loud ? 0 : VC.silent + frameMs;
  var dur = VC.buf.length * frameMs;
  var frames = VC.buf;
  if (VC.silent >= VC_END_MS) {
    VC.speaking = false; VC.buf = []; VC.voiced = 0;
    if (VC.onEnd) VC.onEnd(frames, dur - VC.silent, false);
  } else if (dur >= VC_SEG_MAX_MS || (dur >= VC_SOFT_SEG_MS && VC.silent >= VC_SOFT_PAUSE_MS)) {
    VC.buf = []; // continua falando: este é só um pedaço
    if (VC.onEnd) VC.onEnd(frames, dur - VC.silent, true);
  }
}

// Mono 16 kHz PCM 16 bits (o que o whisper espera), por média de janela.
function vcWav(frames, rate){
  var len = 0;
  frames.forEach(function(f){ len += f.length; });
  var all = new Float32Array(len), o = 0;
  frames.forEach(function(f){ all.set(f, o); o += f.length; });
  var ratio = rate / 16000, n = Math.floor(len / ratio);
  var dv = new DataView(new ArrayBuffer(44 + n * 2));
  var str = function(off, s){ for (var k = 0; k < s.length; k++) dv.setUint8(off + k, s.charCodeAt(k)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
  for (var i = 0; i < n; i++) {
    var a = Math.floor(i * ratio), b = Math.min(len, Math.floor((i + 1) * ratio)), s = 0;
    for (var j = a; j < b; j++) s += all[j];
    var v = Math.max(-1, Math.min(1, s / Math.max(1, b - a)));
    dv.setInt16(44 + i * 2, v * 0x7fff, true);
  }
  return new Blob([dv.buffer], { type: 'audio/wav' });
}

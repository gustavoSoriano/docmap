// Ligação de voz: captura só durante a gravação explícita (clique no FAB).
// O microfone fica aquecido na ligação, mas quadros fora da gravação são
// ignorados. Durante a gravação, o VAD por energia é só auxiliar: confirma
// o início da fala para cortar silêncio inicial, fecha pedaços em pausas
// naturais e limita o tamanho para a IA ouvir enquanto o usuário ainda fala.
// No clique de parar o trecho atual é fechado na hora, sem esperar silêncio.

var VC_FRAME = 2048;          // amostras por quadro (~43 ms a 48 kHz)
var VC_MIN_LOUD = 0.012;      // RMS mínimo para contar como voz
var VC_START_MS = 120;        // voz contínua para confirmar que começou fala
var VC_END_MS = 350;          // pausa que fecha um pedaço durante a gravação
var VC_PREROLL_MS = 300;      // pré-roll para não cortar o início da fala
var VC_SEG_MS = 4000;         // pedaço máximo durante a gravação
var VC_TAIL_MS = 160;         // cauda depois da última voz (não cortar consoante)
var VC_MIN_SPEECH_MS = 180;   // menos que isso é clique/sopro
var VC = {
  ctx: null, stream: null, src: null, node: null, rate: 48000,
  recording: false, hasSpeech: false, voiced: 0, silent: 0, speechMs: 0,
  noise: 0.004, pre: [], buf: [], lastLoud: -1, onSegment: null,
};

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

function vcResetSpeech(){
  VC.hasSpeech = false; VC.voiced = 0; VC.silent = 0; VC.speechMs = 0;
  VC.buf = []; VC.lastLoud = -1;
}

function vcCaptureStart(){
  vcResetSpeech(); VC.pre = []; VC.recording = true;
}

function vcCaptureDiscard(){
  VC.recording = false; VC.pre = []; vcResetSpeech();
}

function vcEmitSegment(frames){
  if (!VC.hasSpeech || VC.lastLoud < 0 || VC.speechMs < VC_MIN_SPEECH_MS) {
    vcResetSpeech();
    return;
  }
  var frameMs = VC_FRAME / VC.rate * 1000;
  var end = Math.min(VC.buf.length, VC.lastLoud + 1 + Math.ceil(VC_TAIL_MS / frameMs));
  var wavFrames = frames === 'all' ? VC.buf.slice(0) : VC.buf.slice(0, end);
  var speechMs = VC.speechMs;
  vcResetSpeech();
  if (VC.onSegment) VC.onSegment(wavFrames, speechMs);
}

function vcCaptureStop(){
  if (!VC.recording) return;
  VC.recording = false;
  // Clique de parar: fecha o trecho agora (sem os 550 ms de pausa do VAD).
  vcEmitSegment('all');
  VC.pre = [];
}

function vcCloseMic(){
  vcCaptureDiscard();
  if (VC.node) { VC.node.onaudioprocess = null; VC.node.disconnect(); }
  if (VC.src) VC.src.disconnect();
  if (VC.stream) VC.stream.getTracks().forEach(function(t){ t.stop(); });
  VC.node = VC.src = VC.stream = null;
}

function vcFrame(input){
  if (!VC.recording) return; // fora da gravação nada do ambiente entra na ligação
  var f = new Float32Array(input);
  var sum = 0;
  for (var i = 0; i < f.length; i++) sum += f[i] * f[i];
  var rms = Math.sqrt(sum / f.length);
  var frameMs = VC_FRAME / VC.rate * 1000;
  var loud = rms > Math.max(VC.noise * 3, VC_MIN_LOUD);
  if (!VC.hasSpeech) {
    if (!loud) VC.noise = VC.noise * 0.95 + rms * 0.05;
    VC.pre.push(f);
    if (VC.pre.length * frameMs > VC_PREROLL_MS) VC.pre.shift();
    VC.voiced = loud ? VC.voiced + 1 : 0;
    if (VC.voiced * frameMs >= VC_START_MS) {
      VC.hasSpeech = true; VC.buf = VC.pre; VC.pre = [];
      VC.silent = 0; VC.speechMs = VC.voiced * frameMs;
      VC.lastLoud = VC.buf.length - 1;
    }
    return;
  }
  VC.buf.push(f);
  if (loud) {
    VC.lastLoud = VC.buf.length - 1;
    VC.silent = 0;
    VC.speechMs += frameMs;
  } else {
    VC.silent += frameMs;
  }
  var dur = VC.buf.length * frameMs;
  if (VC.silent >= VC_END_MS) {
    vcEmitSegment('trim'); // pausa natural: entrega este pedaço e continua gravando
  } else if (dur >= VC_SEG_MS) {
    vcEmitSegment('trim'); // fala longa: manda em pedaços para a IA ouvir antes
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

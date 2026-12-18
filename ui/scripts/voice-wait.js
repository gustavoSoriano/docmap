// Ligação de voz: sinais de espera, sem idioma. Só sons — o DocMap não fala
// frase nenhuma por conta própria (a frase de aviso, se houver, vem da IA).
//   · A IA mandou `working` (vai demorar): som de espera agora e a cada 12 s
//     até a resposta chegar ou o usuário falar de novo.
//   · Rede de segurança: a IA recebeu a fala mas está calada há 4 s e não
//     mandou `working` → o mesmo som, uma vez. Só se ela RECEBEU (deliveredSeq):
//     se a IA saiu da linha, tocar "estou vendo" seria mentir.

var VW_REPEAT_MS = 12000;
var VW_SILENT_MS = 4000;
var VW = { timer: null, working: false, lastCue: 0, deliveredAt: 0, deliveredFor: 0, nudged: 0 };

// Dois tons suaves descendo: "um momento". Só tocam fora da gravação.
function vcWaitCue(){
  if (!VC.ctx) return;
  VW.lastCue = performance.now();
  var t = VC.ctx.currentTime;
  [[523, 0], [392, 0.16]].forEach(function(n){
    var osc = VC.ctx.createOscillator(), g = VC.ctx.createGain();
    osc.frequency.value = n[0];
    g.gain.setValueAtTime(0.0001, t + n[1]);
    g.gain.exponentialRampToValueAtTime(0.035, t + n[1] + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.14);
    osc.connect(g); g.connect(VC.ctx.destination);
    osc.start(t + n[1]); osc.stop(t + n[1] + 0.15);
  });
}

function vcAwaitingReply(){ return VCALL.lastSent > VCALL.lastReplied; }
function vcBusyAudio(){
  return !!VP.playing || VP.queue.length > 0 ||
    (typeof VCALL !== 'undefined' && (VCALL.recording || VCALL.posting > 0));
}

/** Chamado a cada snapshot do servidor. */
function vcWaitUpdate(snap){
  if (snap.deliveredSeq >= VCALL.lastSent && VW.deliveredFor !== VCALL.lastSent) {
    VW.deliveredFor = VCALL.lastSent;
    VW.deliveredAt = performance.now();
  }
  var was = VW.working;
  VW.working = !!snap.working;
  if (VW.working && !was) {
    console.info('[voice] IA avisou que vai demorar');
    if (vcBusyAudio()) VW.lastCue = performance.now(); // o aviso falado já cobre
    else vcWaitCue();
  }
}

function vcWaitTick(){
  if (!VCALL.on || vcBusyAudio()) return;
  var now = performance.now();
  if (VW.working) {
    if (now - VW.lastCue >= VW_REPEAT_MS) vcWaitCue();
    return;
  }
  var received = VW.deliveredFor === VCALL.lastSent && VW.deliveredAt > 0;
  if (vcAwaitingReply() && received && VW.nudged !== VCALL.lastSent &&
      now - VW.deliveredAt >= VW_SILENT_MS) {
    VW.nudged = VCALL.lastSent;
    console.info('[voice] IA calada após receber a fala: som de espera');
    vcWaitCue();
  }
}

function vcWaitStart(){
  vcWaitStop();
  VW.timer = setInterval(vcWaitTick, 500);
}
function vcWaitStop(){
  if (VW.timer) clearInterval(VW.timer);
  VW.timer = null; VW.working = false; VW.deliveredAt = 0; VW.deliveredFor = 0; VW.nudged = 0;
}

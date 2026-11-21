// ════ Estudo — pomodoro: foco 25, pausa 5, pausa longa 15 a cada 4 focos ════
// Só orienta o ritmo: não bloqueia nada. Vive na memória da tela (não é salvo).
// Usa horário absoluto (endsAt), então não atrasa com a aba em segundo plano.
// depends on: dom.js ($, toast)

const POMO_FOCUS = 25 * 60;
const POMO_SHORT = 5 * 60;
const POMO_LONG = 15 * 60;
const POMO_CYCLE = 4;
const POMO_RING = 119.38; // circunferência do anel (2π · 19)

const POMO_LABEL = { focus: 'Foco', short: 'Pausa curta', long: 'Pausa longa' };
const POMO_LENGTH = { focus: POMO_FOCUS, short: POMO_SHORT, long: POMO_LONG };

const pomo = { phase: 'focus', left: POMO_FOCUS, running: false, endsAt: 0, done: 0, timer: null };
let pomoAudio = null;

const pomoClock = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

// O áudio só destrava com um gesto do usuário: cria na primeira vez que ele inicia.
const pomoPrimeAudio = () => {
  if (pomoAudio) return;
  try {
    pomoAudio = new (window.AudioContext || window.webkitAudioContext)();
  } catch (err) {
    console.error('Pomodoro: sem áudio neste webview', err);
  }
};

const pomoBeep = () => {
  if (!pomoAudio) return;
  pomoAudio.resume().then(() => {
    const osc = pomoAudio.createOscillator();
    const gain = pomoAudio.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, pomoAudio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, pomoAudio.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, pomoAudio.currentTime + 0.7);
    osc.connect(gain).connect(pomoAudio.destination);
    osc.start();
    osc.stop(pomoAudio.currentTime + 0.75);
  }).catch((err) => console.error('Pomodoro: falha ao tocar o aviso', err));
};

const pomoRender = () => {
  const root = $('study-pomo');
  if (!root) return;
  root.dataset.phase = pomo.phase;
  root.classList.toggle('running', pomo.running);
  $('study-pomo-time').textContent = pomoClock(pomo.left);
  $('study-pomo-label').textContent = POMO_LABEL[pomo.phase];
  const spent = 1 - pomo.left / POMO_LENGTH[pomo.phase];
  $('study-pomo-ring').setAttribute('stroke-dashoffset', String(POMO_RING * spent));
  $('study-pomo-toggle').innerHTML = ICON(pomo.running ? 'pause' : 'play');
  $('study-pomo-toggle').title = pomo.running ? 'Pausar' : 'Começar';
  const filled = pomo.done % POMO_CYCLE;
  $('study-pomo-dots').innerHTML = Array.from({ length: POMO_CYCLE }, (_, i) =>
    `<i class="${i < filled || (pomo.done > 0 && filled === 0 && pomo.phase === 'long') ? 'on' : ''}"></i>`).join('');
  const onBreak = pomo.phase !== 'focus' && pomo.running;
  const banner = $('study-break');
  if (banner) {
    banner.hidden = !onBreak;
    if (onBreak) $('study-break-time').textContent = pomoClock(pomo.left);
  }
};

const pomoStop = () => {
  clearInterval(pomo.timer);
  pomo.timer = null;
  pomo.running = false;
};

const pomoStart = () => {
  pomoPrimeAudio();
  pomo.running = true;
  pomo.endsAt = Date.now() + pomo.left * 1000;
  clearInterval(pomo.timer);
  pomo.timer = setInterval(pomoTick, 500);
  pomoRender();
};

const pomoEnter = (phase, autostart) => {
  pomoStop();
  pomo.phase = phase;
  pomo.left = POMO_LENGTH[phase];
  if (autostart) pomoStart();
  else pomoRender();
};

// Fim de uma fase: o foco abre a pausa sozinho; a pausa espera você voltar.
const pomoComplete = (counted) => {
  if (pomo.phase === 'focus') {
    if (counted) pomo.done += 1;
    const long = counted && pomo.done % POMO_CYCLE === 0;
    pomoEnter(long ? 'long' : 'short', true);
    if (counted) {
      pomoBeep();
      toast(long ? 'Foco concluído. Pausa longa de 15 minutos: levante e respire.' : 'Foco concluído. Pausa de 5 minutos: levante e beba água.');
    }
    return;
  }
  pomoEnter('focus', false);
  if (counted) {
    pomoBeep();
    toast('A pausa acabou. Quando quiser, comece o próximo foco.');
  }
};

const pomoTick = () => {
  if (!pomo.running) return;
  pomo.left = Math.max(0, Math.round((pomo.endsAt - Date.now()) / 1000));
  if (pomo.left === 0) pomoComplete(true);
  else pomoRender();
};

const pomoToggle = () => {
  if (pomo.running) {
    pomoTick();
    pomoStop();
    pomoRender();
  } else {
    pomoStart();
  }
};

const pomoSkip = () => pomoComplete(false);

const pomoReset = () => {
  pomo.done = 0;
  pomoEnter('focus', false);
};

document.addEventListener('DOMContentLoaded', pomoRender);
// Ao voltar para a janela, acerta o relógio na hora.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') pomoTick();
});

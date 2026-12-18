// Ligação de voz: o FAB em si. Arraste o próprio botão para qualquer lugar
// (clique sem mover abre a ligação e, já na ligação, grava/para a gravação;
// mover mais de 4 px vira arrasto). A posição é lembrada POR TELA, em
// proporção da janela, e fica sempre dentro dela. Antes de ligar, confere se
// whisper/modelo/edge-tts existem e, se faltar algo, mostra como instalar em
// vez de abrir a ligação.

var vfab = document.getElementById('vfab');
var vfabWrap = document.getElementById('vfab-wrap');
var VFAB_POS_KEY = 'docmap-voice-pos';
var VFAB_MARGIN = 8;
var VFAB_DRAG_PX = 4;
var VDRAG = { id: null, sx: 0, sy: 0, ox: 0, oy: 0, moved: false, justDragged: false };

// ── Posição (fx/fy = fração do espaço livre; sem nada salvo, canto do CSS) ──
function vcPosKey(){ return VFAB_POS_KEY + ':' + currentMode; }
function vcFreeSpace(){
  return { w: window.innerWidth - vfabWrap.offsetWidth - 2 * VFAB_MARGIN,
    h: window.innerHeight - vfabWrap.offsetHeight - 2 * VFAB_MARGIN };
}
function vcPlace(x, y){
  var f = vcFreeSpace();
  var cx = Math.min(Math.max(x, VFAB_MARGIN), VFAB_MARGIN + Math.max(0, f.w));
  var cy = Math.min(Math.max(y, VFAB_MARGIN), VFAB_MARGIN + Math.max(0, f.h));
  vfabWrap.style.setProperty('--vfab-x', cx + 'px');
  vfabWrap.style.setProperty('--vfab-y', cy + 'px');
  vfabWrap.classList.add('placed');
  return { x: cx, y: cy };
}
function vcLoadPos(){
  var saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(vcPosKey()) || 'null');
  } catch (err) {
    console.error('[voice] não li a posição salva do botão', err);
  }
  if (!saved || typeof saved.fx !== 'number' || typeof saved.fy !== 'number') {
    vfabWrap.classList.remove('placed');
    vfabWrap.style.removeProperty('--vfab-x');
    vfabWrap.style.removeProperty('--vfab-y');
    return;
  }
  var f = vcFreeSpace();
  vcPlace(VFAB_MARGIN + saved.fx * f.w, VFAB_MARGIN + saved.fy * f.h);
}
function vcSavePos(p){
  var f = vcFreeSpace();
  var pos = { fx: f.w > 0 ? (p.x - VFAB_MARGIN) / f.w : 1, fy: f.h > 0 ? (p.y - VFAB_MARGIN) / f.h : 1 };
  try {
    localStorage.setItem(vcPosKey(), JSON.stringify(pos));
  } catch (err) {
    console.error('[voice] não salvei a posição do botão', err);
  }
}
document.addEventListener('docmap:mode', vcLoadPos);
window.addEventListener('resize', vcLoadPos);

// ── Arrasto (o próprio botão) ──
// Iframes (Blueprint) engolem o ponteiro e a captura não os atravessa: eles
// ficam sem eventos desde o pointerdown, e o movimento é ouvido na janela.
function vcDragMove(e){
  if (VDRAG.id !== e.pointerId) return;
  if (!VDRAG.moved) {
    if (Math.abs(e.clientX - VDRAG.sx) + Math.abs(e.clientY - VDRAG.sy) < VFAB_DRAG_PX) return;
    VDRAG.moved = true;
    vfabWrap.classList.add('dragging');
  }
  vcPlace(e.clientX - VDRAG.ox, e.clientY - VDRAG.oy);
}
function vcEndDrag(e){
  if (VDRAG.id !== e.pointerId) return;
  VDRAG.id = null;
  window.removeEventListener('pointermove', vcDragMove, true);
  window.removeEventListener('pointerup', vcEndDrag, true);
  window.removeEventListener('pointercancel', vcEndDrag, true);
  document.body.classList.remove('vfab-dragging');
  if (!VDRAG.moved) return;
  vfabWrap.classList.remove('dragging');
  vcSavePos(vcPlace(e.clientX - VDRAG.ox, e.clientY - VDRAG.oy));
  VDRAG.justDragged = true; // o click que vem depois do arrasto não liga/desliga
}
vfab.addEventListener('pointerdown', function(e){
  if (e.button !== 0) return;
  var r = vfabWrap.getBoundingClientRect();
  VDRAG.id = e.pointerId; VDRAG.moved = false;
  VDRAG.sx = e.clientX; VDRAG.sy = e.clientY;
  VDRAG.ox = e.clientX - r.left; VDRAG.oy = e.clientY - r.top;
  document.body.classList.add('vfab-dragging');
  window.addEventListener('pointermove', vcDragMove, true);
  window.addEventListener('pointerup', vcEndDrag, true);
  window.addEventListener('pointercancel', vcEndDrag, true);
});
function vcConsumeDrag(){
  var was = VDRAG.justDragged;
  VDRAG.justDragged = false;
  return was;
}
vcLoadPos();

// ── Dependências ──
function vcCheckHealth(){
  return fetch('/voice/health').then(vcOk).then(function(h){
    if (h.ready) return true;
    vcShowHealth(h.missing || []);
    return false;
  });
}
function vcShowHealth(missing){
  var list = $('voice-health-list');
  list.innerHTML = missing.map(function(m){
    return '<div class="voice-health-cmd"><span class="status warn">' + escHtml(m.dep) +
      '</span><button type="button" class="voice-health-code" title="Copiar comando">' +
      escHtml(m.cmd) + '</button></div>';
  }).join('');
  list.querySelectorAll('.voice-health-code').forEach(function(btn){
    btn.addEventListener('click', function(){ copyToClipboard(btn.textContent, 'Comando copiado'); });
  });
  $('voice-health-overlay').classList.add('visible');
}
function vcCloseHealth(e){
  if (e && e.target !== e.currentTarget) return;
  $('voice-health-overlay').classList.remove('visible');
}

function vcMicMessage(err){
  return err && err.name === 'NotAllowedError'
    ? 'microfone bloqueado: libere em Ajustes do Sistema, Privacidade, Microfone'
    : 'não consegui abrir a ligação';
}

// Cartões são formas comuns com referência à nota original. O conteúdo nunca
// é copiado para o documento da lousa; o editor é o mesmo usado nas Trilhas.
export const NOTE_CARDS_HUD = `
<button id="note-add" class="ghost-btn" type="button" title="Adicionar uma nota ao Blueprint" aria-label="Adicionar nota"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>Nota</span></button>
<button id="note-change" class="ghost-btn" type="button" hidden>Trocar nota</button>`;

export const NOTE_CARDS_HTML = `
<div id="note-cards"></div>
<div id="note-pick" class="app-modal-overlay" role="dialog" aria-modal="true" aria-label="Escolher nota">
  <div class="app-modal">
    <div class="app-modal-head"><span>Escolher nota</span><button id="note-pick-close" type="button" aria-label="Fechar">×</button></div>
    <div class="app-modal-body"><input id="note-search" type="search" placeholder="Buscar nota" autocomplete="off"><div id="note-list"></div></div>
    <div class="app-modal-actions"><button id="note-pick-cancel" class="tool-btn" type="button">Cancelar</button></div>
  </div>
</div>
<div id="note-editor-modal" class="app-modal-overlay" role="dialog" aria-modal="true" aria-label="Editar nota">
  <div class="app-modal note-editor-modal">
    <div class="app-modal-head"><span>Nota</span><button id="note-editor-close" type="button" aria-label="Fechar">×</button></div>
    <iframe id="note-editor-frame" title="Editor da nota"></iframe>
  </div>
</div>`;

export const NOTE_CARDS_CSS = `
#note-change[hidden]{display:none}
#note-cards{position:absolute;inset:0;z-index:20;pointer-events:none;overflow:hidden}
.note-card{position:absolute;overflow:hidden;pointer-events:none;border:1px solid var(--border-mid);border-radius:10px;background:var(--surface-2);color:var(--text);display:flex;flex-direction:column;box-shadow:var(--sh-sm);transform-origin:center}
.note-card[hidden],.note-card-edit[hidden]{display:none}
.note-card-head{display:flex;align-items:center;gap:8px;padding:12px 14px 8px;border-bottom:1px solid var(--border-soft);font-weight:650;font-size:14px;min-height:45px}
.note-card-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.note-card-edit{pointer-events:auto;cursor:pointer;border:1px solid var(--border-mid);border-radius:6px;padding:5px 8px;background:var(--surface-3);color:var(--text);font:inherit;font-size:12px}
.note-card-body{flex:1;min-height:0;padding:12px 14px;overflow-x:hidden;overflow-y:auto;overflow-wrap:anywhere;font-size:13px;line-height:1.5;color:var(--text-2);scrollbar-width:thin;scrollbar-color:var(--border-hi) transparent}
.note-card-body:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.note-card-body > :first-child{margin-top:0}
.note-card-body > :last-child{margin-bottom:0}
.note-card-body p,.note-card-body ul,.note-card-body ol,.note-card-body blockquote,.note-card-body pre,.note-card-body table{margin:0 0 10px}
.note-card-body h1,.note-card-body h2,.note-card-body h3,.note-card-body h4,.note-card-body h5,.note-card-body h6{margin:12px 0 6px;color:var(--text);line-height:1.3;font-weight:650}
.note-card-body h1{font-size:1.3em}.note-card-body h2{font-size:1.2em}.note-card-body h3,.note-card-body h4,.note-card-body h5,.note-card-body h6{font-size:1.1em}
.note-card-body ul,.note-card-body ol{padding-left:20px}
.note-card-body blockquote{padding-left:10px;border-left:2px solid var(--border-hi);color:var(--text-3)}
.note-card-body pre,.note-card-body code{font-family:var(--font-mono);font-size:.92em}
.note-card-body pre{padding:8px;background:var(--surface-3);border-radius:var(--r-sm);white-space:pre-wrap}
.note-card-body a{color:var(--accent-text)}
.note-card-body img{max-width:100%;height:auto}
.note-card-body table{border-collapse:collapse;max-width:100%;font-size:.95em}
.note-card-body th,.note-card-body td{padding:4px 6px;border:1px solid var(--border-mid);text-align:left}
#note-list{display:flex;flex-direction:column;gap:4px;max-height:320px;overflow:auto}
.note-pick-row{border:0;border-radius:var(--r-md);padding:10px 12px;background:transparent;color:var(--text);text-align:left;cursor:pointer;font:inherit}
.note-pick-row:hover{background:var(--surface-3)}
.note-pick-empty{padding:16px 4px;color:var(--text-3)}
.note-editor-modal{width:min(1000px,94vw);height:min(800px,90vh);max-width:none;display:flex;flex-direction:column}
#note-editor-frame{width:100%;flex:1;min-height:0;border:0;background:var(--surface)}
#cconfirm{z-index:240}
`;

export const NOTE_CARDS_JS = `
var noteLayer = document.getElementById('note-cards');
var notePicker = document.getElementById('note-pick');
var noteSearch = document.getElementById('note-search');
var noteList = document.getElementById('note-list');
var noteEditorModal = document.getElementById('note-editor-modal');
var noteEditorFrame = document.getElementById('note-editor-frame');
var noteChange = document.getElementById('note-change');
var noteCards = {};
var noteCache = {};
var noteChoices = [];
var noteTarget = null;
var noteSyncPending = false;
var noteLoading = {};
var noteEditVersion = 0;
var noteSavedVersion = 0;

function refreshCardNote(id){
  if (noteLoading[id]) return;
  noteLoading[id] = true;
  fetch('/notes/' + encodeURIComponent(id), { cache: 'no-store' }).then(function(r){
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Falha ao carregar nota');
    return r.json();
  }).then(function(n){ noteCache[id] = n; queueNoteSync(); }).catch(function(){
    if (!(id in noteCache)) { noteCache[id] = undefined; queueNoteSync(); }
  }).finally(function(){ delete noteLoading[id]; });
}
function ensureNoteCard(shape){
  if (noteCards[shape.id]) return noteCards[shape.id];
  var card = document.createElement('div');
  card.className = 'note-card';
  var head = document.createElement('div'); head.className = 'note-card-head';
  var title = document.createElement('span'); title.className = 'note-card-title';
  var edit = document.createElement('button'); edit.type = 'button'; edit.className = 'note-card-edit'; edit.textContent = 'Abrir';
  edit.onclick = function(e){
    e.stopPropagation();
    var s = store.get(shape.id);
    if (s && s.noteId) openNoteEditor(s.noteId);
  };
  var body = document.createElement('div'); body.className = 'note-card-body';
  body.tabIndex = 0; body.setAttribute('aria-label', 'Prévia da nota, conteúdo rolável');
  head.appendChild(title); head.appendChild(edit); card.appendChild(head); card.appendChild(body);
  noteLayer.appendChild(card);
  noteCards[shape.id] = { el: card, title: title, body: body, edit: edit };
  return noteCards[shape.id];
}
function renderCardContent(card, content){
  if (card.renderedContent === content) return;
  card.renderedContent = content;
  if (!content) { card.body.textContent = 'Nota vazia'; return; }
  if (!window.marked || !window.DOMPurify) { card.body.textContent = content; return; }
  try {
    card.body.innerHTML = window.DOMPurify.sanitize(window.marked.parse(content), {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input'],
      FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover'],
    });
  } catch(e) { card.body.textContent = content; }
}
function syncNoteCards(){
  var alive = {};
  store.shapes().filter(function(s){ return s.type === 'geo' && typeof s.noteId === 'string' && s.noteId; }).forEach(function(s){
    alive[s.id] = true;
    var card = ensureNoteCard(s);
    var p = board.editor.pageToScreen(s.x, s.y);
    var z = board.editor.camera.z;
    var w = (s.props.w || 1) * z, h = (s.props.h || 1) * z;
    card.el.style.left = p.x + 'px'; card.el.style.top = p.y + 'px';
    card.el.style.width = w + 'px'; card.el.style.height = h + 'px';
    card.el.style.transform = 'rotate(' + (s.rot || 0) + 'rad)';
    card.el.hidden = w < 80 || h < 45;
    var n = noteCache[s.noteId];
    if (!(s.noteId in noteCache)) { card.title.textContent = 'Carregando nota…'; card.body.textContent = ''; card.renderedContent = null; refreshCardNote(s.noteId); }
    else if (n === null) { card.title.textContent = 'Nota não encontrada'; card.body.textContent = 'Selecione o cartão para vincular outra nota.'; card.renderedContent = null; }
    else if (!n) { card.title.textContent = 'Não foi possível carregar'; card.body.textContent = 'Tentaremos novamente.'; card.renderedContent = null; }
    else { card.title.textContent = n.title || 'Sem título'; renderCardContent(card, n.content || ''); }
    card.edit.hidden = !n;
  });
  Object.keys(noteCards).forEach(function(id){ if (!alive[id]) { noteCards[id].el.remove(); delete noteCards[id]; } });
  var selected = selectedGeo();
  noteChange.hidden = !(selected && selected.noteId);
}
function queueNoteSync(){
  if (noteSyncPending) return;
  noteSyncPending = true;
  requestAnimationFrame(function(){ noteSyncPending = false; syncNoteCards(); });
}
// A camada da nota deixa os gestos de seleção e arrasto chegarem à lousa.
// Capturamos apenas a rolagem sobre conteúdo que realmente ultrapassa o cartão.
document.addEventListener('wheel', function(e){
  if (e.ctrlKey || e.metaKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !boardEl.contains(e.target)) return;
  var z = board.editor.camera.z;
  var hit = null;
  store.shapes().forEach(function(s){
    var card = noteCards[s.id];
    if (!card || card.el.hidden || card.body.scrollHeight <= card.body.clientHeight + 1) return;
    var p = board.editor.pageToScreen(s.x, s.y);
    var w = (s.props.w || 1) * z, h = (s.props.h || 1) * z;
    var dx = e.clientX - (p.x + w / 2), dy = e.clientY - (p.y + h / 2);
    var angle = -(s.rot || 0), cos = Math.cos(angle), sin = Math.sin(angle);
    var x = dx * cos - dy * sin + w / 2, y = dx * sin + dy * cos + h / 2;
    var body = card.body;
    if (x < body.offsetLeft || x > body.offsetLeft + body.clientWidth ||
        y < body.offsetTop || y > body.offsetTop + body.clientHeight) return;
    if (!hit || (s.z || 0) > hit.z) hit = { body: body, z: s.z || 0 };
  });
  if (!hit) return;
  var factor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? hit.body.clientHeight : 1;
  hit.body.scrollTop += e.deltaY * factor;
  e.preventDefault();
  e.stopPropagation();
}, { capture: true, passive: false });
function renderNoteChoices(){
  var q = noteSearch.value.trim().toLowerCase();
  var rows = noteChoices.filter(function(n){ return (n.title + ' ' + (n.preview || '') + ' ' + (n.tags || []).join(' ')).toLowerCase().indexOf(q) !== -1; });
  noteList.textContent = '';
  if (!rows.length) { var empty = document.createElement('div'); empty.className = 'note-pick-empty'; empty.textContent = 'Nenhuma nota encontrada.'; noteList.appendChild(empty); }
  rows.forEach(function(n){
    var b = document.createElement('button'); b.type = 'button'; b.className = 'note-pick-row'; b.textContent = n.title || 'Sem título';
    b.onclick = function(){ chooseCardNote(n); }; noteList.appendChild(b);
  });
}
function openNotePicker(target){
  noteTarget = target || null; noteSearch.value = ''; noteChoices = []; noteList.textContent = 'Carregando…';
  notePicker.classList.add('visible');
  fetch('/notes').then(function(r){ if (!r.ok) throw new Error(); return r.json(); }).then(function(rows){ noteChoices = Array.isArray(rows) ? rows : []; renderNoteChoices(); }).catch(function(){ noteList.textContent = 'Não foi possível carregar as notas.'; });
  setTimeout(function(){ noteSearch.focus(); }, 30);
}
function closeNotePicker(){ notePicker.classList.remove('visible'); noteTarget = null; }
function chooseCardNote(n){
  var target = noteTarget && store.get(noteTarget);
  closeNotePicker();
  if (target) store.update(target.id, { noteId: n.id });
  else {
    var pos = board.editor.screenToPage(boardEl.clientWidth / 2 - 180, boardEl.clientHeight / 2 - 130);
    var id = newId();
    store.put({ id: id, typeName: 'shape', type: 'geo', x: pos.x, y: pos.y, rot: 0, z: store.maxZ() + 1, noteId: n.id,
      props: { geo: 'rectangle', w: 360, h: 260, color: 'grey', size: 'm', dash: 'solid', fill: 'solid', font: 'sans' } });
    board.editor.setTool('select'); board.editor.setSelection([id]);
  }
  refreshCardNote(n.id);
}
function openNoteEditor(id){
  noteEditVersion = 0; noteSavedVersion = 0;
  noteEditorFrame.src = '/?embed=note:' + encodeURIComponent(id);
  noteEditorModal.classList.add('visible');
}
function closeNoteEditor(){
  function close(){
    noteEditorModal.classList.remove('visible'); noteEditorFrame.src = 'about:blank';
    Object.keys(noteCache).forEach(refreshCardNote);
  }
  if (noteEditVersion !== noteSavedVersion) {
    askConfirm('Há alterações não salvas na nota. Deseja fechar mesmo assim?', 'Fechar', true).then(function(ok){ if (ok) close(); });
  } else close();
}
noteEditorFrame.addEventListener('load', function(){
  if (!noteEditorModal.classList.contains('visible')) return;
  try {
    var win = noteEditorFrame.contentWindow;
    var doc = win.document;
    doc.addEventListener('input', function(e){
      if (e.target.closest('#notes-editor-form')) noteEditVersion++;
    });
    var originalFetch = win.fetch.bind(win);
    win.fetch = function(input, options){
      var version = noteEditVersion;
      return originalFetch(input, options).then(function(response){
        if (options && options.method === 'PUT' && /^\\/notes\\/[^/]+$/.test(String(input)) && response.ok) noteSavedVersion = version;
        return response;
      });
    };
  } catch(e) { /* O editor continua disponível mesmo se o frame não puder ser inspecionado. */ }
});
document.getElementById('note-add').onclick = function(){ openNotePicker(null); };
noteChange.onclick = function(){ var s = selectedGeo(); if (s && s.noteId) openNotePicker(s.id); };
document.getElementById('note-pick-close').onclick = closeNotePicker;
document.getElementById('note-pick-cancel').onclick = closeNotePicker;
noteSearch.oninput = renderNoteChoices;
notePicker.addEventListener('pointerdown', function(e){ if (e.target === notePicker) closeNotePicker(); });
document.getElementById('note-editor-close').onclick = closeNoteEditor;
noteEditorModal.addEventListener('pointerdown', function(e){ if (e.target === noteEditorModal) closeNoteEditor(); });
document.addEventListener('keydown', function(e){ if (e.key === 'Escape') { if (noteEditorModal.classList.contains('visible')) closeNoteEditor(); else if (notePicker.classList.contains('visible')) closeNotePicker(); } });
board.editor.on('camera', queueNoteSync);
board.editor.on('selection', queueNoteSync);
store.listen(queueNoteSync);
function refreshVisibleNotes(){
  if (document.hidden) return;
  var ids = new Set();
  store.shapes().forEach(function(s){ if (s.noteId) ids.add(s.noteId); });
  ids.forEach(refreshCardNote);
}
setInterval(refreshVisibleNotes, 5000);
window.addEventListener('focus', refreshVisibleNotes);
document.addEventListener('visibilitychange', refreshVisibleNotes);
queueNoteSync();
`;

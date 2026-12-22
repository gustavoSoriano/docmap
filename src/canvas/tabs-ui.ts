// Faixa de abas do blueprint: trocar de aba (mesmo socket, `subscribe`),
// criar, renomear, excluir (com confirmação) e o selo de atividade numa aba
// que mudou fora da vista. O estado de conexão/troca vive em ws-client-ui.ts.
//
// Strings injetadas em page.ts; o JS roda no mesmo módulo da página e
// reaproveita `askConfirm`, `showToast`, `showToastUndo`, `currentTab`,
// `pendingTab`, `wsSend` e `notifyParentTab`.

const SVG = (inner: string): string =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

// Mesmos traços de ui/scripts/icons.js (plus, pencil, trash).
const ICON_PLUS = SVG('<path d="M5 12h14"/><path d="M12 5v14"/>');
const ICON_PENCIL = SVG(
  '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
);
const ICON_TRASH = SVG(
  '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
);

export const TABS_CSS = `
#hud-tabs{flex:1 1 260px;min-width:0;max-width:min(760px,100%);padding:5px;gap:4px}
#tabs-strip{display:flex;align-items:center;gap:2px;min-width:0;overflow-x:auto;scrollbar-width:none}
#tabs-strip::-webkit-scrollbar{display:none}
.ctab{flex-shrink:0;height:30px;padding:0 10px;border:0;border-radius:var(--r-sm);background:transparent;color:var(--text-2);font:580 var(--fs-sm)/1 var(--font-ui);display:inline-flex;align-items:center;gap:7px;white-space:nowrap;cursor:pointer;transition:background var(--dur),color var(--dur)}
.ctab:hover{background:var(--surface-3);color:var(--text)}
.ctab.on{background:var(--surface-4);color:var(--text);box-shadow:inset 0 -2px 0 var(--accent)}
.ctab:focus-visible{outline:2px solid var(--info);outline-offset:1px}
.ctab-title{max-width:160px;overflow:hidden;text-overflow:ellipsis}
.ctab .status{gap:0}
.tabs-actions{display:flex;align-items:center;gap:2px;flex-shrink:0;padding-left:4px;border-left:1px solid var(--border-mid)}
.tabs-actions .ghost-btn{padding:0 8px}
.tabs-actions [hidden]{display:none}
#ctab-error{color:var(--danger);font-size:var(--fs-sm)}
#ctab-error[hidden]{display:none}
`;

/** Grupo do HUD entre o título e as ações da lousa. */
export const TABS_HUD = `
  <div class="hud-group" id="hud-tabs">
    <div id="tabs-strip" role="tablist" aria-label="Abas do blueprint"></div>
    <div class="tabs-actions">
      <button id="tab-add" class="ghost-btn" type="button" title="Nova aba" aria-label="Nova aba">${ICON_PLUS}</button>
      <button id="tab-rename" class="ghost-btn" type="button" title="Renomear esta aba" aria-label="Renomear aba">${ICON_PENCIL}</button>
      <button id="tab-delete" class="ghost-btn danger" type="button" title="Excluir esta aba" aria-label="Excluir aba" hidden>${ICON_TRASH}</button>
    </div>
  </div>`;

export const TABS_HTML = `
<div id="ctab-modal" class="app-modal-overlay" role="dialog" aria-modal="true">
  <form class="app-modal" id="ctab-form">
    <div class="app-modal-head"><span id="ctab-modal-title">Nova aba</span></div>
    <div class="app-modal-body">
      <label><span>Nome da aba</span><input id="ctab-name" type="text" maxlength="60" autocomplete="off" placeholder="Ex.: Pagamentos"></label>
      <p id="ctab-error" hidden></p>
    </div>
    <div class="app-modal-actions">
      <button type="button" id="ctab-cancel" class="tool-btn">Cancelar</button>
      <button type="submit" id="ctab-ok" class="tool-btn primary">Criar</button>
    </div>
  </form>
</div>`;

export const TABS_JS = `
// ── Abas: faixa, criar, renomear, excluir, selo de atividade ──
var tabsList = [];
var tabsSeen = {};
var tabsDot = {};
var tabsStrip = document.getElementById('tabs-strip');
var tabModal = { el: document.getElementById('ctab-modal'), mode: 'create', id: null };

function tabById(id){
  for (var i = 0; i < tabsList.length; i++) if (tabsList[i].id === id) return tabsList[i];
  return null;
}

function tabsJson(r){
  return r.json().then(function(d){
    if (!r.ok) throw new Error((d && d.message) || ('HTTP ' + r.status));
    return d;
  });
}

function renderTabs(){
  var active = pendingTab || currentTab;
  tabsStrip.textContent = '';
  tabsList.forEach(function(t){
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ctab' + (t.id === active ? ' on' : '');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', t.id === active ? 'true' : 'false');
    b.dataset.tab = t.id;
    b.title = t.title + (t.broken ? ' (somente leitura: arquivo ilegível)' : '');
    var name = document.createElement('span');
    name.className = 'ctab-title';
    name.textContent = t.title;
    b.appendChild(name);
    var mark = t.broken ? 'danger' : (tabsDot[t.id] && t.id !== active ? 'info' : '');
    if (mark) {
      var dot = document.createElement('span');
      dot.className = 'status ' + mark;
      dot.setAttribute('aria-label', t.broken ? 'Somente leitura' : 'Mudou desde que você saiu');
      b.appendChild(dot);
    }
    tabsStrip.appendChild(b);
  });
  document.getElementById('tab-delete').hidden = tabsList.length < 2;
}

// Lista vinda do servidor (WS 'tabs'): acende o selo das abas que mudaram
// enquanto esta tela olhava outra.
function onTabsList(msg){
  var first = tabsList.length === 0;
  tabsList = msg.tabs || [];
  tabsList.forEach(function(t){
    var seen = tabsSeen[t.id];
    if (first || t.id === currentTab || seen === undefined) tabsSeen[t.id] = t.updatedAt;
    else if (t.updatedAt !== seen) tabsDot[t.id] = true;
  });
  renderTabs();
  notifyParentTab();
}

function markTabSeen(id){
  var t = tabById(id);
  tabsSeen[id] = t ? t.updatedAt : null;
  tabsDot[id] = false;
}

function switchTab(id){
  if (!id || id === currentTab || id === pendingTab) return;
  if (!wsSend({ type: 'subscribe', tabId: id })) { showToast('Sem conexão; tente de novo'); return; }
  pendingTab = id;
  renderTabs();
}

function openTabModal(mode, id){
  var t = id ? tabById(id) : null;
  tabModal.mode = mode;
  tabModal.id = id || null;
  document.getElementById('ctab-modal-title').textContent = mode === 'create' ? 'Nova aba' : 'Renomear aba';
  document.getElementById('ctab-ok').textContent = mode === 'create' ? 'Criar' : 'Salvar';
  document.getElementById('ctab-error').hidden = true;
  var input = document.getElementById('ctab-name');
  input.value = t ? t.title : '';
  tabModal.el.classList.add('visible');
  input.focus();
  input.select();
}

function closeTabModal(){ tabModal.el.classList.remove('visible'); }

function tabModalError(msg){
  var el = document.getElementById('ctab-error');
  el.textContent = msg;
  el.hidden = false;
}

function submitTabModal(){
  var title = document.getElementById('ctab-name').value;
  var creating = tabModal.mode === 'create';
  var url = creating ? '/canvas/tabs' : '/canvas/tabs/' + encodeURIComponent(tabModal.id);
  fetch(url, {
    method: creating ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: title }),
  }).then(tabsJson).then(function(d){
    closeTabModal();
    if (creating) switchTab(d.tab.id);
    else showToast('Aba renomeada');
  }).catch(function(err){
    console.error('[canvas] salvar aba', err);
    tabModalError(err.message || 'Falha ao salvar a aba');
  });
}

function deleteCurrentTab(){
  var t = tabById(currentTab);
  if (!t) return;
  var lines = ['Excluir a aba "' + t.title + '" para todos?', 'O arquivo vai para a lixeira do docmap (canvas/trash) e não some do disco.'];
  askConfirm(lines, 'Excluir', true).then(function(ok){
    if (!ok) return;
    fetch('/canvas/tabs/' + encodeURIComponent(t.id), { method: 'DELETE' }).then(tabsJson).then(function(){
      showToast('Aba excluída');
    }).catch(function(err){
      console.error('[canvas] excluir aba', err);
      showToast(err.message || 'Falha ao excluir a aba');
    });
  });
}

// A aba aberta aqui foi excluída (por esta ou outra tela): o servidor já
// assina a de fallback e manda o snapshot dela.
function onTabRemoved(msg){
  delete tabsSeen[msg.tabId];
  delete tabsDot[msg.tabId];
  if (msg.tabId === currentTab || msg.tabId === pendingTab) showToast('Esta aba foi excluída');
}

// A IA pediu para abrir uma aba: só avisa, nunca troca sozinha.
function onShowRequest(msg){
  if (msg.tabId === currentTab) return;
  showToastUndo('A IA pediu para abrir a aba "' + msg.title + '"', 'Abrir', function(){ switchTab(msg.tabId); }, 12000);
}

var TAB_ERRORS = {
  tab_too_large: 'A aba passaria de 20MB; crie outra aba',
  tab_broken: 'Aba somente leitura: o arquivo dela não pôde ser lido',
  tab_not_found: 'Essa aba não existe mais',
};

function onServerError(msg){
  console.warn('[canvas] servidor recusou:', msg.code, msg.message);
  if (msg.code === 'tab_not_found') { pendingTab = null; renderTabs(); }
  if (TAB_ERRORS[msg.code]) showToast(TAB_ERRORS[msg.code]);
}

tabsStrip.addEventListener('click', function(e){
  var b = e.target.closest('.ctab');
  if (b) switchTab(b.dataset.tab);
});
tabsStrip.addEventListener('dblclick', function(e){
  var b = e.target.closest('.ctab');
  if (b) openTabModal('rename', b.dataset.tab);
});
document.getElementById('tab-add').addEventListener('click', function(){ openTabModal('create'); });
document.getElementById('tab-rename').addEventListener('click', function(){ if (currentTab) openTabModal('rename', currentTab); });
document.getElementById('tab-delete').addEventListener('click', deleteCurrentTab);
document.getElementById('ctab-form').addEventListener('submit', function(e){ e.preventDefault(); submitTabModal(); });
document.getElementById('ctab-cancel').addEventListener('click', closeTabModal);
tabModal.el.addEventListener('click', function(e){ if (e.target === tabModal.el) closeTabModal(); });
document.addEventListener('keydown', function(e){
  if (e.key === 'Escape' && tabModal.el.classList.contains('visible')) closeTabModal();
});
`;

// Exportar/importar na página do canvas. Exportar grava o pacote da aba
// aberta (desenho + macros e notas vinculadas; links já vão nas formas) em
// ~/Downloads; importar abre o diálogo nativo e cria uma ABA NOVA com o
// pacote (nada é substituído). Substituir uma aba existente fica para a API
// (mode=replace); quem está vendo a aba recebe o aviso com Desfazer.
//
// Strings injetadas em page.ts; o JS roda no mesmo módulo da página e
// reaproveita `askConfirm`, `store`, `showToast`, `showToastUndo`, `showUndoToast`,
// `takeBackup`, `applySnapshot`, `fittedOnce`, `lastBackup`, `loadMacros`,
// `currentTab` e `switchTab`.

const SVG = (inner: string): string =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const ICON_DOWNLOAD = SVG(
  '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
);
const ICON_UPLOAD = SVG(
  '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>',
);

/** Botões do HUD (antes do Limpar). */
export const TRANSFER_HUD = `
    <button id="export-btn" class="ghost-btn" type="button" aria-label="Exportar blueprint" title="Salvar esta aba (desenho, notas, macros e links) em Downloads">${ICON_DOWNLOAD}<span>Exportar</span></button>
    <button id="import-btn" class="ghost-btn" type="button" aria-label="Importar blueprint" title="Abrir um blueprint exportado numa aba nova">${ICON_UPLOAD}<span>Importar</span></button>`;

export const TRANSFER_JS = `
// ── Exportar / importar ──
var expectingImportEcho = false;

function plural(n, one, many){ return n + ' ' + (n === 1 ? one : many); }

function copyPath(path){
  var done = function(){ showToast('Caminho copiado'); };
  if (!navigator.clipboard || !navigator.clipboard.writeText) { showToast(path); return; }
  navigator.clipboard.writeText(path).then(done, function(){ showToast(path); });
}

function exportBoard(){
  if (store.size === 0) { showToast('A aba está vazia'); return; }
  fetch('/canvas/export?tab=' + encodeURIComponent(currentTab), { method: 'POST' }).then(function(r){ return r.json(); }).then(function(d){
    if (!d || !d.ok) throw new Error((d && d.message) || 'Falha ao exportar');
    var included = [];
    if (d.macros) included.push(plural(d.macros, 'macro', 'macros'));
    if (d.notes) included.push(plural(d.notes, 'nota', 'notas'));
    var extra = included.length ? ' com ' + included.join(' e ') : '';
    showToastUndo('Salvo em Downloads' + extra, 'Copiar caminho', function(){ copyPath(d.path); }, 9000);
  }).catch(function(err){ console.error('[canvas] exportar', err); showToast(err.message || 'Falha ao exportar'); });
}

function importSummary(d){
  var where = d.tabs && d.tabs.length > 1 ? ' em ' + plural(d.tabs.length, 'aba', 'abas') : '';
  var parts = ['Blueprint importado' + where + ': ' + plural(d.shapes, 'forma', 'formas')];
  if (d.macrosCreated) parts.push(plural(d.macrosCreated, 'macro criada', 'macros criadas'));
  if (d.macrosReused) parts.push(plural(d.macrosReused, 'macro já existia', 'macros já existiam'));
  if (d.notesCreated) parts.push(plural(d.notesCreated, 'nota criada', 'notas criadas'));
  if (d.notesReused) parts.push(plural(d.notesReused, 'nota reaproveitada', 'notas reaproveitadas'));
  return parts.join(', ');
}

function importBoard(){
  var lines = ['Importar cria uma aba nova com o blueprint escolhido; nada é substituído.'];
  lines.push('Macros do arquivo são criadas aqui: revise o script antes de executar.');
  askConfirm(lines, 'Escolher arquivo').then(function(ok){ if (ok) pickAndImport(); });
}

function pickAndImport(){
  fetch('/canvas/import-pick?mode=new', { method: 'POST' }).then(function(r){ return r.json(); }).then(function(d){
    if (d && d.cancelled) return;
    if (!d || !d.ok) { showToast((d && d.message) || 'Arquivo inválido'); return; }
    loadMacros();
    if (d.tabs && d.tabs[0]) switchTab(d.tabs[0].id);
    showToast(importSummary(d));
  }).catch(function(err){ console.error('[canvas] importar', err); showToast('Falha ao importar'); });
}

// Snapshot com reason 'import' (WS): alguém substituiu ESTA aba (API, mode=replace).
function onImportSnapshot(snapshot){
  var mine = expectingImportEcho;
  expectingImportEcho = false;
  if (!mine) { lastBackup = null; takeBackup('importação remota'); }
  fittedOnce = false;
  applySnapshot(snapshot);
  loadMacros();
  if (!mine) showUndoToast('Esta aba foi substituída por um blueprint importado');
}

document.getElementById('export-btn').addEventListener('click', exportBoard);
document.getElementById('import-btn').addEventListener('click', importBoard);
`;

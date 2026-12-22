// Cliente WS da página do blueprint: conecta já assinando a aba desta tela
// (?tab=), troca de aba pelo mesmo socket, despacha as mensagens do servidor
// e reporta a presença (lousa visível + último input) que vira o foco da IA.
//
// Strings injetadas em page.ts; o JS roda no mesmo módulo da página e
// reaproveita `board`, `store`, `applySnapshot`, `setPeers`, `setConn`,
// `takeBackup`, `showToast`, `showUndoToast`, `detectAiDiff` e as funções
// de tabs-ui.ts / transfer-ui.ts.

export const WS_CLIENT_JS = `
// ── Conexão por aba ──
var currentTab = null;   // aba que a lousa mostra agora
var pendingTab = null;   // troca pedida, esperando o snapshot dela
var standalone = window.parent === window;
var appMode = 'canvas';  // a moldura avisa o modo do app (docmap-mode)
var TAB_KEY = 'docmap-canvas-tab';
var CAM_KEY = 'docmap-canvas-cam:';

function wsSend(msg){
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(msg));
  return true;
}

// Cada janela lembra a própria aba (sessionStorage: sobrevive ao reload).
function rememberedTab(){
  try { return sessionStorage.getItem(TAB_KEY); }
  catch (err) { console.warn('[canvas] sessionStorage indisponível', err); return null; }
}
function rememberTab(id){
  try { sessionStorage.setItem(TAB_KEY, id); }
  catch (err) { console.warn('[canvas] não guardou a aba desta janela', err); }
}

// Câmera por aba (conveniência local): volta onde o usuário estava.
function saveCamera(id){
  try { localStorage.setItem(CAM_KEY + id, JSON.stringify(board.editor.camera)); }
  catch (err) { console.warn('[canvas] não guardou a câmera da aba', err); }
}
function savedCamera(id){
  var raw = null;
  try { raw = localStorage.getItem(CAM_KEY + id); }
  catch (err) { console.warn('[canvas] não leu a câmera da aba', err); return null; }
  if (!raw) return null;
  var c = null;
  try { c = JSON.parse(raw); }
  catch (err) { console.warn('[canvas] câmera salva inválida', err); return null; }
  var ok = c && isFinite(c.x) && isFinite(c.y) && isFinite(c.z) && c.z > 0;
  return ok ? { x: c.x, y: c.y, z: c.z } : null;
}
var camTimer = 0;
board.editor.on('camera', function(){
  if (!currentTab || camTimer) return;
  camTimer = setTimeout(function(){ camTimer = 0; if (currentTab) saveCamera(currentTab); }, 600);
});

// A moldura do app (voz) carimba cada fala com a aba que está na tela.
function notifyParentTab(){
  if (standalone || !currentTab) return;
  var t = tabById(currentTab);
  window.parent.postMessage({ type: 'docmap-canvas-tab', tabId: currentTab, title: t ? t.title : currentTab }, location.origin);
}

// ── Presença: a lousa está visível nesta tela? ──
var lastInputSent = 0;
function canvasShown(){
  return (standalone || appMode === 'canvas') && document.visibilityState === 'visible';
}
function sendPresence(input){ wsSend({ type: 'presence', shown: canvasShown(), input: !!input }); }
function presenceInput(){
  var now = Date.now();
  if (now - lastInputSent < 2000) return;
  lastInputSent = now;
  sendPresence(true);
}
window.addEventListener('focus', function(){ sendPresence(true); });
window.addEventListener('blur', function(){ sendPresence(false); });
document.addEventListener('visibilitychange', function(){ sendPresence(false); });
document.addEventListener('pointerdown', presenceInput, true);
document.addEventListener('keydown', presenceInput, true);
window.addEventListener('message', function(e){
  if (e.origin !== location.origin || !e.data || e.data.type !== 'docmap-mode') return;
  appMode = String(e.data.mode);
  sendPresence(appMode === 'canvas');
});

// Snapshot de uma aba nova para esta tela (troca, primeira conexão, fallback).
function enterTab(msg){
  if (currentTab) saveCamera(currentTab);
  currentTab = msg.tabId;
  pendingTab = null;
  lastBackup = null;
  expectingClearEcho = false;
  expectingImportEcho = false;
  recentAppliedAi = {};
  markTabSeen(currentTab);
  var cam = savedCamera(currentTab);
  fittedOnce = !!cam;
  applySnapshot(msg.snapshot);
  if (cam) board.editor.setCamera(cam);
  rememberTab(currentTab);
  renderTabs();
  notifyParentTab();
}

// Limpeza (própria ou de outra pessoa): guarda backup para Desfazer.
function onClearSnapshot(snapshot){
  var hadWork = store.size > 0;
  var mine = expectingClearEcho;
  expectingClearEcho = false;
  if (hadWork && !mine) takeBackup('limpeza remota');
  applySnapshot(snapshot);
  if (mine) return;
  if (hadWork) showUndoToast('Aba limpa por outra pessoa');
  else showToast('Aba limpa para todos');
}

function onSnapshot(msg){
  if (msg.tabId !== currentTab) return enterTab(msg);
  if (msg.reason === 'import') return onImportSnapshot(msg.snapshot);
  if (msg.reason === 'clear') return onClearSnapshot(msg.snapshot);
  applySnapshot(msg.snapshot);
}

function onServerMessage(msg){
  if (msg.type === 'snapshot' && msg.snapshot) return onSnapshot(msg);
  if (msg.type === 'diff' && msg.diff) {
    if (msg.tabId !== currentTab) { console.warn('[canvas] diff de outra aba ignorado', msg.tabId); return; }
    store.applyDiff(msg.diff, 'remote');
    detectAiDiff(msg.diff);
    return;
  }
  if (msg.type === 'peers') { if (msg.tabId === currentTab) setPeers(msg.count); return; }
  if (msg.type === 'tabs') return onTabsList(msg);
  if (msg.type === 'tab-removed') return onTabRemoved(msg);
  if (msg.type === 'show') return onShowRequest(msg);
  if (msg.type === 'error') return onServerError(msg);
  console.warn('[canvas] mensagem desconhecida do servidor', msg.type);
}

function connect(){
  if (reconnectAttempts >= MAX_RECONNECT) {
    setConn('danger', 'Falha na conexão');
    return;
  }
  var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  var want = pendingTab || currentTab || rememberedTab();
  var q = want ? '?tab=' + encodeURIComponent(want) : '';
  ws = new WebSocket(proto + '//' + location.host + '/canvas/ws' + q);
  ws.onopen = function(){
    reconnectAttempts = 0;
    setConn('ok', 'Conectado');
    sendPresence(false);
  };
  ws.onmessage = function(e){
    var msg;
    try { msg = JSON.parse(e.data); }
    catch (err) { console.warn('[canvas] mensagem WS inválida', err); return; }
    try { onServerMessage(msg); }
    catch (err) { console.error('[canvas] falha ao aplicar mensagem', msg && msg.type, err); }
  };
  ws.onclose = function(){
    reconnectAttempts++;
    ws = null;
    setConn('warn', 'Reconectando');
    var delay = Math.min(2000 * Math.pow(1.5, reconnectAttempts - 1), 30000);
    delay += Math.random() * 1000;
    setTimeout(connect, delay);
  };
  ws.onerror = function(e){
    console.warn('[canvas] erro no WebSocket', e);
    setConn('danger', 'Erro');
  };
}
`;

// ════ App shell — alternância de modos e atalhos globais ════

let currentMode = 'canvas';

const MODE_LABEL = { notes: 'Notas', macros: 'Macros', skills: 'Skills', tasks: 'Kanban', trilhas: 'Trilhas', agentchats: 'Chats', monitors: 'Monitores', sources: 'Fontes', mocks: 'Mocks', favorites: 'Favoritos', podcasts: 'Podcasts', canvas: 'Blueprint', debug: 'Debug', graph: 'Grafo' };

// ── Sidebar panel collapse (notes-col, macros-col, etc.) ──
// depends on: dom.js ($)
const PANEL_BY_MODE = {
  notes:     'notes-col',
  macros:    'macros-col',
  skills:    'skills-col',
  mocks:     'mocks-col',
  favorites: 'fav-sidebar',
  podcasts:  'pod-col',
  trilhas: 'trilha-sidebar',
  agentchats: 'ac-sidebar',
  monitors: 'mon-sidebar',
  sources: 'src-sidebar',
};

const toggleSidebar = () => {
  // No modo canvas não há sidebar (lousa única) — nada a alternar.
  if (currentMode === 'canvas') return;
  const panelId = PANEL_BY_MODE[currentMode];
  if (!panelId) return;
  const panel = $(panelId);
  if (!panel) return;
  const collapsed = panel.classList.toggle('col-collapsed');
  const btn = $('top-panel');
  btn?.classList.toggle('active', collapsed);
  btn?.setAttribute('data-tip', collapsed ? 'Mostrar painel' : 'Recolher painel');
};

const setMode = (mode) => {
  currentMode = mode;

  document.querySelectorAll('.mode').forEach((m) => m.classList.remove('active'));
  $('mode-' + mode)?.classList.add('active');

  document.querySelectorAll('.nav-btn, .top-btn').forEach((b) => b.classList.remove('active'));
  $('nav-' + mode)?.classList.add('active');
  // o botão de recolher painel só faz sentido em modos que têm coluna lateral
  const panelBtn = $('top-panel');
  if (panelBtn) panelBtn.toggleAttribute('disabled', !PANEL_BY_MODE[mode]);

  if (mode === 'macros')         loadMacrosList();
  else if (mode === 'notes')     loadNotesList();
  else if (mode === 'skills')    loadSkillsList();
  else if (mode === 'tasks')     { loadProjects(); loadTasks(); }
  else if (mode === 'trilhas') loadTrilhas();
  else if (mode === 'agentchats') loadAgentChatsList();
  else if (mode === 'monitors') loadMonitorsList();
  else if (mode === 'sources') loadSources();
  else if (mode === 'mocks')     loadMocksData();
  else if (mode === 'favorites') loadFavoritesData();
  else if (mode === 'podcasts')  loadPodcastsList();
  else if (mode === 'canvas')    loadCanvas();
  else if (mode === 'debug')     loadDebug();
  else if (mode === 'graph')     loadGraph();

  // Avisa quem depende da tela atual (ex.: o FAB de voz lembra um canto por tela).
  document.dispatchEvent(new CustomEvent('docmap:mode', { detail: mode }));
  postCanvasMode();
};

// ── Blueprint: modo do app ↔ aba aberta no iframe ──
// O iframe do canvas fica sempre carregado; ele só conta como "vendo a lousa"
// (foco da IA) quando o app está no modo canvas. Em troca, ele avisa qual aba
// está aberta, e a ligação de voz carimba cada fala com ela (X-Voice-Screen).
let CANVAS_SCREEN_TAB = null;

const postCanvasMode = () => {
  const frame = document.getElementById('canvas-iframe');
  if (!frame || !frame.contentWindow || !frame.getAttribute('src')) return;
  frame.contentWindow.postMessage({ type: 'docmap-mode', mode: currentMode }, location.origin);
};

window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || e.data.type !== 'docmap-canvas-tab') return;
  CANVAS_SCREEN_TAB = { id: String(e.data.tabId), title: String(e.data.title || '').slice(0, 60) };
});

document.addEventListener('DOMContentLoaded', () => {
  // Em embed o blueprint não carrega: só o artefato pedido.
  if (!new URLSearchParams(window.location.search).has('embed')) loadCanvas();
});

// ── Settings modal ──
// depends on: theme.js (getStoredTheme, toggleTheme), system.js (copyHeadlessBootstrap, downloadBackup, triggerRestore)
const openSettings = () => {
  const label = $('settings-theme-label');
  if (label && typeof getStoredTheme === 'function') {
    label.textContent = getStoredTheme() === 'dark' ? 'Escuro' : 'Claro';
  }
  $('settings-overlay')?.classList.add('open');
};

const closeSettings = (e) => {
  if (e && e.target !== $('settings-overlay')) return;
  $('settings-overlay')?.classList.remove('open');
};

// ── Global keyboard shortcuts ──
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    // Só fecha settings se o confirm dialog não estiver visível
    if (!$('modal-overlay')?.classList.contains('visible')) {
      $('settings-overlay')?.classList.remove('open');
    }
  }
  if ((e.metaKey || e.ctrlKey) && e.key === '1') { e.preventDefault(); setMode('notes'); }
  if ((e.metaKey || e.ctrlKey) && e.key === '2') { e.preventDefault(); setMode('macros'); }
});

// ── Canvas mode ──
// O canvas (lousa única) carrega via iframe apontando para /canvas.
const loadCanvas = () => {
  const iframe = document.getElementById('canvas-iframe');
  if (iframe && !iframe.getAttribute('src')) {
    iframe.addEventListener('load', postCanvasMode);
    iframe.setAttribute('src', '/canvas');
  }
};

// ── Debug mode ──
// O Debug Audit carrega via iframe apontando para /debug.
const loadDebug = () => {
  const iframe = document.getElementById('debug-iframe');
  if (iframe && iframe.getAttribute('src') !== '/debug') {
    iframe.setAttribute('src', '/debug');
  }
};

// ── Global external link handler ──
// Webview não suporta window.open — redireciona links http/https para o navegador padrão
document.addEventListener('click', (e) => {
  if (e.defaultPrevented) return;
  const link = e.target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href');
  if (!href || !/^(https?:)?\/\//i.test(href)) return;
  e.preventDefault();
  openExternalUrl(href);
});

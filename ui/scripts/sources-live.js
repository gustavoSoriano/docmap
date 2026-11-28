// ════ Fontes — tempo real ════
// A IA grava pela API; o servidor avisa por SSE ("mudou", sem payload) e a
// UI refaz o GET. Um poll lento é rede de segurança e também atualiza o
// "visto há X". Nunca redesenha com modal aberto ou durante digitação.

const SRC_FALLBACK_POLL_MS = 15000;
const SRC_TICK_MS = 30000;

let srcStream = null;
let srcQueueTimer = null;
let srcTimers = null;

const srcModalOpen = () => !!document.querySelector(
  '#src-topic-overlay.visible, #src-item-overlay.visible, #src-raw-overlay.visible, #src-review-overlay.visible, #modal-overlay.visible',
);

const srcTyping = () => {
  const el = document.activeElement;
  return !!el?.closest?.('#mode-sources') && el.matches('input, textarea, select');
};

const pollSourcesOnce = async () => {
  if (currentMode !== 'sources') return true;
  if (srcModalOpen() || srcTyping()) return false;
  try {
    srcTopics = await srcApi('/sources/topics');
    renderSourceTopics();
    if (currentSourceTopicId) await refreshSourceTopic();
    if (srcStream?.readyState === 1) setSourcesLive('ao vivo', 'ok');
  } catch (err) {
    console.error('Fontes: falha no auto-refresh', err);
    setSourcesLive('erro ao atualizar', 'danger');
  }
  return true;
};

const queueSourcesRefresh = () => {
  clearTimeout(srcQueueTimer);
  srcQueueTimer = setTimeout(async () => {
    if (!(await pollSourcesOnce())) queueSourcesRefresh();
  }, 300);
};

const setSourcesLive = (label, cls) => {
  const el = $('src-live');
  if (!el) return;
  el.textContent = label;
  el.className = `status ${cls}`;
};

const connectSourcesStream = () => {
  if (!window.EventSource) return setSourcesLive('sem tempo real', '');
  srcStream = new EventSource('/sources/stream');
  srcStream.addEventListener('open', () => setSourcesLive('ao vivo', 'ok'));
  srcStream.addEventListener('change', queueSourcesRefresh);
  srcStream.addEventListener('error', (err) => {
    console.error('Fontes: stream de tempo real caiu; o navegador tenta reconectar', err);
    setSourcesLive('reconectando', 'warn');
  });
};

// Só re-renderiza o que depende do relógio ("visto há X").
const tickSourcesClock = () => {
  if (currentMode !== 'sources' || srcModalOpen() || srcTyping()) return;
  renderSourceTopics();
  if (currentSourceTopic) renderSourceList();
};

const startSourcesLive = () => {
  if (srcTimers) return;
  connectSourcesStream();
  srcTimers = [
    setInterval(pollSourcesOnce, SRC_FALLBACK_POLL_MS),
    setInterval(tickSourcesClock, SRC_TICK_MS),
  ];
  window.addEventListener('focus', queueSourcesRefresh);
};

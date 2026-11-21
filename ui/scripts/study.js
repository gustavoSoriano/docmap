// ════ Estudo — sessões publicadas pela IA, estudadas seção por seção ════
// A IA escreve o conteúdo; aqui você escreve o progresso. Nada é salvo em disco:
// o servidor guarda a sessão na memória e some sozinho (12 h parada).
// depends on: dom.js ($, toast, debounce, copyToClipboard), study-api.js

const STUDY_SIZE_KEY = 'docmap-study-large';

const studyState = {
  sessions: [],
  id: null,
  data: null,
  sectionId: null,
  live: false,
  large: false,
  ready: false,
  editQ: false, // editando a pergunta na barra (só da tela)
};

let studyStream = null;

const studyLoadPrefs = () => {
  try {
    studyState.large = localStorage.getItem(STUDY_SIZE_KEY) === '1';
  } catch (err) {
    console.error('Estudo: sem acesso ao localStorage', err);
  }
};

const studyCurrentSection = () =>
  studyState.data ? studyState.data.sections.find((s) => s.id === studyState.sectionId) : null;

const studyFirstOpenSection = () => {
  const sections = studyState.data.sections;
  return (sections.find((s) => s.progress.phase !== 'check') || sections[0]).id;
};

const studyTyping = () => {
  const el = document.activeElement;
  return !!el && !!el.closest('#study-stage') && /^(INPUT|TEXTAREA)$/.test(el.tagName);
};

// ── Sessões ──
const studyClearOpen = () => {
  if (studyStream) studyStream.close();
  studyStream = null;
  Object.assign(studyState, { id: null, data: null, sectionId: null, live: false });
};

const studyReloadList = async () => {
  try {
    studyState.sessions = await studyFetchList();
  } catch (err) {
    console.error('Estudo: erro ao listar as sessões', err);
    return;
  }
  const gone = studyState.id && !studyState.sessions.some((s) => s.id === studyState.id);
  if (gone) studyClearOpen();
  studyState.ready = true;
  // Só redesenha o palco se a sessão aberta sumiu. Cada gravação de progresso
  // avisa a lista; redesenhar o palco aqui tirava o foco do campo em que você digita.
  if (gone || !studyState.data) studyRenderAll();
  else studyRenderSessions();
};

const loadStudy = async () => {
  $('nav-study')?.classList.remove('has-news');
  await studyReloadList();
  if (!studyState.id && studyState.sessions.length) await openStudy(studyState.sessions[0].id);
};

const openStudy = async (id) => {
  await studyFlushAll();
  studyStopSpeak();
  studyState.id = id; // já marca: evita que o loadStudy abra outra sessão por cima
  try {
    studyState.data = await studyFetchDetail(id);
  } catch (err) {
    console.error('Estudo: erro ao abrir a sessão', err);
    toast('Não consegui abrir este estudo');
    studyClearOpen();
    studyRenderAll();
    return;
  }
  studyState.sectionId = studyFirstOpenSection();
  studyConnect(id);
  studyRenderAll();
};

// ── Ao vivo: o servidor só avisa "mudou", e a tela refaz o GET ──
const studySetLive = (live) => {
  if (studyState.live === live) return;
  studyState.live = live;
  if (!live) console.warn('Estudo: conexão ao vivo caiu; reconectando');
  studyRenderLive();
};

const studyConnect = (id) => {
  if (studyStream) studyStream.close();
  studyStream = new EventSource('/study/' + id + '/stream');
  studyStream.addEventListener('change', () => studyRefresh());
  studyStream.onopen = () => studySetLive(true);
  studyStream.onerror = () => studySetLive(false);
};

const studyAnnounce = (added, edited) => {
  if (added.length) {
    const what = added.length === 1 ? 'uma seção' : `${added.length} seções`;
    toast(`A IA adicionou ${what}: ${added[0].heading}`);
  } else if (edited.length) {
    toast(`A IA atualizou "${edited[0].heading}"`);
  }
};

// Conteúdo novo da IA entra; o progresso local nunca é sobrescrito.
const studyMerge = (detail) => {
  const prev = studyState.data;
  if (detail.contentRev === prev.contentRev) {
    prev.rev = detail.rev; // só eco do próprio progresso
    return;
  }
  const local = new Map(prev.sections.map((s) => [s.id, s]));
  const added = detail.sections.filter((s) => !local.has(s.id));
  const edited = detail.sections.filter((s) => local.has(s.id) && local.get(s.id).updatedAt !== s.updatedAt);
  studyState.data = {
    ...detail,
    sections: detail.sections.map((s) => ({ ...s, progress: local.has(s.id) ? local.get(s.id).progress : s.progress })),
  };
  studyAnnounce(added, edited);
  studyRenderOutline();
  studyRenderHead();
  if (edited.some((s) => s.id === studyState.sectionId) && !studyTyping()) studyRenderStage();
};

const studyRefresh = debounce(async () => {
  const id = studyState.id;
  if (!id) return;
  let detail;
  try {
    detail = await studyFetchDetail(id);
  } catch (err) {
    // 404 = a sessão foi descartada ou expirou: estado esperado, não falha.
    if (err.status === 404) console.info('Estudo: a sessão não existe mais');
    else console.error('Estudo: erro ao atualizar a sessão', err);
    await studyReloadList();
    return;
  }
  if (id === studyState.id) studyMerge(detail);
}, 200);

// ── Novos estudos publicados pela IA (stream global) ──
const studyOnListChange = debounce(async () => {
  const wasReady = studyState.ready;
  const known = new Set(studyState.sessions.map((s) => s.id));
  await studyReloadList();
  const fresh = studyState.sessions.filter((s) => !known.has(s.id));
  if (!wasReady || !fresh.length) return;
  toast(`Novo estudo: ${fresh[0].title}`);
  if (currentMode !== 'study') $('nav-study')?.classList.add('has-news');
  else if (!studyState.id) openStudy(fresh[0].id);
}, 250);

document.addEventListener('DOMContentLoaded', async () => {
  studyLoadPrefs();
  await studyReloadList();
  const list = new EventSource('/study/stream');
  list.addEventListener('change', () => studyOnListChange());
  list.onerror = () => console.warn('Estudo: aviso de novos estudos reconectando');
});

// ── Instrução para a IA ──
const copyStudyPrompt = async () => {
  try {
    const res = await fetch('/study/prompt');
    if (!res.ok) throw new Error('GET /study/prompt → ' + res.status);
    await copyToClipboard(await res.text(), 'Instrução copiada. Cole na sua IA.');
  } catch (err) {
    console.error('Estudo: erro ao copiar a instrução', err);
    toast('Não consegui copiar a instrução');
  }
};

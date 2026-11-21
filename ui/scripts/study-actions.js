// ════ Estudo — ações, atalhos e passos (perguntar, ler, explicar, conferir) ════
// depends on: dom.js ($, toast, confirmDialog, copyToClipboard), study-*.js

const studyFocusFor = (phase) => ({ ask: '.st-q', explain: '.st-area' })[phase] || null;

// Mostra uma seção: troca o palco, volta ao topo e põe o foco onde se escreve.
const studyShow = (sectionId) => {
  studyStopSpeak();
  studyState.editQ = false;
  studyState.sectionId = sectionId;
  studyRenderOutline();
  studyRenderStage();
  $('study-body').scrollTop = 0;
  const sel = studyFocusFor(studyCurrentSection().progress.phase);
  const field = sel ? $('study-stage').querySelector(sel) : null;
  if (field) field.focus();
};

const studyCommit = (sectionId, patch) => {
  studySaveProgress(sectionId, patch, true);
  studyRenderHead();
  studyShow(sectionId);
};

const studyGo = (phase) => studyCommit(studyState.sectionId, { phase });

const studyOpenText = (skip) => {
  const s = studyCurrentSection();
  if (!skip && s.progress.question.trim() === '') {
    const q = $('study-stage').querySelector('.st-q');
    q.placeholder = 'Escreva uma pergunta, ou escolha Pular a pergunta';
    q.focus();
    return;
  }
  studyCommit(s.id, { phase: 'read', skipped: skip, ...(skip ? { question: '' } : {}) });
};

const studyStarter = (value) => {
  const input = $('study-stage').querySelector('.st-q');
  const isStarter = STUDY_STARTERS.some((t) => `${t} ` === input.value);
  if (input.value.trim() !== '' && !isStarter) {
    input.focus();
    return;
  }
  input.value = value;
  studySaveProgress(studyState.sectionId, { question: value });
  input.focus();
  input.setSelectionRange(value.length, value.length);
};

// ── Pergunta: dá para escrever ou refazer em qualquer passo ──
const studyQEdit = () => {
  studyState.editQ = true;
  studyRenderStage();
  const input = $('study-stage').querySelector('.st-qedit');
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
};

const studyQSave = () => {
  const question = $('study-stage').querySelector('.st-qedit').value.trim();
  studyState.editQ = false;
  studySaveProgress(studyState.sectionId, { question, skipped: question === '' }, true);
  studyRenderStage();
};

const studyQCancel = () => {
  studyState.editQ = false;
  studyRenderStage();
};

const studyNext = () => {
  const list = studyState.data.sections;
  const i = list.findIndex((s) => s.id === studyState.sectionId);
  const next = [...list.slice(i + 1), ...list.slice(0, i)].find((s) => !studyIsChecked(s));
  if (!next) {
    toast('Tudo conferido. Copie o resumo quando quiser.');
    return;
  }
  studyShow(next.id);
};

const studyReviewWeak = () => {
  const weak = studyWeak();
  if (!weak.length) return;
  weak.forEach((s) => studySaveProgress(s.id, { phase: 'explain', explanation: '', pasted: false, covered: [] }, true));
  studyRenderHead();
  studyShow(weak[0].id);
};

const studySpeak = () => {
  studyToggleSpeak(studyCurrentSection());
  studyRenderStage();
};

const studyToggleSize = () => {
  studyState.large = !studyState.large;
  try {
    localStorage.setItem(STUDY_SIZE_KEY, studyState.large ? '1' : '0');
  } catch (err) {
    console.error('Estudo: não consegui guardar o tamanho do texto', err);
  }
  $('study-stage').dataset.size = studyState.large ? 'large' : 'normal';
  studyRenderHead();
};

const studyCopyExport = async () => {
  try {
    await studyFlushAll();
    const res = await fetch(`/study/${studyState.id}/export`);
    if (!res.ok) throw new Error(`GET export → ${res.status}`);
    await copyToClipboard(await res.text(), 'Resumo copiado em Markdown');
  } catch (err) {
    console.error('Estudo: erro ao copiar o resumo', err);
    toast('Não consegui copiar o resumo');
  }
};

const studyReset = async () => {
  const ok = await confirmDialog('Recomeçar do zero? Suas perguntas e explicações deste estudo serão apagadas.', {
    okLabel: 'Recomeçar',
    danger: true,
  });
  if (!ok) return;
  try {
    studyPending.clear();
    await studyJson(`/study/${studyState.id}/progress`, { method: 'DELETE' });
    studyState.data = await studyFetchDetail(studyState.id);
    studyState.sectionId = studyFirstOpenSection();
    studyRenderAll();
  } catch (err) {
    console.error('Estudo: erro ao recomeçar', err);
    toast('Não consegui recomeçar o estudo');
  }
};

const studyDrop = async () => {
  const ok = await confirmDialog('Descartar este estudo? Ele não fica salvo em lugar nenhum.', {
    okLabel: 'Descartar',
    danger: true,
  });
  if (!ok) return;
  try {
    studyPending.clear();
    await studyJson(`/study/${studyState.id}`, { method: 'DELETE' });
    studyClearOpen();
    await studyReloadList();
    if (studyState.sessions.length) await openStudy(studyState.sessions[0].id);
  } catch (err) {
    console.error('Estudo: erro ao descartar', err);
    toast('Não consegui descartar o estudo');
  }
};

// ── Espiar: segurar mostra o texto e conta (nada é bloqueado) ──
let studyPeeking = false;

const studyPeekOn = () => {
  const s = studyCurrentSection();
  if (studyPeeking || !s || s.progress.phase !== 'explain') return;
  studyPeeking = true;
  studySaveProgress(s.id, { peeks: s.progress.peeks + 1 });
  $('study-stage').classList.add('peeking');
  const count = $('study-stage').querySelector('[data-st-peeks]');
  if (count) count.textContent = s.progress.peeks;
};

const studyPeekOff = () => {
  if (!studyPeeking) return;
  studyPeeking = false;
  $('study-stage').classList.remove('peeking');
};

// ── Delegação de eventos ──
const STUDY_ACTIONS = {
  'open-session': (el) => openStudy(el.dataset.id),
  pick: (el) => studyShow(el.dataset.id),
  starter: (el) => studyStarter(el.dataset.v),
  open: () => studyOpenText(false),
  skip: () => studyOpenText(true),
  qedit: studyQEdit,
  qsave: studyQSave,
  qcancel: studyQCancel,
  explain: () => studyGo('explain'),
  'back-read': () => studyGo('read'),
  check: () => studyGo('check'),
  redo: () => studyGo('explain'),
  next: studyNext,
  speak: studySpeak,
  weak: studyReviewWeak,
  copy: studyCopyExport,
  reset: studyReset,
  drop: studyDrop,
  'text-size': studyToggleSize,
  'pomo-toggle': pomoToggle,
  'pomo-skip': pomoSkip,
  'pomo-reset': pomoReset,
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-st]');
  if (!el || el.disabled || !$('mode-study').contains(el)) return;
  const action = STUDY_ACTIONS[el.dataset.st];
  if (!action) {
    console.error('Estudo: ação desconhecida', el.dataset.st);
    return;
  }
  action(el);
});

document.addEventListener('input', (e) => {
  const key = e.target.dataset && e.target.dataset.stInput;
  if (key) studySaveProgress(studyState.sectionId, { [key]: e.target.value });
});

document.addEventListener('paste', (e) => {
  if (e.target.dataset && e.target.dataset.stInput === 'explanation') {
    studySaveProgress(studyState.sectionId, { pasted: true });
  }
});

document.addEventListener('change', (e) => {
  if (!e.target.dataset || e.target.dataset.stKey === undefined) return;
  const stage = $('study-stage');
  const covered = [...stage.querySelectorAll('[data-st-key]')]
    .filter((box) => box.checked).map((box) => Number(box.dataset.stKey));
  const section = studyCurrentSection();
  studySaveProgress(section.id, { covered }, true);
  const score = stage.querySelector('[data-st-score]');
  score.className = `status ${STUDY_LEVEL_CLASS[studyLevel(section)]}`;
  score.textContent = `${covered.length} de ${section.keyPoints.length} pontos`;
  studyRenderOutline();
  studyRenderHead();
});

document.addEventListener('keydown', (e) => {
  if (currentMode !== 'study' || !studyState.data) return;
  const phase = studyCurrentSection().progress.phase;
  if (e.target.classList && e.target.classList.contains('st-qedit')) {
    if (e.key === 'Enter') { e.preventDefault(); studyQSave(); return; }
    if (e.key === 'Escape') { e.preventDefault(); studyQCancel(); return; }
  }
  if (e.target.classList && e.target.classList.contains('st-q')) {
    if (e.key === 'Enter') { e.preventDefault(); studyOpenText(false); return; }
    if (e.key === 'Escape') { e.preventDefault(); studyOpenText(true); return; }
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    if (phase === 'read') { e.preventDefault(); studyGo('explain'); }
    else if (phase === 'explain') { e.preventDefault(); studyGo('check'); }
    return;
  }
  if (e.key === 'Escape' && !e.repeat) studyPeekOn();
});

document.addEventListener('keyup', (e) => { if (e.key === 'Escape') studyPeekOff(); });
document.addEventListener('mousedown', (e) => { if (e.target.closest('[data-st-hold]')) studyPeekOn(); });
document.addEventListener('mouseup', studyPeekOff);
window.addEventListener('blur', studyPeekOff);

// Antes de sair, o que ainda está na fila de gravação vai junto.
window.addEventListener('pagehide', () => { studyFlushAll(true); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') studyFlushAll(true);
});

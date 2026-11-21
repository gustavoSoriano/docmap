// ════ Estudo — lista de sessões, esqueleto lateral e cabeçalho ════
// depends on: dom.js ($, escHtml), study.js (studyState)

// Mesmas faixas do servidor (src/study/progress.ts): ≥80% firme, ≥40% parcial.
const studyScore = (s) => (s.keyPoints.length ? s.progress.covered.length / s.keyPoints.length : 0);
const studyLevel = (s) => (studyScore(s) >= 0.8 ? 'strong' : studyScore(s) >= 0.4 ? 'partial' : 'weak');
const studyIsChecked = (s) => s.progress.phase === 'check';
const studyWeak = () => studyState.data.sections.filter((s) => studyIsChecked(s) && studyLevel(s) !== 'strong');
const studyCheckedCount = () => studyState.data.sections.filter(studyIsChecked).length;

const STUDY_DOT = { ask: '', read: 'read', explain: 'explain' };
const studyDot = (s) => (studyIsChecked(s) ? studyLevel(s) : STUDY_DOT[s.progress.phase]);

const studyAgo = (iso) => {
  const min = Math.floor((Date.now() - Date.parse(iso || '')) / 60000);
  if (!Number.isFinite(min) || min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.floor(h / 24)} d`;
};

const studyRenderSessions = () => {
  const list = studyState.sessions;
  const n = list.length;
  $('study-sidebar-count').textContent = n === 0 ? 'Nenhuma sessão' : n === 1 ? '1 sessão' : `${n} sessões`;
  $('study-sessions').innerHTML = n
    ? list.map((s) => {
      const live = s.id === studyState.id && studyState.data;
      const checked = live ? studyCheckedCount() : s.checked;
      const meter = Array.from({ length: s.total }, (_, i) => `<i class="${i < checked ? 'on' : ''}"></i>`).join('');
      return `<button class="st-session ${s.id === studyState.id ? 'active' : ''}" data-st="open-session" data-id="${s.id}">
        <span class="st-session-title">${escHtml(s.title)}</span>
        <span class="st-meter" aria-hidden="true">${meter}</span>
        <span class="st-session-meta"><span>${checked} de ${s.total} conferidas</span><span>${studyAgo(s.updatedAt)}</span></span>
      </button>`;
    }).join('')
    : '<div class="st-side-empty">Nenhum estudo ainda. Peça para a IA publicar um.</div>';
};

const studyRenderOutline = () => {
  const data = studyState.data;
  $('study-outline-head').hidden = !data;
  $('study-outline').hidden = !data;
  if (!data) return;
  $('study-outline-count').textContent = `${studyCheckedCount()} de ${data.sections.length}`;
  $('study-outline').innerHTML = data.sections.map((s, i) => {
    const on = s.id === studyState.sectionId;
    return `<button class="st-item ${on ? 'active' : ''}" data-st="pick" data-id="${s.id}" ${on ? 'aria-current="true"' : ''}>
      <span class="st-dot ${studyDot(s)}"></span>
      <span class="st-item-title"><span class="st-item-num">${i + 1}</span>${escHtml(s.heading)}</span>
      ${s.kind === 'reinforcement' ? '<span class="chip info">Reforço</span>' : ''}
    </button>`;
  }).join('');
};

const studyRenderLive = () => {
  const el = $('study-live');
  el.className = 'status' + (studyState.live ? ' live' : '');
  el.textContent = studyState.live ? 'Ao vivo' : 'Reconectando';
  el.title = 'A IA acompanha o seu progresso em tempo real';
};

const studyRenderHead = () => {
  const data = studyState.data;
  if (!data) return;
  $('study-title').textContent = data.title;
  $('study-progress').textContent = `${studyCheckedCount()} de ${data.sections.length} conferidas`;
  const weak = studyWeak().length;
  $('study-weak-label').textContent = weak ? `Revisar fracas (${weak})` : 'Revisar fracas';
  $('study-weak-btn').disabled = weak === 0;
  $('study-size-btn').setAttribute('aria-pressed', String(studyState.large));
  $('study-size-btn').classList.toggle('on', studyState.large);
  studyRenderLive();
};

const studyRenderAll = () => {
  const open = !!studyState.data;
  $('study-empty').hidden = open;
  $('study-active').hidden = !open;
  studyRenderSessions();
  studyRenderOutline();
  if (open) {
    studyRenderHead();
    studyRenderStage();
  }
};

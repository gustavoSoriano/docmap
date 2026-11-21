// ════ Estudo — o palco: só a seção escolhida, um passo por vez ════
// depends on: dom.js ($, escHtml), icons.js (ICON), study-read.js, study-sidebar.js

const STUDY_STEPS = ['ask', 'read', 'explain', 'check'];
const STUDY_STEP_LABEL = ['Perguntar', 'Ler', 'Explicar', 'Conferir'];
const STUDY_STARTERS = ['Por que', 'Como', 'O que', 'E se', 'Quando'];
const STUDY_MOD = /Mac/i.test(navigator.platform) ? 'Cmd' : 'Ctrl';
const STUDY_LEVEL_CLASS = { strong: 'ok', partial: 'warn', weak: 'danger' };

// Sinais de atalho: não bloqueiam nada, só ficam à vista (e a IA também os lê).
const studySignals = (p) => [
  ...(p.skipped ? ['Sem pergunta'] : []),
  ...(!p.skipped && p.question.trim() && studyWords(p.question).length < 3 ? ['Pergunta curta'] : []),
  ...(p.peeks > 0 ? [`Espiou ${p.peeks}x`] : []),
  ...(p.pasted ? ['Texto colado'] : []),
  ...(p.phase === 'check' && p.explanation.trim() === '' ? ['Explicação vazia'] : []),
];

// Barra da pergunta: sempre editável, inclusive depois de pular (Escrever pergunta).
const studyQbar = (p) => {
  if (studyState.editQ) {
    return `<div class="st-qbar editing"><input class="field st-qedit" data-st-qedit
      value="${escHtml(p.question)}" placeholder="O que você quer descobrir aqui?"
      aria-label="Editar a pergunta" autocomplete="off" spellcheck="false">
      <button class="ghost-btn" data-st="qsave">Salvar</button>
      <button class="ghost-btn" data-st="qcancel">Cancelar</button></div>`;
  }
  return `<div class="st-qbar"><span>Sua pergunta</span>${
    p.skipped ? '<em>sem pergunta</em>' : `<b>${escHtml(p.question)}</b>`
  }<button class="ghost-btn" data-st="qedit">${p.skipped ? 'Escrever pergunta' : 'Editar'}</button></div>`;
};

const studyLead = (section) => section.body.find((l) => !studyIsFence(l)) || section.heading;

const STUDY_VIEWS = {
  ask: (section, p) => `
    <p class="st-lead">${escHtml(studyLead(section))}</p>
    <p class="st-sub st-meta"><span>Leitura de uns ${studySecondsToRead(section)} segundos</span><span>${section.keyPoints.length} pontos para conferir</span></p>
    <div class="st-ask">
      <input class="field st-q" data-st-input="question" value="${escHtml(p.question)}"
        placeholder="O que você quer descobrir aqui?" aria-label="Sua pergunta sobre ${escHtml(section.heading)}"
        autocomplete="off" spellcheck="false">
      <div class="st-starters">${STUDY_STARTERS.map((s) =>
    `<button class="st-starter" data-st="starter" data-v="${s} ">${s}…</button>`).join('')}</div>
    </div>
    <div class="st-actions">
      <button class="app-primary-btn st-cta" data-st="open">Abrir o texto</button>
      <button class="ghost-btn" data-st="skip">Pular a pergunta</button>
    </div>
    <div class="st-hint"><span><kbd>Enter</kbd> abre o texto</span><span><kbd>Esc</kbd> pula a pergunta</span></div>`,

  read: (section, p) => `${studyQbar(p)}${studyReadHTML(section, p)}
    <div class="st-actions">
      <button class="app-primary-btn st-cta" data-st="explain">Esconder e explicar</button>
      <button class="app-secondary-btn st-cta" data-st="speak">${ICON(studySpeaking ? 'pause' : 'play')}<span>${studySpeaking ? 'Parar' : 'Ouvir'}</span></button>
    </div>
    <div class="st-hint"><span><kbd>${STUDY_MOD}</kbd> <kbd>Enter</kbd> esconde o texto</span></div>`,

  explain: (section, p) => `${studyQbar(p)}
    <p class="st-note">O texto está escondido. Explique com as suas palavras.</p>
    <textarea class="st-area" data-st-input="explanation" aria-label="Sua explicação"
      placeholder="Escreva ou fale o que você lembra.">${escHtml(p.explanation)}</textarea>
    <div class="st-hint"><span>Falar é mais fácil: no Mac, aperte <kbd>Fn</kbd> duas vezes para ditar.</span></div>
    <div class="st-actions">
      <button class="app-primary-btn st-cta" data-st="check">Conferir</button>
      <button class="app-secondary-btn st-cta" data-st-hold>Segurar para espiar</button>
      <button class="ghost-btn" data-st="back-read">Voltar ao texto</button>
    </div>
    <div class="st-hint"><span>Ou segure <kbd>Esc</kbd> para espiar. Espiadas: <b data-st-peeks>${p.peeks}</b></span></div>
    <div class="st-peek"><div class="st-peek-label">Espiando o texto</div>${studyReadHTML(section, p)}</div>`,

  check: (section, p) => {
    const signals = studySignals(p);
    return `${studyQbar(p)}
    <div class="st-score"><span class="status ${STUDY_LEVEL_CLASS[studyLevel(section)]}" data-st-score>${p.covered.length} de ${section.keyPoints.length} pontos</span></div>
    <p class="st-sub">Sua explicação</p>
    <div class="st-recital">${escHtml(p.explanation.trim() || '(vazia)')}</div>
    <p class="st-sub st-gap">Marque o que você cobriu</p>
    <div class="st-keys">${section.keyPoints.map((k, i) =>
    `<label class="st-key"><input type="checkbox" data-st-key="${i}" ${p.covered.includes(i) ? 'checked' : ''}><span>${escHtml(k)}</span></label>`).join('')}</div>
    ${signals.length ? `<div class="st-traces">${signals.map((t) => `<span class="chip">${escHtml(t)}</span>`).join('')}</div>` : ''}
    <div class="st-actions">
      <button class="app-primary-btn st-cta" data-st="next">Próxima seção</button>
      <button class="app-secondary-btn st-cta" data-st="redo">Explicar de novo</button>
    </div>
    <details class="st-details"><summary>Ver o texto</summary>${studyReadHTML(section, p)}</details>`;
  },
};

const studyTopHTML = (section, index, total, step) => `
  <div class="st-top">
    <div class="st-where"><span>Seção ${index + 1} de ${total}</span>${
  section.kind === 'reinforcement' ? '<span class="chip info">Reforço</span>' : ''}</div>
    <ol class="st-steps" aria-label="Passo atual">${STUDY_STEP_LABEL.map((label, i) =>
    `<li class="${i === step ? 'now' : i < step ? 'done' : ''}" ${i === step ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol>
  </div>`;

const studyRenderStage = () => {
  const section = studyCurrentSection();
  if (!section) return;
  const sections = studyState.data.sections;
  const p = section.progress;
  const stage = $('study-stage');
  stage.classList.remove('peeking');
  stage.dataset.size = studyState.large ? 'large' : 'normal';
  const reason = section.kind === 'reinforcement' && section.reason
    ? `<div class="st-reinforce"><b>A IA reforçou este ponto.</b> ${escHtml(section.reason)}</div>`
    : '';
  stage.innerHTML = studyTopHTML(section, sections.indexOf(section), sections.length, STUDY_STEPS.indexOf(p.phase))
    + `<h2 class="st-title display">${escHtml(section.heading)}</h2>${reason}${STUDY_VIEWS[p.phase](section, p)}`;
};

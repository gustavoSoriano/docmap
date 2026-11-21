// ════ Estudo — texto de leitura: frases curtas, destaque da pergunta, voz ════
// depends on: dom.js (escHtml, toast)

const STUDY_STOP = new Set([
  'para', 'como', 'qual', 'quais', 'quando', 'onde', 'porque', 'isso', 'esta',
  'este', 'essa', 'esse', 'mais', 'sobre', 'seus', 'suas', 'pode', 'vai', 'ser',
  'uma', 'uns', 'com', 'sem', 'dos', 'das', 'nos', 'nas', 'entre', 'tem', 'aqui',
  'quero', 'descobrir', 'fica', 'fazer', 'pelo', 'pela',
]);

const studyWords = (text) => String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

// Radicais das palavras da pergunta: "invalidação" também acha "invalidar".
const studyStems = (question) =>
  [...new Set(studyWords(question).filter((w) => w.length >= 4 && !STUDY_STOP.has(w)))]
    .map((w) => (w.length > 5 ? w.slice(0, w.length - 2) : w));

const studyHit = (word, stems) => stems.some((s) => word.startsWith(s));

const studyMark = (text, stems) =>
  stems.length === 0
    ? escHtml(text)
    : text.split(/([\p{L}\p{N}]+)/u).map((part, i) =>
      i % 2 === 1 && studyHit(part.toLowerCase(), stems)
        ? `<mark class="st-hit">${escHtml(part)}</mark>`
        : escHtml(part)).join('');

// `código` inline vira <code>; o resto recebe o destaque da pergunta.
const studyInline = (line, stems) =>
  line.split('`').map((part, i) =>
    i % 2 === 1 ? `<code class="st-code-inline">${escHtml(part)}</code>` : studyMark(part, stems)).join('');

const studyIsFence = (line) => line.length >= 6 && line.startsWith('```') && line.endsWith('```');
const studyFenceBody = (line) => line.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, '');

const studyLineHTML = (line, stems) =>
  studyIsFence(line)
    ? `<pre class="st-code">${escHtml(studyFenceBody(line))}</pre>`
    : `<p class="st-line">${studyInline(line, stems)}</p>`;

const studyStemsOf = (progress) => (progress.skipped ? [] : studyStems(progress.question));

const studyReadHTML = (section, progress) =>
  `<div class="st-read">${section.body.map((l) => studyLineHTML(l, studyStemsOf(progress))).join('')}</div>`;

const studyPlainText = (section) =>
  section.body.filter((l) => !studyIsFence(l)).join(' ').replace(/`/g, '');

const studySecondsToRead = (section) =>
  Math.max(5, Math.round(studyWords(studyPlainText(section)).length / 3.3));

// ── Voz: ouvir a seção (some o esforço de ler) ──
let studySpeaking = false;

const studyStopSpeak = () => {
  if (studySpeaking && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  studySpeaking = false;
};

// Devolve true se começou a falar, false se parou ou não deu.
const studyToggleSpeak = (section) => {
  if (!('speechSynthesis' in window)) {
    console.error('Estudo: speechSynthesis indisponível neste webview');
    toast('Este app não tem leitura em voz');
    return false;
  }
  if (studySpeaking) {
    studyStopSpeak();
    return false;
  }
  const utter = new SpeechSynthesisUtterance(studyPlainText(section));
  utter.lang = 'pt-BR';
  utter.rate = 0.95;
  utter.onend = () => { studySpeaking = false; studyRenderStage(); };
  utter.onerror = (e) => {
    console.error('Estudo: erro na leitura em voz', e);
    studySpeaking = false;
    toast('A leitura em voz falhou');
    studyRenderStage();
  };
  studySpeaking = true;
  window.speechSynthesis.speak(utter);
  return true;
};

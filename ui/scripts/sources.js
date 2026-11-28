// ════ Fontes — estado do modo, sidebar de temas e abertura do tema ════
// A IA registradora grava fatos com link; aqui o humano organiza temas e
// fontes e acompanha a linha do tempo. A tela nunca guarda estado próprio:
// tudo vem do GET (o tempo real só avisa "mudou").

let srcTopics = [];
let currentSourceTopicId = null;
let currentSourceTopic = null;
let srcEntries = [];
let srcEntriesCapped = false;
let srcFilterSource = null;
let srcShowObsolete = false;
let srcOnlyAttention = false;

let srcReviews = [];

const SRC_KIND = {
  slack: { label: 'Slack', icon: 'brand-slack' },
  jira: { label: 'Jira', icon: 'brand-jira' },
  doc: { label: 'Google Docs', icon: 'brand-gdocs' },
  sheet: { label: 'Google Sheets', icon: 'brand-gsheets' },
  grid: { label: 'Grid', icon: 'brand-grid' },
  outro: { label: 'Outro', icon: 'source-other' },
};

// Logo do tipo de fonte, sempre com o nome acessível.
const srcKindLogo = (kindId, cls = 'src-logo') => {
  const kind = SRC_KIND[kindId] || SRC_KIND.outro;
  return `<span class="${cls}" role="img" aria-label="${escHtml(kind.label)}" title="${escHtml(kind.label)}">${ICON(kind.icon)}</span>`;
};

// O que a IA registradora observa. Fonte antiga sem `watch` = conteúdo.
const SRC_WATCH = {
  conteudo: 'conteúdo',
  comentarios: 'comentários',
  anexos: 'anexos',
  'historico-de-versoes': 'histórico de versões',
};

const SRC_STATE = {
  pending: { label: 'aguardando', cls: '' },
  ok: { label: 'ok', cls: 'ok' },
  changed: { label: 'mudou', cls: 'warn' },
  error: { label: 'erro', cls: 'danger' },
};

// Status do registro (um campo, editável aqui). tone: cor do destaque.
// Pedem atenção: tudo que não é informativo, resolvido ou descartado.
const SRC_ATTENTION = {
  info: { label: 'informativo', tone: '', needs: false },
  open: { label: 'aberto', tone: 'warn', needs: true },
  question: { label: 'pergunta', tone: 'warn', needs: true },
  risk: { label: 'risco', tone: 'warn', needs: true },
  divergence: { label: 'divergência', tone: 'danger', needs: true },
  blocker: { label: 'bloqueio', tone: 'danger', needs: true },
  reviewing: { label: 'em análise', tone: 'info', needs: true },
  resolved: { label: 'resolvido', tone: 'ok', needs: false },
  dismissed: { label: 'descartado', tone: '', needs: false },
};

const srcAttOf = (e) => (SRC_ATTENTION[e.attention] ? e.attention : 'info');

// Só registro vigente pede atenção: o obsoleto já foi substituído.
const srcNeedsAttention = (e) => e.status === 'current' && SRC_ATTENTION[srcAttOf(e)].needs;

const srcAttentionOfSource = (sourceId) => srcEntries.filter((e) =>
  e.sourceId === sourceId && srcNeedsAttention(e));

const srcAgo = (iso) => {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return 'nunca';
  const min = Math.floor((Date.now() - t) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return `há ${Math.floor(h / 24)} d`;
};

const srcHost = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (err) {
    console.error('Fontes: url inválida vinda do servidor', url, err);
    return url;
  }
};

const srcTopicHealth = (t) => {
  const s = t.summary || {};
  const att = s.attention || { count: 0, top: null };
  if (att.count) {
    const tone = SRC_ATTENTION[att.top]?.tone || 'warn';
    return { cls: tone === 'danger' ? 'danger' : 'warn', label: att.count === 1 ? '1 pede atenção' : `${att.count} pedem atenção` };
  }
  if (s.error) return { cls: 'danger', label: `${s.error} com erro` };
  if (s.changed) return { cls: 'warn', label: s.changed === 1 ? '1 mudou' : `${s.changed} mudaram` };
  if (!s.sources) return { cls: '', label: 'sem fontes' };
  if (s.pending === s.sources) return { cls: '', label: 'aguardando a IA' };
  return { cls: 'ok', label: 'em dia' };
};

const loadSources = async () => {
  try {
    srcTopics = await srcApi('/sources/topics');
    renderSourceTopics();
    startSourcesLive();
  } catch (err) {
    srcFail('Não consegui carregar os temas', err);
  }
};

const renderSourceTopics = () => {
  const list = $('src-list');
  if (!list) return;
  const q = ($('src-search')?.value || '').toLowerCase();
  const filtered = srcTopics.filter((t) => !q ||
    [t.title, t.description, (t.tags || []).join(' ')].join(' ').toLowerCase().includes(q));
  $('src-sidebar-count').textContent = srcTopics.length === 1 ? '1 tema' : `${srcTopics.length} temas`;
  list.innerHTML = filtered.map((t) => {
    const health = srcTopicHealth(t);
    const seen = t.summary?.lastSeenAt ? `visto ${srcAgo(t.summary.lastSeenAt)}` : 'nunca visto';
    const tone = t.summary?.attention?.count ? (health.cls === 'danger' ? ' attn-danger' : ' attn-warn') : '';
    return `<button class="src-topic-item${tone} ${t.id === currentSourceTopicId ? 'active' : ''}"
      onclick="openSourceTopic('${escHtml(t.id)}')" aria-current="${t.id === currentSourceTopicId}">
      <span class="src-topic-title">${escHtml(t.title)}</span>
      <span class="src-topic-meta">
        <span class="status ${health.cls}">${escHtml(health.label)}</span>
        <span>${t.summary?.sources || 0} fontes · ${escHtml(seen)}</span>
      </span>
    </button>`;
  }).join('') || `<div class="src-list-empty">${srcTopics.length
    ? 'Nenhum tema encontrado.'
    : 'Nenhum tema ainda. Crie o primeiro.'}</div>`;
};

const openSourceTopic = async (id) => {
  if (id !== currentSourceTopicId) {
    srcFilterSource = null;
    srcShowObsolete = false;
    srcOnlyAttention = false;
  }
  currentSourceTopicId = id;
  renderSourceTopics();
  await refreshSourceTopic();
};

const refreshSourceTopic = async () => {
  const id = currentSourceTopicId;
  if (!id) return;
  try {
    const [topic, list, reviews] = await Promise.all([
      srcApi(srcTopicPath(id)),
      srcApi(srcTopicPath(id, '/entries?status=all&limit=2000')),
      srcApi(srcTopicPath(id, '/reviews?status=all')),
    ]);
    if (currentSourceTopicId !== id) return;
    currentSourceTopic = topic;
    srcEntries = list.entries;
    srcReviews = reviews.reviews;
    srcEntriesCapped = list.total >= 2000;
    renderSourceTopic();
  } catch (err) {
    srcFail('Não consegui carregar o tema', err);
  }
};

const renderSourceTopic = () => {
  $('src-empty').hidden = true;
  $('src-active').hidden = false;
  renderSourceHead();
  renderSourceAttention();
  renderSourceList();
  renderSourceTimeline();
};

const showSourcesEmpty = () => {
  currentSourceTopic = null;
  currentSourceTopicId = null;
  srcEntries = [];
  srcReviews = [];
  $('src-active').hidden = true;
  $('src-empty').hidden = false;
  renderSourceTopics();
};

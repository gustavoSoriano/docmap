// ════ Fontes — linha do tempo por dia (registros + pareceres) ════
// Registro = fato gravado pela IA. Parecer = veredito do humano sobre
// registros; aparece no dia em que foi gravado. Obsoleto fica atenuado e
// aponta para quem o substituiu. Por padrão só vigentes; "Tudo" mostra o resto.

const srcDayLabel = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - date) / 86400000);
  const label = date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  if (diff === 0) return { label, rel: 'hoje' };
  if (diff === 1) return { label, rel: 'ontem' };
  return { label, rel: '' };
};

const srcTime = (iso) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const srcClip = (text, n = 60) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

const srcVisibleEntries = () => srcEntries.filter((e) =>
  (srcShowObsolete || e.status === 'current') &&
  (!srcFilterSource || e.sourceId === srcFilterSource) &&
  (!srcOnlyAttention || srcNeedsAttention(e)));

// Parecer aparece se estiver no filtro de status e citar algum registro visível
// (quando há filtro de fonte ou de atenção).
const srcVisibleReviews = () => {
  const scoped = !!srcFilterSource || srcOnlyAttention;
  const visible = new Set(srcEntries.filter((e) =>
    (!srcFilterSource || e.sourceId === srcFilterSource) &&
    (!srcOnlyAttention || srcNeedsAttention(e))).map((e) => e.id));
  return srcReviews.filter((r) =>
    (srcShowObsolete || r.status === 'current') &&
    (!scoped || r.entryIds.some((id) => visible.has(id))));
};

const srcJumpBtn = (kind, id, icon, label) =>
  `<button class="ghost-btn" onclick="jumpToSourceItem('${kind}', '${escHtml(id)}')">${ICON(icon)}<span>${escHtml(label)}</span></button>`;

// Relações entre registros (substitui / substituído por): linha própria, discreta.
const srcEntryRelations = (e, byId) => {
  const parts = [];
  const next = e.supersededBy && byId.get(e.supersededBy);
  if (next) parts.push(srcJumpBtn('entry', next.id, 'arrow-right', `substituído por: ${srcClip(next.summary)}`));
  const prev = e.supersedes && byId.get(e.supersedes);
  if (prev) parts.push(srcJumpBtn('entry', prev.id, 'arrow-left', `substitui: ${srcClip(prev.summary)}`));
  return parts.length ? `<div class="src-entry-rel">${parts.join('')}</div>` : '';
};

// Rodapé: o link de origem à esquerda; ações secundárias à direita (esmaecidas).
const srcEntryFoot = (e) => {
  const actions = [];
  if (e.hasRaw) {
    actions.push(`<button class="ghost-btn" onclick="openSourceRaw('${escHtml(e.id)}')">${ICON('file')}<span>ver bruto</span></button>`);
  }
  if (e.status === 'current') {
    actions.push(`<button class="ghost-btn" onclick="openSourceReviewModal('${escHtml(e.id)}')">${ICON('check-square')}<span>Adicionar parecer</span></button>`);
  }
  return `<div class="src-entry-foot">
    <a class="src-ref" href="${escHtml(e.refUrl)}" title="${escHtml(e.refUrl)}">${ICON('link')}<span>${escHtml(srcHost(e.refUrl))}</span></a>
    <span class="src-entry-actions">${actions.join('')}</span>
  </div>`;
};

// Selo "com parecer": leva ao parecer vigente mais recente que cita o registro.
const srcReviewSeal = (list) => {
  if (!list.length) return '';
  const label = list.length === 1 ? 'com parecer' : `com ${list.length} pareceres`;
  return `<button class="chip src-seal" onclick="jumpToSourceItem('review', '${escHtml(list[0].id)}')"
    title="Ir para o parecer: ${escHtml(list[0].verdict)}">${ICON('check-circle')}${label}</button>`;
};

// Seletor de status do registro: discreto no informativo, em destaque quando
// pede atenção. Obsoleto não muda de status (já foi substituído).
const srcAttentionSelect = (e) => {
  const cur = srcAttOf(e);
  const opts = Object.entries(SRC_ATTENTION).map(([k, v]) =>
    `<option value="${k}" ${k === cur ? 'selected' : ''}>${v.label}</option>`).join('');
  return `<select class="sel src-att-sel ${SRC_ATTENTION[cur].tone || 'none'}" aria-label="Status do registro"
    title="Status do registro" onchange="changeSourceEntryAttention('${escHtml(e.id)}', this.value, this)">${opts}</select>`;
};

// Hierarquia do registro: 1) o que mudou (resumo), 2) de onde veio e o selo
// de estado, 3) relações, 4) link e ações. "Vigente" é o padrão e não aparece.
const srcEntryRow = (e, byId, reviewsOf) => {
  const source = srcSourceById(e.sourceId);
  const obsolete = e.status === 'obsolete';
  const tone = SRC_ATTENTION[srcAttOf(e)].tone;
  return `<li class="src-entry ${obsolete ? 'obsolete' : ''}${!obsolete && tone ? ` attn-${tone}` : ''}" id="src-entry-${escHtml(e.id)}" tabindex="-1">
    <time class="src-entry-time" datetime="${escHtml(e.at)}">${escHtml(srcTime(e.at))}</time>
    <div class="src-entry-main">
      <div class="src-entry-top">
        <span class="src-entry-source">${srcKindLogo(source?.kind)}<span>${escHtml(source?.title || 'fonte removida')}</span></span>
        ${obsolete ? '<span class="status">obsoleto</span>' : ''}
        ${srcReviewSeal(reviewsOf(e.id))}
        ${obsolete ? '' : srcAttentionSelect(e)}
      </div>
      <p class="src-entry-summary">${escHtml(e.summary)}</p>
      ${srcEntryRelations(e, byId)}
      ${srcEntryFoot(e)}
    </div>
  </li>`;
};

const srcTimelineEmpty = () => {
  if (!srcEntries.length) {
    return 'Nenhum registro ainda. Copie o prompt de registro e cole na IA que vai vigiar as fontes.';
  }
  if (srcOnlyAttention) return 'Nada pede atenção agora.';
  return srcFilterSource ? 'Nada nesta fonte com o filtro atual.' : 'Nenhum registro vigente. Use "Tudo" para ver o histórico.';
};

const srcDayItems = () => {
  const items = [
    ...srcVisibleEntries().map((e) => ({ type: 'entry', at: e.at, day: e.day, value: e })),
    ...srcVisibleReviews().map((r) => ({ type: 'review', at: r.at, day: r.day, value: r })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const days = new Map();
  for (const it of items) days.set(it.day, [...(days.get(it.day) || []), it]);
  return { items, days };
};

const renderSourceTimeline = () => {
  const byId = new Map(srcEntries.map((e) => [e.id, e]));
  const reviewById = new Map(srcReviews.map((r) => [r.id, r]));
  const reviewsOf = (entryId) => srcReviews
    .filter((r) => r.status === 'current' && r.entryIds.includes(entryId))
    .sort((a, b) => b.at.localeCompare(a.at));
  const { items, days } = srcDayItems();
  const nEntries = items.filter((i) => i.type === 'entry').length;
  const nReviews = items.length - nEntries;
  $('src-entry-count').textContent = `${nEntries} ${nEntries === 1 ? 'registro' : 'registros'}` +
    (nReviews ? ` · ${nReviews} ${nReviews === 1 ? 'parecer' : 'pareceres'}` : '');
  document.querySelectorAll('#src-status-seg > button').forEach((b) =>
    b.classList.toggle('on', (b.dataset.all === '1') === srcShowObsolete));
  const pendingCount = srcEntries.filter(srcNeedsAttention).length;
  const toggle = $('src-att-toggle');
  toggle.classList.toggle('on', srcOnlyAttention);
  toggle.setAttribute('aria-pressed', srcOnlyAttention);
  toggle.querySelector('span:last-child').textContent = pendingCount ? `Pede atenção (${pendingCount})` : 'Pede atenção';
  const filter = srcFilterSource && srcSourceById(srcFilterSource);
  $('src-filter').innerHTML = filter
    ? `<button class="chip" onclick="toggleSourceFilter('${escHtml(filter.id)}')" title="Limpar filtro">${escHtml(filter.title)} ${ICON('x')}</button>`
    : '';
  const row = (it) => it.type === 'entry'
    ? srcEntryRow(it.value, byId, reviewsOf)
    : srcReviewRow(it.value, byId, reviewById);
  $('src-timeline').innerHTML = items.length
    ? [...days.entries()].map(([day, list]) => {
      const { label, rel } = srcDayLabel(day);
      return `<li class="src-day"><h3 class="src-day-head"><span>${escHtml(label)}</span>${rel ? `<span class="src-muted">${rel}</span>` : ''}<span class="chip" title="Registros e pareceres deste dia">${list.length}</span></h3>
        <ol class="src-day-list">${list.map(row).join('')}</ol></li>`;
    }).join('') + (srcEntriesCapped ? '<li class="src-muted">Mostrando os 2000 registros mais recentes.</li>' : '')
    : `<li class="src-section-empty">${srcTimelineEmpty()}</li>`;
};

const setSourceShowObsolete = (on) => {
  srcShowObsolete = on;
  renderSourceTimeline();
};

// Leva até o registro ou parecer (abre "Tudo"/limpa o filtro se escondido).
const jumpToSourceItem = (kind, id) => {
  const list = kind === 'review' ? srcReviews : srcEntries;
  const target = list.find((x) => x.id === id);
  if (!target) return toast(kind === 'review' ? 'Parecer não encontrado' : 'Registro não encontrado no histórico carregado');
  if (target.status === 'obsolete') srcShowObsolete = true;
  renderSourceTimeline();
  if (!$(`src-${kind}-${id}`) && srcFilterSource) {
    srcFilterSource = null;
    renderSourceList();
    renderSourceTimeline();
  }
  const el = $(`src-${kind}-${id}`);
  el.scrollIntoView({ block: 'center' });
  el.focus({ preventScroll: true });
};

const toggleSourceOnlyAttention = () => {
  srcOnlyAttention = !srcOnlyAttention;
  renderSourceTimeline();
};

// Aviso no topo do tema: quantos pedem atenção, por status, e atalho p/ filtrar.
const renderSourceAttention = () => {
  const el = $('src-attention');
  const pending = srcEntries.filter(srcNeedsAttention);
  el.hidden = !pending.length;
  if (!pending.length) return;
  const counts = new Map();
  for (const e of pending) counts.set(srcAttOf(e), (counts.get(srcAttOf(e)) || 0) + 1);
  const danger = pending.some((e) => SRC_ATTENTION[srcAttOf(e)].tone === 'danger');
  el.className = `src-attention ${danger ? 'danger' : 'warn'}`;
  const chips = Object.keys(SRC_ATTENTION).filter((k) => counts.has(k))
    .map((k) => `<span class="chip">${counts.get(k)} ${SRC_ATTENTION[k].label}</span>`).join('');
  el.innerHTML = `${ICON('alert-triangle')}
    <span class="src-attention-text"><b>${pending.length === 1 ? '1 registro pede' : `${pending.length} registros pedem`} sua atenção</b></span>
    <span class="src-attention-chips">${chips}</span>
    <button class="tool-btn" onclick="showSourceAttention()">Ver na linha do tempo</button>`;
};

const showSourceAttention = () => {
  srcOnlyAttention = true;
  srcFilterSource = null;
  renderSourceList();
  renderSourceTimeline();
  $('src-timeline-title').scrollIntoView({ block: 'start' });
};

// Troca o status pelo humano (a API recusa a IA). Refaz tudo pelo GET.
const changeSourceEntryAttention = async (entryId, attention, select) => {
  select.blur();
  const topicId = currentSourceTopicId;
  try {
    await srcApi(srcTopicPath(topicId, `/entries/${encodeURIComponent(entryId)}/attention`), {
      method: 'PUT',
      body: { attention },
    });
    toast(`Status: ${SRC_ATTENTION[attention].label}`);
    srcTopics = await srcApi('/sources/topics');
    renderSourceTopics();
    await refreshSourceTopic();
  } catch (err) {
    srcFail('Não consegui alterar o status do registro', err);
    renderSourceTimeline();
  }
};

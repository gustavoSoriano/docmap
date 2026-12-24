// ════ Trilhas — painel vivo: Agora, Bloco, Memória, Atividade ════
// Uma coluna à direita com abas estáveis. "Agora" reúne presença, fila de
// atenção e o compositor de bandeira; "Bloco" é o editor vivo
// (trilhas-block.js); "Memória" mostra os dois documentos; "Atividade" é a
// linha do tempo em sessões (trilhas-activity.js).

const TR_RAIL_TABS = [
  ['now', 'Agora', 'alert-circle'],
  ['node', 'Bloco', 'layers'],
  ['memory', 'Memória', 'notebook'],
  ['activity', 'Atividade', 'clock'],
];

let trilhaRailTab = 'now';
let trResolvedOpen = false;
let trAttFilter = 'all'; // 'all' | 'blocker' | 'waiting' | 'warning' | 'stale'

const setTrilhaRailTab = (tab) => {
  if (!TR_RAIL_TABS.some(([k]) => k === tab)) return;
  trilhaRailTab = tab;
  renderTrilhaRail();
};

const renderTrilhaRailTabs = () => {
  const count = currentTrilhaDetail.attention.length;
  const tab = (key, label, icon, extra = '') =>
    `<button type="button" class="${trilhaRailTab === key ? 'on' : ''}"
      role="tab" aria-selected="${trilhaRailTab === key}"
      onclick="setTrilhaRailTab('${key}')">${ICON(icon)}<span class="tr-rail-tab-label">${label}</span>${extra}</button>`;
  const box = $('trilha-rail-tabs');
  box.innerHTML =
    tab('now', 'Agora', 'alert-circle', count ? `<span class="tr-tab-count">${count}</span>` : '') +
    tab('node', 'Bloco', 'layers') +
    tab('memory', 'Memória', 'notebook') +
    tab('activity', 'Atividade', 'clock');
  hydrateIcons(box);
};

const renderTrilhaRail = () => {
  if (!currentTrilhaDetail) return;
  if (!TR_RAIL_TABS.some(([k]) => k === trilhaRailTab)) trilhaRailTab = 'now';
  renderTrilhaRailTabs();
  renderTrilhaArsenal(); // o Arsenal acompanha o bloco selecionado
  const body = $('trilha-rail-body');
  if (!body) return;
  body.dataset.tab = trilhaRailTab;
  if (trilhaRailTab === 'node') {
    renderTrilhaBlockEditor(body);
  } else if (trilhaRailTab === 'activity') {
    renderTrilhaActivity(body);
  } else if (trilhaRailTab === 'memory') {
    renderTrilhaMemory(body);
  } else {
    renderTrilhaNow(body);
  }
  hydrateIcons(body);
};

// Seleciona o bloco, abre o editor e leva o mapa até ele.
const focusTrilhaNode = async (id) => {
  if (!id) return;
  if (selectedTrilhaNodeId !== id) {
    if (!(await trBlockCanLeave())) return;
  }
  selectedTrilhaNodeId = id;
  selectedTrilhaStickyId = null;
  trilhaRailTab = 'node';
  renderTrilhaMap();
  renderTrilhaRail();
  trilhaScrollToNode(id);
};

const clearTrilhaSelection = async () => {
  if (!(await trBlockCanLeave())) return;
  selectedTrilhaNodeId = null;
  selectedTrilhaStickyId = null;
  if (trilhaRailTab === 'node') trilhaRailTab = 'now';
  renderTrilhaMap();
  renderTrilhaRail();
};

// ── Agora: presença, fila de atenção e compositor ──

const TR_ATT_LABEL = {
  blocker: 'Bloqueio',
  question: 'Pergunta',
  pending: 'Pendência',
  warning: 'Aviso',
  stale: 'Sem sinal',
};
const TR_ATT_ICON = { ...TR_SIGNAL_ICON, stale: 'clock' };

const TR_ATT_FILTERS = [
  ['all', 'Tudo'],
  ['blocker', 'Bloqueios'],
  ['waiting', 'Esperam você'],
  ['warning', 'Avisos'],
  ['stale', 'Sem sinal'],
];

const trAttMatches = (item, filter) => {
  if (filter === 'all') return true;
  if (filter === 'waiting') {
    return item.kind === 'question' || item.kind === 'pending';
  }
  return item.kind === filter;
};

const setTrAttFilter = (filter) => {
  trAttFilter = filter;
  renderTrilhaRail();
};

const trilhaAttentionLabel = (item) =>
  item.source === 'node' && item.kind === 'pending' ? 'Sua vez' : TR_ATT_LABEL[item.kind];

const trNowPresenceSection = () => {
  const live = trilhaPresence();
  if (!live.length) return '';
  return `<section class="tr-now-sec">
    <div class="tr-now-head"><span>Trabalhando agora</span>
      <span class="tr-now-count">${live.length}</span></div>
    <div class="tr-now-presence">${
    live.map((p) => `<button type="button" class="tr-now-worker${p.stale ? ' stale' : ''}"
        onclick="focusTrilhaNode('${p.nodeId}')" title="Ir para este bloco">
        ${trAvatar(p.name)}
        <span class="tr-now-worker-main">
          <span class="tr-now-worker-name">${escHtml(p.name)}</span>
          <span class="tr-now-worker-task">${escHtml(p.nodeTitle)}</span>
        </span>
        <span class="tr-now-worker-time">${
      p.stale ? `sem sinal ${p.stale}` : `sinal ${trilhaAgo(p.beat)}`
    }</span>
      </button>`).join('')
  }</div>
  </section>`;
};

const trNowBanner = (items) => {
  if (!items.length) return '';
  const count = (f) => items.filter((i) => trAttMatches(i, f)).length;
  const chips = TR_ATT_FILTERS
    .filter(([f]) => f === 'all' || count(f) > 0)
    .map(([f, label]) =>
      `<button type="button" class="tr-att-filter f-${f}${trAttFilter === f ? ' on' : ''}"
        onclick="setTrAttFilter('${f}')">${label}<b>${
        f === 'all' ? items.length : count(f)
      }</b></button>`)
    .join('');
  return `<div class="tr-now-banner" role="group" aria-label="Filtrar atenção">${chips}</div>`;
};

const trilhaAttentionItem = (item) => {
  const node = item.nodeId ? trilhaNodeById(item.nodeId) : null;
  const where = node && item.text !== node.title
    ? `<span class="tr-att-node">${escHtml(node.title)}</span>`
    : '';
  const meta = [
    `<span class="tr-att-kind">${trilhaAttentionLabel(item)}</span>`,
    where,
    item.by ? trByline(item.by) : '',
    `<span class="tr-att-when">${trilhaAgo(item.at)}</span>`,
  ].filter(Boolean).join('<i></i>');
  const actions = item.signalId
    ? `<div class="tr-att-actions">
        <button type="button" class="icon-btn tr-att-act tr-att-resolve"
          onclick="event.stopPropagation();trSignalStartResolve('${item.signalId}')"
          title="Resolver bandeira" aria-label="Resolver bandeira">${ICON('check')}</button>
        <button type="button" class="icon-btn tr-att-act tr-att-del"
          onclick="event.stopPropagation();deleteTrilhaSignal('${item.signalId}')"
          title="Apagar bandeira" aria-label="Apagar bandeira">${ICON('trash')}</button>
      </div>`
    : '';
  const resolving = item.signalId && trResolvingId === item.signalId
    ? trilhaSignalResolveForm(item)
    : '';
  return `<div class="tr-att-item k-${item.kind}" ${
    item.nodeId ? `onclick="focusTrilhaNode('${item.nodeId}')"` : ''
  }>
    <span class="tr-att-ico">${ICON(TR_ATT_ICON[item.kind])}</span>
    <div class="tr-att-main">
      <div class="tr-att-text">${escHtml(item.text)}</div>
      <div class="tr-att-meta">${meta}</div>
      ${resolving}
    </div>${actions}
  </div>`;
};

const toggleResolvedSignals = () => {
  trResolvedOpen = !trResolvedOpen;
  renderTrilhaRail();
};

const trilhaResolvedSignalItem = (s) => {
  const node = s.nodeId ? trilhaNodeById(s.nodeId) : null;
  const meta = [
    `<span class="tr-att-kind">${TR_SIGNAL_LABEL[s.kind] || s.kind}</span>`,
    node ? `<span class="tr-att-node">${escHtml(node.title)}</span>` : '',
    s.resolvedBy ? trByline(s.resolvedBy) : (s.by ? trByline(s.by) : ''),
    `<span class="tr-att-when">${trilhaAgo(s.resolvedAt || s.createdAt)}</span>`,
  ].filter(Boolean).join('<i></i>');
  return `<div class="tr-att-item tr-sig-resolved-item k-${s.kind}">
    <span class="tr-att-ico">${ICON(TR_ATT_ICON[s.kind] || 'check-circle')}</span>
    <div class="tr-att-main">
      <div class="tr-att-text">${escHtml(s.text)}</div>
      ${
    s.resolution?.trim()
      ? `<div class="tr-sig-resolution">${ICON('reply')}<span>${escHtml(s.resolution)}</span></div>`
      : ''
  }
      <div class="tr-att-meta">${meta}</div>
    </div>
    <div class="tr-att-actions">
      <button type="button" class="icon-btn tr-att-act tr-att-reopen"
        onclick="reopenTrilhaSignal('${s.id}')" title="Reabrir bandeira"
        aria-label="Reabrir bandeira">${ICON('rotate-ccw')}</button>
      <button type="button" class="icon-btn tr-att-act tr-att-del"
        onclick="deleteTrilhaSignal('${s.id}')" title="Apagar bandeira"
        aria-label="Apagar bandeira">${ICON('trash')}</button>
    </div>
  </div>`;
};

const renderTrilhaNow = (body) => {
  const all = currentTrilhaDetail.attention;
  if (trAttFilter !== 'all' && !all.some((i) => trAttMatches(i, trAttFilter))) {
    trAttFilter = 'all';
  }
  const items = all.filter((i) => trAttMatches(i, trAttFilter));
  const resolved = (currentTrilhaDetail.signals || [])
    .filter((s) => s.status === 'resolved')
    .sort((a, b) =>
      (b.resolvedAt || b.createdAt).localeCompare(a.resolvedAt || a.createdAt));
  body.innerHTML = `<div class="tr-now">
    ${trNowPresenceSection()}
    <section class="tr-now-sec tr-now-attention">
      <div class="tr-now-head">
        <span>Pedem atenção</span>
        ${all.length ? `<span class="tr-now-count">${all.length}</span>` : ''}
      </div>
      ${trNowBanner(all)}
      ${items.length
    ? `<div class="tr-att-list">${items.map(trilhaAttentionItem).join('')}</div>`
    : `<div class="tr-att-empty">
          <span class="tr-att-empty-ico">${ICON('check-circle')}</span>
          <div class="tr-att-empty-title">${
      all.length ? 'Nada neste filtro' : 'Tudo em ordem'
    }</div>
          <div class="tr-att-empty-hint">${
      all.length
        ? 'Troque o filtro para ver o resto da fila.'
        : 'Nada pede sua atenção agora. Abra uma bandeira abaixo se precisar parar o trabalho.'
    }</div>
        </div>`}
    </section>
    ${
    resolved.length
      ? `<section class="tr-now-sec">
          <button type="button" class="tr-sig-resolved-toggle"
            onclick="toggleResolvedSignals()"
            aria-expanded="${trResolvedOpen ? 'true' : 'false'}">
            <span>Resolvidas</span>
            <span class="tr-rail-count">${resolved.length}</span>
            <span class="tr-sig-chev">${ICON('chevron-down')}</span>
          </button>
          <div class="tr-att-list tr-sig-resolved${trResolvedOpen ? '' : ' closed'}">
            ${resolved.map(trilhaResolvedSignalItem).join('')}
          </div>
        </section>`
      : ''
  }
  </div>
  <div class="tr-now-compose">${trilhaSignalComposer()}</div>`;
};

// ── Memória: os dois documentos da trilha (abrem no modo documento) ──

const trMemCard = (opts) => {
  const has = !!opts.markdown.trim();
  return `<section class="tr-mem-card${opts.primary ? ' primary' : ''}">
    <div class="tr-mem-head">
      <span class="tr-mem-ico">${ICON(opts.icon)}</span>
      <div class="tr-mem-headtext">
        <div class="tr-mem-title">${opts.title}</div>
        <div class="tr-mem-meta">${opts.meta}</div>
      </div>
      <button type="button" class="ghost-btn tr-mem-open"
        onclick="openTrilhaDoc('${opts.actionKind}')"
        title="Abrir no modo documento">${ICON('maximize')} Abrir</button>
    </div>
    ${
    has
      ? `<div class="tr-mem-preview note-prose">${renderMarkdown(opts.markdown)}</div>`
      : `<div class="tr-mem-empty">${opts.emptyHint}</div>`
  }
  </section>`;
};

const renderTrilhaMemory = (body) => {
  const m = currentTrilhaMemory || emptyTrilhaMemory();
  const meta = m.updatedAt
    ? `Atualizada por ${trByline(m.updatedBy || 'Você')} · ${
      escHtml(trilhaAgo(m.updatedAt))
    }`
    : 'Nenhuma memória ainda';
  const ctx = currentTrilhaDetail.trilha.description || '';
  body.innerHTML = `<div class="tr-mem">
    ${
    trMemCard({
      icon: 'notebook',
      title: 'Memória viva',
      meta,
      actionKind: 'memory',
      markdown: m.markdown,
      primary: true,
      emptyHint:
        'Documento vivo da trilha — a IA lê no contexto e revisa ao concluir blocos. Abra para escrever estado atual, decisões e próximos passos.',
    })
  }
    ${
    trMemCard({
      icon: 'flag',
      title: 'Briefing',
      meta: 'Contexto estável da trilha',
      actionKind: 'context',
      markdown: ctx,
      emptyHint:
        'Restrições, decisões e links. Também vai no pacote de contexto da IA. Abra para escrever.',
    })
  }
  </div>`;
};

// ── Alça de redimensionar o painel ──

const initTrilhaRailResize = () => {
  const handle = $('trilha-rail-resize');
  const rail = $('trilha-rail');
  if (!handle || !rail) return;
  let dragging = false;
  let startX = 0;
  let startW = 0;
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startW = rail.getBoundingClientRect().width;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch { /* segue sem capture */ }
    document.body.classList.add('tr-resizing');
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const w = Math.min(560, Math.max(300, startW + (startX - e.clientX)));
    rail.style.width = `${Math.round(w)}px`;
    trLocal.set('railW', String(Math.round(w)));
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove('tr-resizing');
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
};

initTrilhaRailResize();

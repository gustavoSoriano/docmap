// ════ Trilhas — painel lateral: atenção, memória, atividade e bloco ════
// Uma única coluna à direita: abas no topo, conteúdo em cartões. O que pede
// olhar vem primeiro; o resto mora nas abas e na ficha completa (Editar).

let trilhaRailTab = 'attention';
let trResolvedOpen = false;

const TR_ATT_LABEL = {
  blocker: 'Bloqueio',
  question: 'Pergunta',
  pending: 'Pendência',
  warning: 'Aviso',
  stale: 'Sem sinal',
};
const TR_ATT_ICON = { ...TR_SIGNAL_ICON, stale: 'clock' };

const TR_EVENT_TEXT = {
  'trilha.created': () => 'Trilha criada',
  'trilha.updated': (e) => `Trilha atualizada${e.detail ? ` (${e.detail})` : ''}`,
  'memory.updated': (e) =>
    `Memória atualizada${e.by ? ` por ${e.by}` : ''}${
      e.detail ? ` (${e.detail})` : ''
    }`,
  'node.created': (e) => `Bloco criado: ${e.nodeTitle || ''}`,
  'node.updated': (e) => `Bloco editado: ${e.nodeTitle || ''}`,
  'node.status': (e) => `${e.nodeTitle || 'Bloco'}: ${e.detail || ''}`,
  'node.result': (e) => `Relatório em: ${e.nodeTitle || ''}`,
  'node.claim': (e) => `${e.nodeTitle || 'Bloco'} assumido por ${e.by || '?'}`,
  'node.takeover': (e) =>
    `${e.nodeTitle || 'Bloco'} tomado por ${e.by || '?'}${e.detail ? ` (${e.detail})` : ''}`,
  'node.release': (e) => `Trava liberada: ${e.nodeTitle || ''}`,
  'edge.created': (e) => `Seta: ${e.detail || ''}`,
  'edge.removed': (e) => `Seta removida: ${e.detail || ''}`,
  'sticky.created': (e) => `Sticker criado: ${(e.nodeTitle || '').slice(0, 60)}`,
  'sticky.updated': (e) => `Sticker editado: ${(e.nodeTitle || '').slice(0, 60)}`,
  'sticky.removed': (e) => `Sticker removido: ${(e.nodeTitle || '').slice(0, 60)}`,
  'signal.created': (e) => `Bandeira aberta${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}: ${e.detail || ''}`,
  'signal.resolved': (e) => `Bandeira resolvida${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}: ${e.detail || ''}`,
  'signal.reopened': (e) => `Bandeira reaberta${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}`,
  'ref.added': (e) => `Anexado${e.nodeTitle ? `: ${e.nodeTitle}` : ''}${e.detail ? ` (${e.detail})` : ''}`,
  'ref.removed': (e) => `Desanexado${e.nodeTitle ? `: ${e.nodeTitle}` : ''}`,
  'macro.run': (e) => `Macro ${e.nodeTitle || ''}: ${e.detail || ''}`,
  'layout.applied': (e) => `Blocos organizados (${e.detail || ''})`,
};

const TR_EVENT_ICON = {
  'trilha.created': 'flag',
  'trilha.updated': 'pencil',
  'memory.updated': 'notebook',
  'node.created': 'plus',
  'node.updated': 'pencil',
  'node.status': 'refresh-cw',
  'node.result': 'check-circle',
  'node.claim': 'lock',
  'node.takeover': 'lock',
  'node.release': 'unlink',
  'edge.created': 'git-branch',
  'edge.removed': 'unlink',
  'sticky.created': 'sticky',
  'sticky.updated': 'sticky',
  'sticky.removed': 'trash',
  'signal.created': 'alert-circle',
  'signal.resolved': 'check-circle',
  'signal.reopened': 'alert-circle',
  'ref.added': 'link',
  'ref.removed': 'unlink',
  'macro.run': 'play',
  'layout.applied': 'move',
};

const trilhaEventIcon = (type) => TR_EVENT_ICON[type] || 'circle';

const setTrilhaRailTab = (tab) => {
  trilhaRailTab = tab;
  renderTrilhaRail();
};

const renderTrilhaRailTabs = () => {
  const count = currentTrilhaDetail.attention.length;
  const hasNode = !!selectedTrilhaNodeId;
  const tab = (key, label, icon, extra = '') =>
    `<button type="button" class="${trilhaRailTab === key ? 'on' : ''}" onclick="setTrilhaRailTab('${key}')">${ICON(icon)}<span class="tr-rail-tab-label">${label}</span>${extra}</button>`;
  $('trilha-rail-tabs').innerHTML =
    tab('attention', 'Atenção', 'alert-circle', count ? `<span class="tr-tab-count">${count}</span>` : '') +
    (hasNode ? tab('node', 'Bloco', 'layers') : '') +
    tab('memory', 'Memória', 'notebook') +
    tab('activity', 'Atividade', 'clock');
};

const renderTrilhaRail = () => {
  if (!currentTrilhaDetail) return;
  if (trilhaRailTab === 'node' && !selectedTrilhaNodeId) trilhaRailTab = 'attention';
  renderTrilhaRailTabs();
  renderTrilhaArsenal(); // o Arsenal acompanha o bloco selecionado
  const body = $('trilha-rail-body');
  if (trilhaRailTab === 'activity') {
    body.innerHTML = '<div id="trilha-activity-list" class="tr-act-list"><div class="tr-rail-loading">Carregando…</div></div>';
    loadTrilhaActivity();
  } else if (trilhaRailTab === 'node') {
    renderTrilhaInspector(body);
  } else if (trilhaRailTab === 'memory') {
    renderTrilhaMemory(body);
  } else {
    renderTrilhaAttention(body);
  }
  hydrateIcons(body);
};

// ── Atenção ──

const trilhaAttentionLabel = (item) =>
  item.source === 'node' && item.kind === 'pending' ? 'Sua vez' : TR_ATT_LABEL[item.kind];

const trilhaAttentionItem = (item) => {
  const node = item.nodeId ? trilhaNodeById(item.nodeId) : null;
  const where = node && item.text !== node.title
    ? `<span class="tr-att-node">${escHtml(node.title)}</span>` : '';
  const meta = [
    `<span>${trilhaAttentionLabel(item)}</span>`,
    where,
    item.by ? `<span>${escHtml(item.by)}</span>` : '',
    `<span>${trilhaAgo(item.at)}</span>`,
  ].filter(Boolean).join('<i></i>');
  const actions = item.signalId
    ? `<div class="tr-att-actions">
        <button type="button" class="icon-btn tr-att-act tr-att-resolve" onclick="event.stopPropagation();resolveTrilhaSignal('${item.signalId}','${item.kind}')" title="Resolver bandeira" aria-label="Resolver bandeira">${ICON('check')}</button>
        <button type="button" class="icon-btn tr-att-act tr-att-del" onclick="event.stopPropagation();deleteTrilhaSignal('${item.signalId}')" title="Apagar bandeira" aria-label="Apagar bandeira">${ICON('trash')}</button>
      </div>`
    : '';
  return `<div class="tr-att-item k-${item.kind}" ${item.nodeId ? `onclick="focusTrilhaNode('${item.nodeId}')"` : ''}>
    <span class="tr-att-ico">${ICON(TR_ATT_ICON[item.kind])}</span>
    <div class="tr-att-main">
      <div class="tr-att-text">${escHtml(item.text)}</div>
      <div class="tr-att-meta">${meta}</div>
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
    `<span>${TR_SIGNAL_LABEL[s.kind] || s.kind}</span>`,
    node ? `<span class="tr-att-node">${escHtml(node.title)}</span>` : '',
    s.resolvedBy
      ? `<span>por ${escHtml(s.resolvedBy)}</span>`
      : (s.by ? `<span>${escHtml(s.by)}</span>` : ''),
    `<span>${trilhaAgo(s.resolvedAt || s.createdAt)}</span>`,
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
      <button type="button" class="icon-btn tr-att-act tr-att-reopen" onclick="reopenTrilhaSignal('${s.id}')" title="Reabrir bandeira" aria-label="Reabrir bandeira">${ICON('rotate-ccw')}</button>
      <button type="button" class="icon-btn tr-att-act tr-att-del" onclick="deleteTrilhaSignal('${s.id}')" title="Apagar bandeira" aria-label="Apagar bandeira">${ICON('trash')}</button>
    </div>
  </div>`;
};

const renderTrilhaAttention = (body) => {
  const items = currentTrilhaDetail.attention;
  const resolved = (currentTrilhaDetail.signals || [])
    .filter((s) => s.status === 'resolved')
    .sort((a, b) =>
      (b.resolvedAt || b.createdAt).localeCompare(a.resolvedAt || a.createdAt)
    );
  body.innerHTML = `${trilhaSignalForm()}
    <section class="tr-rail-section">
      <div class="tr-rail-section-head">
        <span>Pedem atenção</span>
        ${items.length ? `<span class="tr-rail-count">${items.length}</span>` : ''}
      </div>
      ${items.length
        ? `<div class="tr-att-list">${items.map(trilhaAttentionItem).join('')}</div>`
        : `<div class="tr-att-empty">
            <span class="tr-att-empty-ico">${ICON('check-circle')}</span>
            <div class="tr-att-empty-title">Tudo em ordem</div>
            <div class="tr-att-empty-hint">Nada pede sua atenção agora.</div>
          </div>`}
    </section>
    ${
    resolved.length
      ? `<section class="tr-rail-section">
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
  }`;
};

// Seleciona o bloco, abre o painel dele e leva o mapa até lá.
const focusTrilhaNode = (id) => {
  selectedTrilhaNodeId = id;
  selectedTrilhaStickyId = null;
  trilhaRailTab = 'node';
  renderTrilhaMap();
  renderTrilhaRail();
  trilhaScrollToNode(id);
};

// ── Memória viva e briefing ──
// Dois documentos markdown da trilha: a memória (mantida pela IA e por você)
// e o contexto/briefing estável. Ambos abrem no editor em tela cheia.

const trMemCard = (opts) => {
  const has = !!opts.markdown.trim();
  return `<section class="tr-mem-card${opts.primary ? ' primary' : ''}">
    <div class="tr-mem-head">
      <span class="tr-mem-ico">${ICON(opts.icon)}</span>
      <div class="tr-mem-headtext">
        <div class="tr-mem-title">${opts.title}</div>
        <div class="tr-mem-meta">${opts.meta}</div>
      </div>
      <button type="button" class="ghost-btn tr-mem-edit"
        onclick="openTrilhaDoc('${opts.actionKind}')"
        title="Editar ${opts.title}">${ICON('pencil')} Editar</button>
    </div>
    ${
    has
      ? `<div class="tr-mem-preview note-prose">${
        renderMarkdown(opts.markdown)
      }</div>`
      : `<div class="tr-mem-empty">${opts.emptyHint}</div>`
  }
  </section>`;
};

const renderTrilhaMemory = (body) => {
  const m = currentTrilhaMemory || emptyTrilhaMemory();
  const meta = m.updatedAt
    ? `Atualizada${m.updatedBy ? ` por ${escHtml(m.updatedBy)}` : ''} · ${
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
        'Documento vivo da trilha — a IA lê no contexto e revisa ao concluir blocos. Escreva estado atual, decisões, aprendizados e próximos passos.',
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
        'Restrições, decisões e links. Também vai no pacote de contexto da IA.',
    })
  }
  </div>`;
};

// ── Atividade ──

const trilhaDayKey = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

const trilhaDayLabel = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Hoje';
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Ontem';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    ...(d.getFullYear() === today.getFullYear() ? {} : { year: '2-digit' }),
  });
};

const trilhaEventTime = (iso) => {
  const full = trilhaTime(iso);
  return full.includes(',') ? full.split(',').pop().trim() : full;
};

const loadTrilhaActivity = async () => {
  if (!currentTrilhaDetail || trilhaRailTab !== 'activity') return;
  const list = $('trilha-activity-list');
  try {
    const res = await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}/events?limit=60`);
    if (!res.ok) throw new Error(await res.text());
    const events = await res.json();
    if (trilhaRailTab !== 'activity' || !list) return;
    if (!events.length) {
      list.innerHTML = `<div class="tr-act-empty">
        <span class="tr-act-empty-ico">${ICON('clock')}</span>
        <div class="tr-act-empty-title">Nada por aqui ainda</div>
        <div class="tr-act-empty-hint">As mudanças da trilha aparecem aqui.</div>
      </div>`;
      return;
    }
    let lastDay = '';
    list.innerHTML = events.map((e) => {
      const key = trilhaDayKey(e.createdAt);
      const dayHeader = key !== lastDay
        ? `<div class="tr-act-day">${escHtml(trilhaDayLabel(e.createdAt))}</div>`
        : '';
      lastDay = key;
      const text = (TR_EVENT_TEXT[e.type] || (() => e.type))(e);
      return `${dayHeader}<div class="tr-act-item">
        <span class="tr-act-ico">${ICON(trilhaEventIcon(e.type))}</span>
        <div class="tr-act-main">
          <div class="tr-act-text">${escHtml(text)}${
        e.by ? ` <span class="tr-activity-by">${escHtml(e.by)}</span>` : ''
      }</div>
          <div class="tr-act-time" title="${escHtml(trilhaTime(e.createdAt))}">${
        escHtml(trilhaEventTime(e.createdAt))
      }</div>
        </div>
      </div>`;
    }).join('');
  } catch {
    if (trilhaRailTab === 'activity' && list) {
      list.innerHTML = '<div class="tr-rail-error">Falha ao carregar.</div>';
    }
  }
};

// ── Bloco (inspetor) ──
// Enxuto de propósito: identidade, status e ações. Briefing, critérios,
// resultado, anexos e sinais já vivem no cartão do mapa, no Arsenal, na aba
// Atenção e na ficha completa (Editar) — aqui não se repete nada disso.

const renderTrilhaInspector = (body) => {
  const node = trilhaNodeById(selectedTrilhaNodeId);
  if (!node) {
    trilhaRailTab = 'attention';
    renderTrilhaAttention(body);
    return;
  }
  const a = node.assignee || { kind: 'ai', label: 'IA' };
  const stale = node.claimedBy ? trilhaStaleText(node) : '';
  body.innerHTML = `<div class="tr-insp">
    <div class="tr-insp-head">
      <div class="tr-insp-id">
        <span class="tr-insp-assignee ${a.kind}">${
    a.kind === 'ai' ? ICON('bot') : ICON('user')
  }<span>${escHtml(a.label)}</span></span>
        ${
    node.group ? `<span class="chip tr-insp-group">${escHtml(node.group)}</span>` : ''
  }
      </div>
      <button class="tr-inspector-close icon-btn" onclick="closeTrilhaInspector()"
        title="Fechar" aria-label="Fechar">${ICON('x')}</button>
    </div>
    <div class="tr-inspector-title" ondblclick="openNodeModal('${node.id}')"
      title="Duplo clique para editar">${escHtml(node.title)}</div>
    ${
    node.claimedBy
      ? `<div class="tr-insp-claimbox${stale ? ' stale' : ''}">${ICON('lock')}<span>Em execução por <b>${
        escHtml(node.claimedBy)
      }</b></span>${
        stale ? `<span class="tr-insp-stale">sem sinal ${stale}</span>` : ''
      }</div>`
      : ''
  }
    <div class="tr-insp-block">
      <div class="tr-insp-label">Status</div>
      <div class="seg tr-inspector-row">
        ${
    ['todo', 'doing', 'done', 'blocked'].map((s) =>
      `<button class="tr-status-btn st-${s}${node.status === s ? ' on' : ''}"
        onclick="setTrilhaNodeStatus('${node.id}','${s}')">${
        escHtml(TR_NODE_STATUS_LABEL[s])
      }</button>`
    ).join('')
  }
      </div>
    </div>
    ${
    node.status === 'blocked' && node.blockedReason
      ? `<div class="tr-inspector-blocked">${ICON('alert-triangle')}<span><b>Bloqueio:</b> ${
        escHtml(node.blockedReason)
      }</span></div>`
      : ''
  }
    <div class="tr-inspector-actions">
      ${
    node.claimedBy
      ? `<button class="app-secondary-btn danger" onclick="releaseTrilhaNode()">${ICON('unlink')} Liberar trava</button>`
      : `<button class="app-primary-btn" onclick="claimTrilhaNode()">${ICON('lock')} Assumir bloco</button>`
  }
      <div class="tr-insp-tools">
        <button type="button" class="tr-insp-tool" onclick="openNodeModal('${node.id}')">${ICON('pencil')} Editar</button>
        <button type="button" class="tr-insp-tool" onclick="copyTrilhaNodePackage('${node.id}')">${ICON('copy')} Pacote IA</button>
        <button type="button" class="icon-btn danger tr-insp-del" onclick="deleteSelectedTrilhaNode()" title="Excluir bloco" aria-label="Excluir bloco">${ICON('trash')}</button>
      </div>
    </div>
    <div class="tr-insp-hint">${ICON('info')}<span>Briefing, critérios, resultado e anexos ficam em Editar.</span></div>
  </div>`;
};

const closeTrilhaInspector = () => {
  selectedTrilhaNodeId = null;
  selectedTrilhaStickyId = null;
  trilhaRailTab = 'attention';
  renderTrilhaMap();
  renderTrilhaRail();
};

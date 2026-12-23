// ════ Trilhas — painel lateral: atenção, atividade e bloco ════
// Uma única coluna à direita, sempre visível: o que pede olhar vem primeiro.

let trilhaRailTab = 'attention';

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
  'signal.created': (e) => `Sinal aberto${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}: ${e.detail || ''}`,
  'signal.resolved': (e) => `Sinal resolvido${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}: ${e.detail || ''}`,
  'signal.reopened': (e) => `Sinal reaberto${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}`,
  'ref.added': (e) => `Anexado${e.nodeTitle ? `: ${e.nodeTitle}` : ''}${e.detail ? ` (${e.detail})` : ''}`,
  'ref.removed': (e) => `Desanexado${e.nodeTitle ? `: ${e.nodeTitle}` : ''}`,
  'macro.run': (e) => `Macro ${e.nodeTitle || ''}: ${e.detail || ''}`,
  'layout.applied': (e) => `Blocos organizados (${e.detail || ''})`,
};

const setTrilhaRailTab = (tab) => {
  trilhaRailTab = tab;
  renderTrilhaRail();
};

const renderTrilhaRailTabs = () => {
  const count = currentTrilhaDetail.attention.length;
  const hasNode = !!selectedTrilhaNodeId;
  const tab = (key, label, extra = '') =>
    `<button type="button" class="${trilhaRailTab === key ? 'on' : ''}" onclick="setTrilhaRailTab('${key}')">${label}${extra}</button>`;
  $('trilha-rail-tabs').innerHTML =
    tab('attention', 'Atenção', count ? `<span class="tr-tab-count">${count}</span>` : '') +
    (hasNode ? tab('node', 'Bloco') : '') +
    tab('memory', 'Memória') +
    tab('activity', 'Atividade');
};

const renderTrilhaRail = () => {
  if (!currentTrilhaDetail) return;
  if (trilhaRailTab === 'node' && !selectedTrilhaNodeId) trilhaRailTab = 'attention';
  renderTrilhaRailTabs();
  renderTrilhaArsenal(); // o Arsenal acompanha o bloco selecionado
  const body = $('trilha-rail-body');
  if (trilhaRailTab === 'activity') {
    body.innerHTML = '<div id="trilha-activity-list"><div class="tr-inspector-empty">Carregando</div></div>';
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
  const resolve = item.signalId
    ? `<button type="button" class="icon-btn" onclick="event.stopPropagation();resolveTrilhaSignal('${item.signalId}','${item.kind}')" title="Resolver">${ICON('check')}</button>`
    : '';
  return `<div class="tr-att-item k-${item.kind}" ${item.nodeId ? `onclick="focusTrilhaNode('${item.nodeId}')"` : ''}>
    <span class="tr-att-ico">${ICON(TR_ATT_ICON[item.kind])}</span>
    <div class="tr-att-main">
      <div class="tr-att-text">${escHtml(item.text)}</div>
      <div class="tr-att-meta">${meta}</div>
    </div>${resolve}
  </div>`;
};

const renderTrilhaAttention = (body) => {
  const items = currentTrilhaDetail.attention;
  body.innerHTML = `${trilhaSignalForm()}
    <div class="tr-att-list">${items.length
      ? items.map(trilhaAttentionItem).join('')
      : `<div class="tr-att-empty">${ICON('check-circle')}<span>Nada pede sua atenção agora.</span></div>`}
    </div>`;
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

const trMemCard = (icon, title, actionKind, markdown, emptyHint) => {
  const has = !!markdown.trim();
  return `<section class="tr-mem-card">
    <div class="tr-mem-head">
      <div class="tr-mem-title">${ICON(icon)}<span>${title}</span></div>
      <button type="button" class="ghost-btn"
        onclick="openTrilhaDoc('${actionKind}')">${ICON('pencil')} Editar</button>
    </div>
    ${
    has
      ? `<div class="tr-mem-preview note-prose">${renderMarkdown(markdown)}</div>`
      : `<div class="tr-inspector-empty">${emptyHint}</div>`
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
    <section class="tr-mem-card">
      <div class="tr-mem-head">
        <div class="tr-mem-title">${ICON('notebook')}<span>Memória viva</span></div>
        <button type="button" class="ghost-btn"
          onclick="openTrilhaDoc('memory')">${ICON('pencil')} Editar</button>
      </div>
      <div class="tr-mem-meta">${meta}</div>
      ${
    m.markdown.trim()
      ? `<div class="tr-mem-preview note-prose">${renderMarkdown(m.markdown)}</div>`
      : `<div class="tr-inspector-empty">Documento vivo da trilha — a IA lê no contexto e revisa ao concluir blocos. Escreva o estado atual, decisões, aprendizados e próximos passos.</div>`
  }
    </section>
    ${
    trMemCard(
      'flag',
      'Briefing',
      'context',
      ctx,
      'Contexto estável da trilha (restrições, decisões, links). Também vai no pacote de contexto.',
    )
  }
  </div>`;
};

// ── Atividade ──

const loadTrilhaActivity = async () => {
  if (!currentTrilhaDetail || trilhaRailTab !== 'activity') return;
  const list = $('trilha-activity-list');
  try {
    const res = await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}/events?limit=60`);
    if (!res.ok) throw new Error(await res.text());
    const events = await res.json();
    if (trilhaRailTab !== 'activity' || !list) return;
    list.innerHTML = events.length
      ? events.map((e) => {
        const text = (TR_EVENT_TEXT[e.type] || (() => e.type))(e);
        return `<div class="tr-activity-item">
          <span class="tr-activity-time">${escHtml(trilhaTime(e.createdAt))}</span>
          <span>${escHtml(text)}${e.by ? ` <span class="tr-activity-by">${escHtml(e.by)}</span>` : ''}</span>
        </div>`;
      }).join('')
      : '<div class="tr-inspector-empty">Nenhum evento ainda.</div>';
  } catch {
    if (trilhaRailTab === 'activity' && list) {
      list.innerHTML = '<div class="tr-inspector-empty">Falha ao carregar.</div>';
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
  const stale = node.claimedBy ? trilhaStaleText(node) : '';
  body.innerHTML = `<div class="tr-insp">
    <div class="tr-insp-top">
      <button class="tr-inspector-close icon-btn" onclick="closeTrilhaInspector()" title="Fechar">${ICON('x')}</button>
    </div>
    <div class="tr-inspector-title" ondblclick="openNodeModal('${node.id}')" title="Duplo clique para editar">${escHtml(node.title)}</div>
    ${node.claimedBy
      ? `<div class="tr-insp-sub">
          <span class="tr-insp-claim${stale ? ' stale' : ''}">${ICON('lock')}<span>${escHtml(node.claimedBy)}</span>${stale ? `<span>sem sinal ${stale}</span>` : ''}</span>
        </div>`
      : ''}
    <div class="seg tr-inspector-row">
      ${['todo', 'doing', 'done', 'blocked'].map((s) =>
        `<button class="tr-status-btn${node.status === s ? ' on' : ''}" onclick="setTrilhaNodeStatus('${node.id}','${s}')">${escHtml(TR_NODE_STATUS_LABEL[s])}</button>`
      ).join('')}
    </div>
    ${node.status === 'blocked' && node.blockedReason
      ? `<div class="tr-inspector-blocked">${ICON('alert-triangle')}<span><b>Bloqueio:</b> ${escHtml(node.blockedReason)}</span></div>`
      : ''}
    <div class="tr-inspector-actions">
      ${node.claimedBy
        ? `<button class="app-secondary-btn danger" onclick="releaseTrilhaNode()">${ICON('unlink')} Liberar trava</button>`
        : `<button class="app-primary-btn" onclick="claimTrilhaNode()">${ICON('lock')} Assumir bloco</button>`}
      <div class="tr-insp-tools">
        <button class="ghost-btn" onclick="openNodeModal('${node.id}')">${ICON('pencil')} Editar</button>
        <button class="ghost-btn" onclick="copyTrilhaNodePackage('${node.id}')">${ICON('copy')} Pacote para IA</button>
        <button class="icon-btn danger" onclick="deleteSelectedTrilhaNode()" title="Excluir bloco">${ICON('trash')}</button>
      </div>
    </div>
  </div>`;
};

const closeTrilhaInspector = () => {
  selectedTrilhaNodeId = null;
  selectedTrilhaStickyId = null;
  trilhaRailTab = 'attention';
  renderTrilhaMap();
  renderTrilhaRail();
};

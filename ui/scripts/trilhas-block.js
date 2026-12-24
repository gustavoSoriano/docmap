// ════ Trilhas — editor vivo do bloco (aba Bloco do painel) ════
// A ficha que era modal de tela cheia agora vive no painel: título, estado,
// responsável, briefing markdown, critérios, entrega e ligações, tudo inline.
// Campos de texto entram num rascunho local (barra Salvar/Descartar);
// ações discretas (status, critérios, dependências) persistem na hora.

let trBlockDraft = null; // { nodeId, values, dirty }
let trBlockEditing = null; // 'details' | 'result' | null

const trBlockNodeValues = (node) => ({
  title: node.title || '',
  details: node.details || '',
  result: node.result || '',
  group: node.group || '',
  blockedReason: node.blockedReason || '',
  assigneeKind: node.assignee?.kind === 'human' ? 'human' : 'ai',
  assigneeLabel: node.assignee?.label ||
    (node.assignee?.kind === 'human' ? 'Você' : 'IA'),
});

const trBlockValues = (node) =>
  trBlockDraft?.nodeId === node.id
    ? trBlockDraft.values
    : trBlockNodeValues(node);

const trBlockReset = () => {
  trBlockDraft = null;
  trBlockEditing = null;
};

// Sair de um bloco com rascunho sujo pede confirmação (padrão de descarte).
const trBlockCanLeave = async () => {
  if (!trBlockDraft?.dirty) {
    trBlockReset();
    return true;
  }
  const ok = await confirmDialog(
    'Descartar as alterações não salvas deste bloco?',
    { okLabel: 'Descartar', danger: true },
  );
  if (!ok) return false;
  trBlockReset();
  return true;
};

const trBlockDiscard = async (force) => {
  if (!trBlockDraft?.dirty) {
    trBlockReset();
    if (currentTrilhaDetail && selectedTrilhaNodeId) renderTrilhaRail();
    return true;
  }
  if (!force) {
    const ok = await confirmDialog(
      'Descartar as alterações não salvas deste bloco?',
      { okLabel: 'Descartar', danger: true },
    );
    if (!ok) return false;
  }
  trBlockReset();
  if (currentTrilhaDetail && selectedTrilhaNodeId) renderTrilhaRail();
  return true;
};

const trBlockInput = (field, value) => {
  const node = trilhaNodeById(selectedTrilhaNodeId);
  if (!node) return;
  if (!trBlockDraft || trBlockDraft.nodeId !== node.id) {
    trBlockDraft = { nodeId: node.id, values: trBlockNodeValues(node), dirty: false };
  }
  trBlockDraft.values[field] = value;
  trBlockDraft.dirty = true;
  const bar = $('tr-blk-draftbar');
  if (bar) bar.hidden = false;
};

const trBlockSetAssigneeKind = (kind) => {
  const node = trilhaNodeById(selectedTrilhaNodeId);
  if (!node) return;
  trBlockInput('assigneeKind', kind === 'human' ? 'human' : 'ai');
  document.querySelectorAll('.tr-blk-kind button').forEach((b) => {
    b.classList.toggle('on', b.dataset.kind === kind);
  });
};

const saveTrilhaBlockDraft = async () => {
  if (!currentTrilhaDetail || !selectedTrilhaNodeId) return;
  const node = trilhaNodeById(selectedTrilhaNodeId);
  if (!node || !trBlockDraft?.dirty) return;
  const v = trBlockDraft.values;
  const title = (v.title || '').trim();
  if (!title) {
    toast('O bloco precisa de um título');
    document.querySelector('.tr-blk-title')?.focus();
    return;
  }
  const assigneeKind = v.assigneeKind === 'human' ? 'human' : 'ai';
  const patch = {
    title,
    details: v.details || '',
    result: v.result || '',
    group: (v.group || '').trim(),
    blockedReason: (v.blockedReason || '').trim(),
    status: node.status,
    doneCriteria: node.doneCriteria || [],
    assignee: {
      kind: assigneeKind,
      label: (v.assigneeLabel || '').trim() ||
        (assigneeKind === 'ai' ? 'IA' : 'Você'),
    },
  };
  const ok = await trPutNode(node.id, patch);
  if (!ok) return;
  trBlockReset();
  await refreshCurrentTrilha();
  toast('Bloco salvo');
};

const trBlockStartEdit = (which) => {
  if (!trilhaNodeById(selectedTrilhaNodeId)) return;
  trBlockEditing = which === 'result' ? 'result' : 'details';
  renderTrilhaRail();
  setTimeout(() => {
    const ta = document.querySelector(
      trBlockEditing === 'result' ? '#tr-blk-result' : '#tr-blk-details',
    );
    ta?.focus();
  }, 40);
};

const trBlockStopEdit = () => {
  trBlockEditing = null;
  renderTrilhaRail();
};

const trBlockEditorKey = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveTrilhaBlockDraft();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    trBlockStopEdit();
  }
};

// ── Critérios: add, rename inline, toggle/remove pelas ações de nodes ──

const trBlockCriterionKey = async (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const input = e.target;
  const text = input.value.trim();
  if (!text || !selectedTrilhaNodeId) return;
  if (await addTrilhaCriterion(selectedTrilhaNodeId, text)) {
    setTimeout(() => $('tr-blk-criterion')?.focus(), 60);
  }
};

const trBlockRenameCriterion = (criterionId, label) => {
  if (!label || label.querySelector('input')) return;
  const original = label.textContent;
  label.innerHTML = `<input class="tr-blk-check-edit" type="text" maxlength="300" value="${
    escHtml(original)
  }">`;
  const input = label.querySelector('input');
  input.focus();
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    const next = input.value.trim();
    if (save && next && next !== original) {
      await renameTrilhaCriterion(selectedTrilhaNodeId, criterionId, next);
    } else {
      label.textContent = original;
    }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('blur', () => finish(true));
};

const trBlockAddDep = (select) => {
  const fromId = select.value;
  if (fromId && selectedTrilhaNodeId) {
    addTrilhaNodeDep(selectedTrilhaNodeId, fromId);
  }
};

// ── Quem entregou: último evento node.result deste bloco (cache da atividade) ──

const trilhaNodeDeliveredBy = (nodeId) => {
  const list = trilhaEventsCache;
  if (!list) {
    ensureTrilhaEvents();
    return null;
  }
  const hits = list
    .filter((e) => e.type === 'node.result' && e.nodeId === nodeId && e.by)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return hits[0] || null;
};

// ── Render do editor ──

const trBlockEmpty = () => `<div class="tr-blk-empty">
    <span class="tr-blk-empty-ico">${ICON('layers')}</span>
    <div class="tr-blk-empty-title">Nenhum bloco em foco</div>
    <div class="tr-blk-empty-hint">Clique em um bloco no mapa para
      trabalhar nele aqui — briefing, critérios e entrega, tudo neste
      painel. Duplo clique no fundo do mapa cria um bloco novo.</div>
    <button type="button" class="app-secondary-btn"
      onclick="createTrilhaNodeBlank()">${ICON('plus')} Novo bloco</button>
  </div>`;

const trBlockChecklist = (node) => {
  const list = node.doneCriteria || [];
  const done = list.filter((c) => c.done).length;
  const rows = list.map((c) => `<li class="tr-blk-check${c.done ? ' done' : ''}">
      <button type="button" class="tr-check" aria-pressed="${c.done}"
        title="${c.done ? 'Desmarcar' : 'Marcar como pronto'}"
        onclick="toggleTrilhaCriterion('${node.id}','${c.id}')">${
    ICON('check')
  }</button>
      <span class="tr-check-label" title="Duplo clique para editar"
        ondblclick="trBlockRenameCriterion('${c.id}', this)">${
    escHtml(c.text)
  }</span>
      <button type="button" class="tr-blk-check-x" title="Remover critério"
        aria-label="Remover critério"
        onclick="removeTrilhaCriterion('${node.id}','${c.id}')">${
    ICON('x')
  }</button>
    </li>`).join('');
  return `<div class="tr-blk-sec-head">
      <span class="tr-blk-label">Pronto quando</span>
      ${list.length ? `<span class="tr-blk-count">${done}/${list.length}</span>` : ''}
    </div>
    ${list.length ? `<ul class="tr-blk-checks">${rows}</ul>` : ''}
    <div class="tr-blk-check-add">
      <span class="tr-blk-check-plus">${ICON('plus')}</span>
      <input id="tr-blk-criterion" type="text" maxlength="300"
        placeholder="Adicionar critério… (Enter)" autocomplete="off"
        onkeydown="trBlockCriterionKey(event)">
    </div>`;
};

const trBlockMdField = (node, field, editing, opts) => {
  const value = trBlockValues(node)[field] || '';
  const editingNow = trBlockEditing === editing;
  const has = !!value.trim();
  if (editingNow) {
    return `<textarea class="tr-blk-editor" id="${opts.id}" rows="${opts.rows}"
      placeholder="${opts.placeholder}"
      oninput="trBlockInput('${field}', this.value)"
      onkeydown="trBlockEditorKey(event)">${escHtml(value)}</textarea>`;
  }
  return `<div class="tr-blk-md note-prose${has ? '' : ' is-empty'}"
      onclick="trBlockStartEdit('${editing}')">${
    has ? renderMarkdown(value) : `<span class="tr-blk-md-hint">${opts.hint}</span>`
  }</div>`;
};

const trBlockDeps = (node) => {
  const incoming = trilhaIncoming(node.id);
  const deps = incoming.map((edge) => ({ edge, from: trilhaNodeById(edge.fromNodeId) }))
    .filter((d) => d.from);
  const candidates = currentTrilhaDetail.nodes.filter((n) =>
    n.id !== node.id && !incoming.some((e) => e.fromNodeId === n.id)
  );
  return `<div class="tr-blk-rel-row">
      <span class="tr-blk-sub">Depende de</span>
      <div class="tr-blk-chips">
        ${deps.length
    ? deps.map(({ edge, from }) => `<span class="tr-chip tr-chip-dep">
            <button type="button" class="tr-chip-main"
              onclick="focusTrilhaNode('${from.id}')"
              title="Ir para este bloco">${escHtml(from.title)}</button>
            <button type="button" class="tr-chip-x" title="Remover dependência"
              aria-label="Remover dependência"
              onclick="removeTrilhaEdge('${edge.id}')">${ICON('x')}</button>
          </span>`).join('')
    : '<span class="tr-blk-none">Nenhuma</span>'}
      </div>
      ${candidates.length
    ? `<select class="tr-blk-adddep" aria-label="Adicionar dependência"
          onchange="trBlockAddDep(this)">
          <option value="">+ Adicionar dependência…</option>
          ${candidates.map((n) =>
      `<option value="${n.id}">${escHtml(n.title)}</option>`).join('')}
        </select>`
    : ''}
    </div>`;
};

const trBlockRefs = (node) => {
  const refs = trilhaNodeRefs(node.id);
  return `<div class="tr-blk-rel-row">
    <span class="tr-blk-sub">Anexos</span>
    <div class="tr-blk-chips">
      ${refs.length
    ? refs.map((r) => `<button type="button" class="tr-chip tr-chip-ref${r.missing ? ' missing' : ''}"
          onclick="openTrilhaArtifact('${r.kind}','${r.targetId}')"
          title="${escHtml(r.title)}">${ICON(TR_REF_ICON[r.kind] || 'link')}<span>${escHtml(r.title)}</span></button>`).join('')
    : '<span class="tr-blk-none">Nenhum</span>'}
    </div>
    <button type="button" class="tr-linkbtn" onclick="trBlockFocusArsenal()">${ICON('plus')} Anexar do Arsenal</button>
  </div>`;
};

const trBlockClaim = (node) => {
  const stale = node.claimedBy ? trilhaStaleText(node) : '';
  if (!node.claimedBy) {
    return `<div class="tr-blk-claim-row">
      <button type="button" class="tr-linkbtn" onclick="claimTrilhaNode()">${ICON('lock')} Assumir este bloco</button>
    </div>`;
  }
  const beat = node.lastHeartbeatAt || node.claimedAt;
  const mine = node.claimedBy === TR_HUMAN_NAME;
  return `<div class="tr-blk-claim${stale ? ' stale' : ''}">
      ${trClaimPill(node.claimedBy, stale)}
      <span class="tr-blk-claim-hint">${stale
    ? `sem sinal ${stale}`
    : beat ? `sinal ${trilhaAgo(beat)}` : 'em execução'}</span>
      <div class="tr-blk-claim-actions">
        ${stale
    ? `<button type="button" class="tr-linkbtn" onclick="claimTrilhaNode()">${ICON('lock')} ${mine ? 'Renovar' : 'Assumir'}</button>`
    : ''}
        <button type="button" class="tr-linkbtn danger" onclick="releaseTrilhaNode()">${ICON('unlink')} Liberar</button>
      </div>
    </div>`;
};

const trBlockFooter = (node) => {
  const dirty = trBlockDraft?.nodeId === node.id && trBlockDraft.dirty;
  return `<div class="tr-blk-draftbar" id="tr-blk-draftbar"${dirty ? '' : ' hidden'}>
      <span class="tr-blk-draft-msg">${ICON('info')} Alterações não salvas</span>
      <div class="tr-blk-draft-actions">
        <button type="button" class="ghost-btn" onclick="trBlockDiscard()">Descartar</button>
        <button type="button" class="tool-btn primary" onclick="saveTrilhaBlockDraft()">${ICON('check')} Salvar</button>
      </div>
    </div>`;
};

const renderTrilhaBlockEditor = (body) => {
  const node = trilhaNodeById(selectedTrilhaNodeId);
  if (!node) return void (body.innerHTML = trBlockEmpty());
  const v = trBlockValues(node);
  const isAi = v.assigneeKind !== 'human';
  const stale = node.claimedBy ? trilhaStaleText(node) : '';
  const delivered = node.result?.trim() ? trilhaNodeDeliveredBy(node.id) : null;
  const groupList = [...new Set(currentTrilhaDetail.nodes.map((n) => n.group).filter(Boolean))];

  body.innerHTML = `<div class="tr-blk" data-node-id="${node.id}">
    <header class="tr-blk-head">
      <input class="tr-blk-title" id="tr-blk-title" type="text" maxlength="140"
        value="${escHtml(v.title)}" placeholder="Título do bloco"
        aria-label="Título do bloco" autocomplete="off" spellcheck="false"
        oninput="trBlockInput('title', this.value)"
        onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}">
      <div class="tr-blk-tools">
        <button type="button" class="icon-btn" title="Copiar ID do bloco"
          onclick="copyTrilhaNodeId('${node.id}')" data-icon="copy"></button>
        <button type="button" class="icon-btn" title="Copiar pacote para a IA"
          onclick="copyTrilhaNodePackage('${node.id}')" data-icon="sparkles"></button>
        <button type="button" class="icon-btn danger" title="Excluir bloco"
          aria-label="Excluir bloco" onclick="deleteSelectedTrilhaNode()"
          data-icon="trash"></button>
      </div>
    </header>

    <div class="tr-blk-fields">
      <div class="tr-blk-field">
        <span class="tr-blk-label">Status</span>
        <div class="seg tr-blk-status" role="group" aria-label="Status do bloco">
          ${['todo', 'doing', 'done', 'blocked'].map((s) =>
    `<button type="button" class="${node.status === s ? 'on' : ''} st-${s}"
              onclick="setTrilhaNodeStatus('${node.id}','${s}')"><i
              class="tr-st-dot"></i>${escHtml(TR_NODE_STATUS_LABEL[s])}</button>`).join('')}
        </div>
      </div>
      ${node.status === 'blocked' || v.blockedReason
    ? `<label class="tr-blk-field tr-blk-blocked">
          <span class="tr-blk-label">Motivo do bloqueio</span>
          <input class="tr-blk-input" type="text" maxlength="280"
            value="${escHtml(v.blockedReason)}"
            placeholder="Ex: aguardando acesso ao staging"
            oninput="trBlockInput('blockedReason', this.value)">
        </label>`
    : ''}
      <div class="tr-blk-field">
        <span class="tr-blk-label">Responsável</span>
        <div class="tr-blk-assignee">
          <div class="seg tr-blk-kind" role="group" aria-label="Tipo de responsável">
            <button type="button" data-kind="ai" class="${isAi ? 'on' : ''}"
              onclick="trBlockSetAssigneeKind('ai')">${ICON('bot')} IA</button>
            <button type="button" data-kind="human" class="${!isAi ? 'on' : ''}"
              onclick="trBlockSetAssigneeKind('human')">${ICON('user')} Humano</button>
          </div>
          <input class="tr-blk-input tr-blk-assignee-input" type="text" maxlength="60"
            value="${escHtml(v.assigneeLabel)}" placeholder="${isAi ? 'Ex: codex, claude' : 'Ex: Você'}"
            aria-label="Nome do responsável" autocomplete="off"
            oninput="trBlockInput('assigneeLabel', this.value)">
        </div>
      </div>
      <label class="tr-blk-field">
        <span class="tr-blk-label">Grupo no mapa</span>
        <input class="tr-blk-input" type="text" maxlength="60" list="tr-blk-groups"
          value="${escHtml(v.group)}" placeholder="Ex: nome da frente"
          oninput="trBlockInput('group', this.value)">
        <datalist id="tr-blk-groups">${
    groupList.map((g) => `<option value="${escHtml(g)}"></option>`).join('')
  }</datalist>
      </label>
    </div>

    ${trBlockClaim(node)}

    <section class="tr-blk-sec">
      <div class="tr-blk-sec-head">
        <span class="tr-blk-label">O que fazer</span>
        ${trBlockEditing === 'details'
    ? `<button type="button" class="tr-linkbtn" onclick="trBlockStopEdit()">${ICON('check')} Pronto</button>`
    : `<button type="button" class="tr-linkbtn" onclick="trBlockStartEdit('details')">${ICON('pencil')} Editar</button>`}
      </div>
      ${trBlockMdField(node, 'details', 'details', {
    id: 'tr-blk-details',
    rows: 10,
    placeholder: 'Passos, arquivos, critérios, links (markdown)',
    hint: 'Descreva o caminho das pedras — você e a IA leem este briefing.',
  })}
    </section>

    <section class="tr-blk-sec">
      ${trBlockChecklist(node)}
    </section>

    <section class="tr-blk-sec">
      <div class="tr-blk-sec-head">
        <span class="tr-blk-label">Entrega</span>
        ${delivered ? trByline(delivered.by) : ''}
        ${trBlockEditing === 'result'
    ? `<button type="button" class="tr-linkbtn" onclick="trBlockStopEdit()">${ICON('check')} Pronto</button>`
    : `<button type="button" class="tr-linkbtn" onclick="trBlockStartEdit('result')">${ICON('pencil')} Editar</button>`}
      </div>
      ${trBlockMdField(node, 'result', 'result', {
    id: 'tr-blk-result',
    rows: 7,
    placeholder: 'O que foi feito, evidências, arquivos alterados',
    hint: 'A IA preenche o relatório ao concluir — ou você registra aqui.',
  })}
    </section>

    <section class="tr-blk-sec tr-blk-rel">
      <div class="tr-blk-sec-head"><span class="tr-blk-label">Ligações</span></div>
      ${trBlockDeps(node)}
      ${trBlockRefs(node)}
    </section>

    ${trBlockFooter(node)}
  </div>`;
  hydrateIcons(body);
};

const trBlockFocusArsenal = () => {
  focusTrilhaArsenalSearch();
};

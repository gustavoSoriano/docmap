// ════ Trilhas — cabeçalho: identidade editável, presença e saúde ════
// Tudo no cabeçalho edita inline (título, objetivo, status, tags) — sem
// modal. A presença mostra quem está trabalhando agora e onde; a saúde vem
// pronta do servidor (health + attention): a UI só apresenta.

let trilhaFocus = 'all';
let trilhaCollapsed = new Set();

const TR_FOCUS = [
  ['all', 'Tudo'],
  ['me', 'Precisa de mim'],
  ['blocked', 'Travados'],
  ['active', 'Em andamento'],
];

const trLocal = {
  get: (key, fallback) => {
    try {
      const v = localStorage.getItem(`docmap.trilha.${key}`);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(`docmap.trilha.${key}`, value);
    } catch {
      // sem storage: a preferência só vale na sessão
    }
  },
};

const saveTrilhaCollapsed = () => {
  const id = currentTrilhaDetail?.trilha.id;
  if (id) trLocal.set(`${id}.collapsed`, JSON.stringify([...trilhaCollapsed]));
};

const resetTrilhaViewState = () => {
  trilhaFocus = 'all';
  trilhaRailTab = 'now';
  trilhaArsenalData = null;
  trilhaArsenalSig = '';
  const id = currentTrilhaDetail?.trilha.id;
  try {
    trilhaCollapsed = new Set(JSON.parse(trLocal.get(`${id}.collapsed`, '[]')));
  } catch {
    trilhaCollapsed = new Set();
  }
  applyTrilhaPanels();
};

const applyTrilhaPanels = () => {
  const arsenalOn = trLocal.get('arsenal', '1') === '1';
  const railOn = trLocal.get('rail', '1') === '1';
  const railW = Number(trLocal.get('railW', '352')) || 352;
  $('trilha-arsenal')?.classList.toggle('collapsed', !arsenalOn);
  const rail = $('trilha-rail');
  if (rail) {
    rail.classList.toggle('collapsed', !railOn);
    rail.style.width = `${Math.min(560, Math.max(280, railW))}px`;
  }
  $('trilha-arsenal-btn')?.classList.toggle('on', arsenalOn);
  $('trilha-rail-btn')?.classList.toggle('on', railOn);
};

const toggleTrilhaArsenal = () => {
  trLocal.set('arsenal', trLocal.get('arsenal', '1') === '1' ? '0' : '1');
  applyTrilhaPanels();
};

const toggleTrilhaRail = () => {
  trLocal.set('rail', trLocal.get('rail', '1') === '1' ? '0' : '1');
  applyTrilhaPanels();
};

// ── Foco: esmaece o que não importa agora ──

const trilhaFocusIds = () => {
  if (trilhaFocus === 'all' || !currentTrilhaDetail) return null;
  const { nodes, attention } = currentTrilhaDetail;
  const ids = new Set();
  if (trilhaFocus === 'ref' && trilhaRefFocus) {
    trilhaRefUsage(trilhaRefFocus.kind, trilhaRefFocus.id).nodes
      .forEach((r) => ids.add(r.nodeId));
    return ids;
  }
  const byAttention = (kinds) =>
    attention.filter((a) => a.nodeId && kinds.includes(a.kind))
      .forEach((a) => ids.add(a.nodeId));
  if (trilhaFocus === 'me') {
    byAttention(['blocker', 'question', 'pending']);
    nodes.filter((n) => n.assignee?.kind === 'human' && n.status === 'doing')
      .forEach((n) => ids.add(n.id));
  } else if (trilhaFocus === 'blocked') {
    byAttention(['blocker', 'warning', 'stale']);
    nodes.filter((n) => n.status === 'blocked').forEach((n) => ids.add(n.id));
  } else {
    nodes.filter((n) => n.status === 'doing' || (n.claimedBy && !trilhaStaleText(n)))
      .forEach((n) => ids.add(n.id));
  }
  return ids;
};

const setTrilhaFocus = (focus) => {
  trilhaFocus = focus;
  if (focus !== 'ref') trilhaRefFocus = null;
  renderTrilhaFocus();
  renderTrilhaMap();
};

const renderTrilhaFocus = () => {
  const box = $('trilha-focus');
  if (!box) return;
  const refPill = trilhaFocus === 'ref' && trilhaRefFocus
    ? `<button type="button" class="on tr-focus-ref" onclick="setTrilhaFocus('all')" title="Limpar filtro">Usa: ${escHtml(trilhaRefFocus.title)} ${ICON('x')}</button>`
    : '';
  box.innerHTML = TR_FOCUS.map(([key, label]) =>
    `<button type="button" class="${trilhaFocus === key ? 'on' : ''}" onclick="setTrilhaFocus('${key}')">${label}</button>`
  ).join('') + refPill;
  hydrateIcons(box);
};

// ── Título, status e tags: edição inline no cabeçalho ──

const saveTrilhaFields = async (fields, okMsg) => {
  try {
    const res = await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    if (!res.ok) throw new Error(await res.text());
    currentTrilhaDetail.trilha = await res.json();
    await loadTrilhas();
    if (okMsg) toast(okMsg);
    return true;
  } catch (err) {
    toast(err.message || 'Falha ao salvar');
    return false;
  }
};

const editTrilhaTitle = () => {
  if (!currentTrilhaDetail) return;
  const el = $('trilha-toolbar-title');
  if (!el || el.querySelector('input')) return;
  const original = currentTrilhaDetail.trilha.title || '';
  el.classList.add('editing');
  el.innerHTML = `<input id="trilha-title-input" type="text" maxlength="140"
    value="${escHtml(original)}" aria-label="Título da trilha">`;
  const input = $('trilha-title-input');
  input.focus();
  input.select();
  let done = false;
  const finish = async (save) => {
    if (done) return;
    done = true;
    const next = input.value.trim();
    if (!save || !next || next === original) return renderTrilhaHead();
    if (await saveTrilhaFields({ title: next })) toast('Título atualizado');
    renderTrilhaHead();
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

// Status: o chip abre um menu com os quatro estados.
const toggleTrilhaStatusMenu = (e) => {
  e?.stopPropagation();
  const menu = $('trilha-status-menu');
  if (!menu) return;
  const willOpen = menu.hidden;
  hideTrilhaOverflow();
  menu.hidden = !willOpen;
  if (willOpen) {
    setTimeout(() =>
      document.addEventListener('mousedown', hideTrilhaStatusMenuOnOutside),
    0);
  }
};

const hideTrilhaStatusMenuOnOutside = (e) => {
  if (e.target.closest('#trilha-status-slot')) return;
  hideTrilhaStatusMenu();
};

const hideTrilhaStatusMenu = () => {
  const menu = $('trilha-status-menu');
  if (menu) menu.hidden = true;
  document.removeEventListener('mousedown', hideTrilhaStatusMenuOnOutside);
};

const setTrilhaStatus = async (status) => {
  hideTrilhaStatusMenu();
  if (!currentTrilhaDetail || currentTrilhaDetail.trilha.status === status) {
    return;
  }
  if (await saveTrilhaFields({ status })) renderTrilhaHead();
};

const renderTrilhaStatusSlot = () => {
  const slot = $('trilha-status-slot');
  if (!slot || !currentTrilhaDetail) return;
  const { status } = currentTrilhaDetail.trilha;
  slot.innerHTML = `<button type="button" id="trilha-status-chip"
      class="status ${TR_STATUS_CLS[status] || ''}" onclick="toggleTrilhaStatusMenu(event)"
      title="Mudar o status da trilha" aria-haspopup="true">
      ${escHtml(TR_STATUS_LABEL[status] || status)}</button>
    <span id="trilha-status-menu" hidden>${
    Object.keys(TR_STATUS_LABEL).map((s) =>
      `<button type="button" class="tr-status-opt${s === status ? ' on' : ''}"
        onclick="setTrilhaStatus('${s}')"><span class="status ${
        TR_STATUS_CLS[s] || ''
      }">${escHtml(TR_STATUS_LABEL[s])}</span>${
        s === status ? ICON('check') : ''
      }</button>`
    ).join('')
  }</span>`;
  hydrateIcons(slot);
};

// Tags: o botão abre a edição inline (componente Tags) no lugar do objetivo.
const editTrilhaTags = () => {
  if (!currentTrilhaDetail) return;
  const box = $('trilha-tags-edit');
  if (!box) return;
  Tags.init($('trilha-tags-input'));
  Tags.set($('trilha-tags-input'), currentTrilhaDetail.trilha.tags || []);
  box.hidden = false;
  $('trilha-objective').style.display = 'none';
  $('trilha-tags-edit .tags-trigger')?.focus();
};

const cancelTrilhaTags = () => {
  $('trilha-tags-edit').hidden = true;
  $('trilha-objective').style.display = '';
};

const saveTrilhaTags = async () => {
  const tags = Tags.value($('trilha-tags-input'));
  cancelTrilhaTags();
  if (await saveTrilhaFields({ tags }, 'Tags atualizadas')) renderTrilhaHead();
};

// ── Menu de mais ações (⋯) ──

const hideTrilhaOverflowOnOutside = (e) => {
  if (e.target.closest('#trilha-overflow-menu')) return;
  if (e.target.closest('#trilha-overflow-btn')) return;
  hideTrilhaOverflow();
};

const hideTrilhaOverflow = () => {
  const menu = $('trilha-overflow-menu');
  if (menu) menu.hidden = true;
  document.removeEventListener('mousedown', hideTrilhaOverflowOnOutside);
};

const toggleTrilhaOverflow = (e) => {
  e?.stopPropagation();
  const menu = $('trilha-overflow-menu');
  if (!menu) return;
  const willOpen = menu.hidden;
  hideTrilhaStatusMenu();
  menu.hidden = !willOpen;
  if (willOpen) {
    setTimeout(() =>
      document.addEventListener('mousedown', hideTrilhaOverflowOnOutside),
    0);
  }
};

// ── Presença: quem está trabalhando agora ──

const renderTrilhaPresence = () => {
  const box = $('trilha-presence');
  if (!box) return;
  const live = trilhaPresence();
  if (!live.length) {
    box.innerHTML = '';
    box.style.display = 'none';
    return;
  }
  box.style.display = '';
  box.innerHTML = live.slice(0, 5).map((p) =>
    `<button type="button" class="tr-presence-btn${p.stale ? ' stale' : ''}"
      onclick="focusTrilhaNode('${p.nodeId}')"
      title="${escHtml(p.name)} — ${p.stale ? 'sem sinal em' : 'trabalhando em'} “${escHtml(p.nodeTitle)}”">
      ${trAvatar(p.name)}</button>`
  ).join('') +
    (live.length > 5
      ? `<span class="tr-presence-more">+${live.length - 5}</span>`
      : '');
};

// ── Saúde ──

const trPlural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const trilhaHealthChips = (health, attention) => {
  const count = (kinds) => attention.filter((a) => kinds.includes(a.kind)).length;
  const blockers = count(['blocker']);
  const waiting = count(['question', 'pending']);
  const warnings = count(['warning']);
  const stale = count(['stale']);
  const chip = (cls, text, action, tip) =>
    `<button type="button" class="tr-hchip" onclick="${action}" title="${escHtml(tip)}"><span class="status ${cls}">${text}</span></button>`;
  const out = [];
  if (blockers) out.push(chip('danger', trPlural(blockers, 'bloqueio', 'bloqueios'), "trilhaChipFocus('blocked')", 'Ver o que está travado'));
  if (waiting) out.push(chip('info', `${waiting} ${waiting === 1 ? 'espera' : 'esperam'} você`, "trilhaChipFocus('me')", 'Perguntas e pendências para você'));
  if (warnings) out.push(chip('warn', trPlural(warnings, 'aviso', 'avisos'), "trilhaChipFocus('blocked')", 'Avisos abertos'));
  if (stale) out.push(chip('warn', `${stale} sem sinal`, "trilhaChipFocus('blocked')", 'Reservas sem heartbeat há mais de 5 min'));
  const pinned = currentTrilhaDetail.refs.filter((r) => !r.nodeId).length;
  if (pinned) out.push(chip('', `${pinned} na trilha`, 'focusTrilhaArsenalSearch()', 'Itens vinculados à trilha inteira (valem para todos os blocos)'));
  if (!out.length && health.total) out.push(`<span class="status ok">Sem pendências</span>`);
  return out;
};

// Estado derivado mínimo caso o servidor seja antigo e não mande health.
const trilhaFallbackHealth = (nodes) => ({
  total: nodes.length,
  done: nodes.filter((n) => n.status === 'done').length,
  readyForAi: 0,
  activeAgents: [],
});

const trilhaChipFocus = (focus) => {
  setTrilhaRailTab('now');
  setTrilhaFocus(focus);
};

const renderTrilhaObjective = () => {
  const obj = $('trilha-objective');
  if (!obj || !currentTrilhaDetail) return;
  const objective = currentTrilhaDetail.trilha.objective || '';
  obj.classList.remove('editing');
  obj.innerHTML = `${ICON('flag')}<span>${escHtml(objective)}</span>${
    ICON('pencil', 'tr-obj-pencil')
  }`;
  obj.title = `Objetivo: ${objective}\nClique para editar`;
};

// Edição inline do objetivo: clique vira input; Enter/blur salva, Esc cancela.
const editTrilhaObjective = () => {
  if (!currentTrilhaDetail) return;
  const obj = $('trilha-objective');
  if (!obj || obj.querySelector('input')) return;
  const original = currentTrilhaDetail.trilha.objective || '';
  obj.classList.add('editing');
  obj.title = 'Enter salva · Esc cancela';
  obj.innerHTML = `${ICON('flag')}<input id="trilha-objective-input"
    type="text" maxlength="500" value="${escHtml(original)}"
    placeholder="O que precisa sair pronto no fim"
    aria-label="Objetivo da trilha">`;
  const input = $('trilha-objective-input');
  input.focus();
  input.select();
  let done = false;
  const restore = () => {
    obj.classList.remove('editing');
    renderTrilhaObjective();
    renderTrilhaOnboard();
  };
  const finish = async (save) => {
    if (done) return;
    done = true;
    const next = input.value.trim();
    if (!save || !next || next === original) return restore();
    await saveTrilhaFields({ objective: next }, 'Objetivo atualizado');
    restore();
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

const renderTrilhaHead = () => {
  const { trilha, nodes, attention } = currentTrilhaDetail;
  const health = currentTrilhaDetail.health || trilhaFallbackHealth(nodes);
  const titleEl = $('trilha-toolbar-title');
  titleEl.classList.remove('editing');
  titleEl.textContent = trilha.title;
  $('trilha-head-tags').innerHTML = renderTrilhaTags(trilha.tags);
  renderTrilhaStatusSlot();
  renderTrilhaObjective();
  const total = Math.max(health.total, 1);
  const ready = health.readyForAi
    ? `<span class="tr-meta-quiet" title="Blocos liberados que nenhum agente assumiu">${trPlural(health.readyForAi, 'pronto para agente', 'prontos para agente')}</span>`
    : '';
  $('trilha-health').innerHTML = `
    <span class="tr-meta-progress" title="${health.done} de ${health.total} blocos prontos">
      <progress value="${health.done}" max="${total}"></progress>
      <span>${health.done}/${health.total}</span>
    </span>
    ${trilhaHealthChips(health, attention).join('')}
    ${ready}`;
  renderTrilhaPresence();
  renderTrilhaFocus();
  applyTrilhaPanels();
};

// ── Mapa vazio: ponto de partida guiado ──

const renderTrilhaOnboard = () => {
  const box = $('trilha-onboard');
  if (!box || !currentTrilhaDetail) return;
  const { nodes, stickies, trilha } = currentTrilhaDetail;
  const empty = !nodes.length && !stickies.length;
  box.hidden = !empty;
  if (!empty) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = `
    <div class="tr-onboard-card">
      <span class="tr-onboard-mark">${ICON('flag')}</span>
      <div class="tr-onboard-title">Comece pelo objetivo</div>
      <div class="tr-onboard-obj">${escHtml(trilha.objective)}</div>
      <div class="tr-onboard-steps">
        <button type="button" class="tr-onboard-step" onclick="createTrilhaNodeBlank()">${ICON('plus')}<span><b>Quebre em blocos</b>Cada bloco é uma entrega com critérios de pronto. Duplo clique no mapa também cria.</span></button>
        <button type="button" class="tr-onboard-step" onclick="focusTrilhaArsenalSearch()">${ICON('shield')}<span><b>Dê contexto</b>Fixe guardrails, skills e macros do Arsenal.</span></button>
        <button type="button" class="tr-onboard-step" onclick="copyTrilhaPrompt()">${ICON('sparkles')}<span><b>Chame a IA</b>Copie o prompt e ela monta e executa a trilha aqui.</span></button>
      </div>
    </div>`;
  hydrateIcons(box);
};

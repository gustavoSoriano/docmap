// ════ Trilhas — ações de bloco, critérios, deps e organização ════
// Toda persistência de bloco mora aqui. A UI chama estas funções: o editor
// vivo (trilhas-block.js) lê/escreve por elas. Sem modal de ficha.

const deleteTrilhaSticky = async (id) => {
  if (!currentTrilhaDetail || !id) return;
  const s = trilhaStickyById(id);
  const ok = await confirmDialog(
    `Excluir o sticker "${(s?.text || '').slice(0, 60)}"?`,
    { danger: true, okLabel: 'Excluir' },
  );
  if (!ok) return;
  const res = await fetch(
    `/trilhas/${currentTrilhaDetail.trilha.id}/stickies/${id}`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    toast('Falha ao excluir sticker');
    return;
  }
  if (selectedTrilhaStickyId === id) selectedTrilhaStickyId = null;
  await refreshCurrentTrilha();
  toast('Sticker excluído');
};

// ── Persistência base do bloco (conflito otimista tratado aqui) ──

const trPutNode = async (nodeId, patch) => {
  if (!currentTrilhaDetail) return false;
  const node = trilhaNodeById(nodeId);
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/nodes/${nodeId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trilhaBody({
          ...patch,
          ...(node ? { expectedUpdatedAt: node.updatedAt } : {}),
        })),
      },
    );
    if (res.status === 409) {
      toast(`${await res.text()} — recarregando`);
      await refreshCurrentTrilha();
      return false;
    }
    if (!res.ok) throw new Error(await res.text());
    return true;
  } catch (err) {
    toast(err.message || 'Falha ao salvar bloco');
    return false;
  }
};

// ── Critérios de pronto: checklist real [{ id, text, done }] ──

const toggleTrilhaCriterion = async (nodeId, criterionId) => {
  const node = trilhaNodeById(nodeId);
  if (!node) return;
  const list = (node.doneCriteria || []).map((c) =>
    c.id === criterionId ? { ...c, done: !c.done } : c
  );
  if (await trPutNode(nodeId, { doneCriteria: list })) {
    await refreshCurrentTrilha();
  }
};

const addTrilhaCriterion = async (nodeId, text) => {
  const node = trilhaNodeById(nodeId);
  const clean = String(text || '').trim();
  if (!node || !clean) return false;
  const list = [...(node.doneCriteria || []), { text: clean, done: false }];
  if (!(await trPutNode(nodeId, { doneCriteria: list }))) return false;
  await refreshCurrentTrilha();
  return true;
};

const removeTrilhaCriterion = async (nodeId, criterionId) => {
  const node = trilhaNodeById(nodeId);
  if (!node) return;
  const list = (node.doneCriteria || []).filter((c) => c.id !== criterionId);
  if (await trPutNode(nodeId, { doneCriteria: list })) {
    await refreshCurrentTrilha();
  }
};

const renameTrilhaCriterion = async (nodeId, criterionId, text) => {
  const node = trilhaNodeById(nodeId);
  const clean = String(text || '').trim();
  if (!node || !clean) return;
  const current = (node.doneCriteria || []).find((c) => c.id === criterionId);
  if (!current || current.text === clean) return;
  const list = (node.doneCriteria || []).map((c) =>
    c.id === criterionId ? { ...c, text: clean } : c
  );
  if (await trPutNode(nodeId, { doneCriteria: list })) {
    await refreshCurrentTrilha();
  }
};

// ── Status, claim e liberação de trava ──

const setTrilhaNodeStatus = async (nodeId, status) => {
  const node = trilhaNodeById(nodeId);
  // Concluir exige relatório: a regra é do servidor, aqui só evita o erro.
  if (status === 'done' && node && !(node.result || '').trim()) {
    toast('Para concluir, o bloco precisa de um relatório de entrega');
    return;
  }
  if (await trPutNode(nodeId, { status })) await refreshCurrentTrilha();
};

const claimTrilhaNode = async () => {
  if (!selectedTrilhaNodeId || !currentTrilhaDetail) return;
  const node = trilhaNodeById(selectedTrilhaNodeId);
  const stale = trilhaStaleText(node);
  let force = false;
  if (stale) {
    const mine = node.claimedBy === TR_HUMAN_NAME;
    const ok = await confirmDialog(
      mine
        ? `Sem sinal ${stale} — renovar sua reserva neste bloco?`
        : `Sem sinal ${stale} — o dono pode ter morrido. Assumir mesmo assim?`,
      { okLabel: mine ? 'Renovar' : 'Assumir' },
    );
    if (!ok) return;
    force = !mine;
  }
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/nodes/${node.id}/claim`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ by: TR_HUMAN_NAME, ...(force ? { force: true } : {}) }),
      },
    );
    if (res.status === 409) {
      toast(await res.text());
      await refreshCurrentTrilha();
      return;
    }
    if (!res.ok) throw new Error(await res.text());
    toast(`Bloco assumido como ${TR_HUMAN_NAME}`);
    await refreshCurrentTrilha();
  } catch (err) {
    toast(err.message || 'Falha ao assumir');
  }
};

const releaseTrilhaNode = async () => {
  if (!selectedTrilhaNodeId || !currentTrilhaDetail) return;
  const ok = await confirmDialog(
    'Liberar a trava? Use quando o dono travou ou morreu.',
    { okLabel: 'Liberar' },
  );
  if (!ok) return;
  const res = await fetch(
    `/trilhas/${currentTrilhaDetail.trilha.id}/nodes/${selectedTrilhaNodeId}/release`,
    { method: 'POST' },
  );
  if (!res.ok) {
    toast('Falha ao liberar');
    return;
  }
  toast('Trava liberada');
  await refreshCurrentTrilha();
};

// ── Setas: remover e adicionar dependência ──

const removeTrilhaEdge = async (edgeId) => {
  if (!currentTrilhaDetail) return;
  const res = await fetch(
    `/trilhas/${currentTrilhaDetail.trilha.id}/edges/${edgeId}`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    toast('Falha ao remover seta');
    return;
  }
  await refreshCurrentTrilha();
};

const addTrilhaNodeDep = async (nodeId, fromNodeId) => {
  if (!currentTrilhaDetail || !nodeId || !fromNodeId || nodeId === fromNodeId) {
    return;
  }
  try {
    const res = await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}/edges`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fromNodeId, toNodeId: nodeId }),
    });
    if (res.status === 409) {
      toast('Essa dependência formaria um ciclo');
      return;
    }
    if (!res.ok) throw new Error(await res.text());
    await refreshCurrentTrilha();
  } catch (err) {
    toast(err.message || 'Falha ao criar seta');
  }
};

// ── Criar bloco: botão (centro da vista) ou duplo clique (ponto) ──

const trNodeCoordsFromEvent = (e) => {
  const canvas = $('trilha-canvas');
  if (!canvas) return null;
  const r = canvas.getBoundingClientRect();
  const x = Math.max(8, Math.round((e.clientX - r.left) / trilhaZoom - TR_NODE_W / 2));
  const y = Math.max(8, Math.round((e.clientY - r.top) / trilhaZoom - 54));
  return { x, y };
};

const trNodeCenterPosition = () => {
  const wrap = $('trilha-map-wrap');
  if (!wrap) return null;
  const x = Math.round((wrap.scrollLeft + wrap.clientWidth / 2) / trilhaZoom - TR_NODE_W / 2);
  const y = Math.round((wrap.scrollTop + wrap.clientHeight / 2) / trilhaZoom - 54);
  return { x: Math.max(8, x), y: Math.max(8, y) };
};

// Próxima vaga livre em volta do ponto: sem isso, "Novo bloco" sempre
// nascia exatamente em cima do anterior (mesmo centro da vista).
const trNodeFreePosition = (base) => {
  const w = TR_NODE_W;
  const h = TR_NODE_H_EST;
  const gap = 24;
  const rects = currentTrilhaDetail.nodes
    .filter((n) => !trilhaIsHidden(n))
    .map((n) => trilhaRectOf(n))
    .concat(currentTrilhaDetail.stickies.map((s) => ({
      x: s.position.x,
      y: s.position.y,
      w: 200,
      h: 140,
    })));
  const collides = (x, y) => rects.some((r) =>
    x < r.x + r.w + gap && x + w + gap > r.x &&
    y < r.y + r.h + gap && y + h + gap > r.y
  );
  if (!collides(base.x, base.y)) return base;
  const stepX = w + gap;
  const stepY = h + gap;
  for (let ring = 1; ring <= 8; ring++) {
    const slots = [];
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        slots.push({ dx, dy, d: dx * dx + dy * dy * 0.8 });
      }
    }
    slots.sort((a, b) => a.d - b.d);
    for (const { dx, dy } of slots) {
      const x = Math.max(8, Math.round(base.x + dx * stepX));
      const y = Math.max(8, Math.round(base.y + dy * stepY));
      if (!collides(x, y)) return { x, y };
    }
  }
  return { x: Math.max(8, base.x + 9 * stepX), y: base.y };
};

const createTrilhaNodeBlank = async (position) => {
  if (!currentTrilhaDetail) return;
  const base = position || trNodeCenterPosition();
  const pos = base ? trNodeFreePosition(base) : null;
  try {
    const res = await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Novo bloco',
        status: 'todo',
        ...(pos ? { position: pos } : {}),
      }),
    });
    if (!res.ok) throw new Error(await res.text());
    const created = await res.json();
    selectedTrilhaNodeId = created.id;
    selectedTrilhaStickyId = null;
    trilhaRailTab = 'node';
    trBlockReset();
    await refreshCurrentTrilha();
    setTimeout(() => {
      const input = document.querySelector('.tr-blk-title');
      input?.focus();
      input?.select();
    }, 80);
  } catch (err) {
    toast(err.message || 'Falha ao criar bloco');
  }
};

const deleteSelectedTrilhaNode = async () => {
  if (!selectedTrilhaNodeId || !currentTrilhaDetail) return;
  const node = trilhaNodeById(selectedTrilhaNodeId);
  const ok = await confirmDialog(`Excluir o bloco "${node?.title || ''}"?`, {
    danger: true,
    okLabel: 'Excluir',
  });
  if (!ok) return;
  const res = await fetch(
    `/trilhas/${currentTrilhaDetail.trilha.id}/nodes/${selectedTrilhaNodeId}`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    toast('Falha ao excluir bloco');
    return;
  }
  selectedTrilhaNodeId = null;
  trBlockReset();
  await refreshCurrentTrilha();
  toast('Bloco excluído');
};

// ── Auto-layout: o botão que faltava para o "Organizar" ──

const organizeTrilha = async () => {
  if (!currentTrilhaDetail) return;
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/layout`,
      { method: 'POST' },
    );
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    await refreshCurrentTrilha();
    requestAnimationFrame(() => trilhaZoomFit());
    toast(
      data.moved != null
        ? `Mapa organizado (${data.moved} ${data.moved === 1 ? 'bloco' : 'blocos'})`
        : 'Mapa organizado',
    );
  } catch (err) {
    toast(err.message || 'Falha ao organizar');
  }
};

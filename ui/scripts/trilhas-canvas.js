// ════ Trilhas — canvas: zoom, pan, arrasto de blocos e stickers ════

// Nível semântico: de longe o cartão vira só status + título (CSS por
// data-level); --z deixa rótulos de grupo legíveis em qualquer zoom.
const trilhaZoomLevel = () =>
  trilhaZoom < 0.55 ? 'far' : trilhaZoom < 0.85 ? 'mid' : 'near';

const trilhaApplyZoom = () => {
  const canvas = $('trilha-canvas');
  if (canvas) {
    canvas.style.zoom = String(trilhaZoom);
    canvas.style.setProperty('--z', String(trilhaZoom));
    canvas.dataset.level = trilhaZoomLevel();
  }
  const label = $('trilha-zoom-label');
  if (label) label.textContent = `${Math.round(trilhaZoom * 100)}%`;
};

// Ancora o zoom num ponto da tela (cursor ou centro): o ponto de dados sob
// o cursor continua sob o cursor depois do zoom.
const trilhaZoomTo = (next, anchorX, anchorY) => {
  const clamped = Math.min(
    TRILHA_ZOOM_MAX,
    Math.max(TRILHA_ZOOM_MIN, Math.round(next * 100) / 100),
  );
  if (clamped === trilhaZoom) return;
  const wrap = $('trilha-map-wrap');
  const prev = trilhaZoom;
  trilhaZoom = clamped;
  if (wrap && anchorX !== undefined && anchorY !== undefined) {
    const dataX = (wrap.scrollLeft + anchorX) / prev;
    const dataY = (wrap.scrollTop + anchorY) / prev;
    trilhaApplyZoom();
    wrap.scrollLeft = dataX * clamped - anchorX;
    wrap.scrollTop = dataY * clamped - anchorY;
  } else {
    trilhaApplyZoom();
  }
};

const trilhaZoomAnchorCenter = () => {
  const wrap = $('trilha-map-wrap');
  if (!wrap) return [];
  const rect = wrap.getBoundingClientRect();
  return [rect.width / 2, rect.height / 2];
};

const trilhaZoomIn = () => {
  const [ax, ay] = trilhaZoomAnchorCenter();
  trilhaZoomTo(trilhaZoom + TRILHA_ZOOM_STEP, ax, ay);
};

const trilhaZoomOut = () => {
  const [ax, ay] = trilhaZoomAnchorCenter();
  trilhaZoomTo(trilhaZoom - TRILHA_ZOOM_STEP, ax, ay);
};

const trilhaZoomReset = () => trilhaZoomTo(1);

const trilhaZoomFit = () => {
  const wrap = $('trilha-map-wrap');
  const b = currentTrilhaDetail ? trilhaContentBounds() : null;
  if (!wrap || !b) {
    trilhaZoomTo(1);
    return;
  }
  const pad = 60;
  const contentW = (b.maxX - b.minX) + pad * 2;
  const contentH = (b.maxY - b.minY) + pad * 2;
  const availW = Math.max(200, wrap.clientWidth - 40);
  const availH = Math.max(200, wrap.clientHeight - 40);
  trilhaZoomTo(Math.min(1.25, availW / contentW, availH / contentH));
  const cx = (b.minX + b.maxX) / 2 * trilhaZoom;
  const cy = (b.minY + b.maxY) / 2 * trilhaZoom;
  wrap.scrollLeft = Math.max(0, cx - wrap.clientWidth / 2);
  wrap.scrollTop = Math.max(0, cy - wrap.clientHeight / 2);
};

// ── Pan: arrastar o fundo move o scroll ──

const bindTrilhaPan = () => {
  const wrap = $('trilha-map-wrap');
  if (!wrap || trilhaPanBound) return;
  trilhaPanBound = true;
  let panning = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (
      e.target.closest('.tr-node') || e.target.closest('.tr-sticky') ||
      e.target.closest('button')
    ) return;
    panning = true;
    trDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startLeft = wrap.scrollLeft;
    startTop = wrap.scrollTop;
    wrap.classList.add('panning');
    try {
      wrap.setPointerCapture(e.pointerId);
    } catch {
      // sem capture: o pan continua funcionando no move
    }
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!panning) return;
    wrap.scrollLeft = startLeft - (e.clientX - startX);
    wrap.scrollTop = startTop - (e.clientY - startY);
  });
  const endPan = () => {
    if (!panning) return;
    panning = false;
    trDragging = false;
    wrap.classList.remove('panning');
  };
  wrap.addEventListener('pointerup', endPan);
  wrap.addEventListener('pointercancel', endPan);
  // Duplo clique no fundo cria um bloco no ponto (fora de cartões, controles e grupos).
  wrap.addEventListener('dblclick', (e) => {
    if (
      e.target.closest(
        '.tr-node, .tr-sticky, .tr-edge, button, input, textarea, select, ' +
        '.tr-group, .tr-group-pill, [data-group-toggle], #trilha-zoom-controls, ' +
        '#trilha-focus, #trilha-onboard',
      )
    ) return;
    createTrilhaNodeBlank(trNodeCoordsFromEvent(e));
  });
  // Ctrl/cmd + scroll = zoom ancorado no cursor (pinch do trackpad incluso).
  wrap.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const rect = wrap.getBoundingClientRect();
    trilhaZoomTo(
      trilhaZoom + (e.deltaY > 0 ? -TRILHA_ZOOM_STEP : TRILHA_ZOOM_STEP),
      e.clientX - rect.left,
      e.clientY - rect.top,
    );
  }, { passive: false });
};

const bindTrilhaMap = () => {
  const nodesEl = $('trilha-nodes');
  $('trilha-groups').querySelectorAll('[data-group-toggle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTrilhaGroup(btn.dataset.groupToggle);
    });
  });
  nodesEl.querySelectorAll('[data-run-macro]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      runTrilhaMacro(
        btn.dataset.runMacro,
        btn.closest('.tr-node')?.dataset.nodeId,
        btn,
      );
    });
  });
  nodesEl.querySelectorAll('[data-copy-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      copyTrilhaNodeId(btn.dataset.copyId);
    });
  });
  nodesEl.querySelectorAll('.tr-node').forEach((el) => {
    let startX = 0;
    let startY = 0;
    let baseX = 0;
    let baseY = 0;
    let dragging = false;
    const id = el.dataset.nodeId;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      trDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const node = trilhaNodeById(id);
      baseX = node.position.x;
      baseY = node.position.y;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      // Delta de tela ÷ zoom = delta em coordenadas de dados.
      const dx = (e.clientX - startX) / trilhaZoom;
      const dy = (e.clientY - startY) / trilhaZoom;
      if (Math.abs(dx) + Math.abs(dy) < 4 / trilhaZoom) return;
      const node = trilhaNodeById(id);
      node.position = {
        x: Math.max(8, Math.round(baseX + dx)),
        y: Math.max(8, Math.round(baseY + dy)),
      };
      el.style.left = `${node.position.x}px`;
      el.style.top = `${node.position.y}px`;
      redrawTrilhaEdges();
      redrawTrilhaGroups();
      el.dataset.moved = '1';
    });
    el.addEventListener('pointerup', async (e) => {
      el.classList.remove('dragging');
      if (!dragging) return;
      dragging = false;
      trDragging = false;
      if (el.dataset.moved) {
        delete el.dataset.moved;
        const node = trilhaNodeById(id);
        await saveTrilhaNodePosition(id, node.position);
      } else {
        onTrilhaNodeClick(id);
      }
    });
    el.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      onTrilhaNodeDblClick(id);
    });
    bindTrilhaDrop(el, id);
  });
};

// Soltar um item do Arsenal sobre o bloco anexa a referência a ele.
const bindTrilhaDrop = (el, nodeId) => {
  const accepts = (e) => e.dataTransfer?.types?.includes(TR_DRAG_TYPE);
  el.addEventListener('dragover', (e) => {
    if (!accepts(e)) return;
    e.preventDefault();
    el.classList.add('drop-target');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
  el.addEventListener('drop', (e) => {
    el.classList.remove('drop-target');
    if (!accepts(e)) return;
    e.preventDefault();
    const [kind, targetId] = e.dataTransfer.getData(TR_DRAG_TYPE).split(':');
    attachTrilhaRef(kind, targetId, nodeId);
  });
};

const focusTrilhaBlockTitle = () => {
  setTimeout(() => {
    const input = document.querySelector('.tr-blk-title');
    if (!input) return;
    input.focus();
    input.select();
  }, 70);
};

// Duplo clique no cartão abre o bloco no painel e já foca o título.
const onTrilhaNodeDblClick = async (id) => {
  await focusTrilhaNode(id);
  if (selectedTrilhaNodeId !== id) return;
  focusTrilhaBlockTitle();
};

const redrawTrilhaEdges = () => {
  // Atualiza só os paths (durante o arrasto, sem remontar os nós).
  $('trilha-edges').querySelectorAll('.tr-edge').forEach((path) => {
    const edge = (currentTrilhaDetail?.edges || [])
      .find((e) => e.id === path.dataset.edgeId);
    if (!edge) return;
    const from = trilhaNodeById(edge.fromNodeId);
    const to = trilhaNodeById(edge.toNodeId);
    if (!from || !to) return;
    path.setAttribute('d', trilhaEdgeD(trilhaRectOf(from), trilhaRectOf(to)));
  });
};

const saveTrilhaNodePosition = async (nodeId, position) => {
  const { trilha } = currentTrilhaDetail;
  try {
    const res = await fetch(`/trilhas/${trilha.id}/nodes/${nodeId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trilhaBody({ position })),
    });
    if (res.status === 409) {
      toast(`${await res.text()} — recarregando`);
      await refreshCurrentTrilha();
      return;
    }
    if (!res.ok) throw new Error(await res.text());
  } catch (err) {
    toast(err.message || 'Falha ao salvar posição');
    await refreshCurrentTrilha();
  }
};

// Clique simples seleciona e abre o editor no painel (idempotente). Trocar
// de bloco com rascunho sujo pede confirmação antes de descartar.
const onTrilhaNodeClick = async (id) => {
  if (selectedTrilhaNodeId !== id) {
    if (!(await trBlockCanLeave())) return;
    selectedTrilhaNodeId = id;
  }
  selectedTrilhaStickyId = null;
  trilhaRailTab = 'node';
  renderTrilhaMap();
  renderTrilhaRail();
};

// ── Stickers: post-it solto (sem status, sem setas, fora do next) ──

const onTrilhaStickyClick = async (id) => {
  if (selectedTrilhaNodeId) {
    if (!(await trBlockCanLeave())) return;
    selectedTrilhaNodeId = null;
  }
  if (selectedTrilhaStickyId !== id) {
    selectedTrilhaStickyId = id;
    renderTrilhaMap();
  }
  renderTrilhaRail();
};

const saveTrilhaStickyPosition = async (stickyId, position) => {
  const { trilha } = currentTrilhaDetail;
  try {
    await fetch(`/trilhas/${trilha.id}/stickies/${stickyId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ position }),
    });
  } catch (err) {
    console.error('Erro ao salvar posição do sticker:', err);
  }
};

const focusTrilhaStickyEditor = () => {
  setTimeout(() => {
    const ta = document.querySelector('.tr-sticky.editing .tr-sticky-edit');
    ta?.focus();
    ta?.select();
  }, 40);
};

const startTrilhaStickyEdit = async (id) => {
  if (!trilhaStickyById(id)) return;
  if (selectedTrilhaNodeId && !(await trBlockCanLeave())) return;
  editingTrilhaStickyId = id;
  selectedTrilhaNodeId = null;
  selectedTrilhaStickyId = id;
  renderTrilhaMap();
  renderTrilhaRail();
  focusTrilhaStickyEditor();
};

const cancelTrilhaStickyEdit = async () => {
  const id = editingTrilhaStickyId;
  editingTrilhaStickyId = null;
  if (id && id === newTrilhaStickyDraftId && currentTrilhaDetail) {
    newTrilhaStickyDraftId = null;
    try {
      await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}/stickies/${id}`, {
        method: 'DELETE',
      });
    } catch { /* o sticker vazio some no próximo refresh */ }
    await refreshCurrentTrilha();
    return;
  }
  newTrilhaStickyDraftId = null;
  renderTrilhaMap();
  renderTrilhaRail();
};

const saveTrilhaStickyInline = async (id) => {
  if (!currentTrilhaDetail) return;
  const card = document.querySelector('.tr-sticky.editing');
  const text = (card?.querySelector('.tr-sticky-edit')?.value || '').trim();
  const color = card?.querySelector('.tr-sticky-edit-color select')?.value ||
    'yellow';
  if (!text) {
    card?.querySelector('.tr-sticky-edit')?.focus();
    toast('Escreva o texto do sticker');
    return;
  }
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/stickies/${id}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, color }),
      },
    );
    if (!res.ok) throw new Error(await res.text());
    editingTrilhaStickyId = null;
    newTrilhaStickyDraftId = null;
    await refreshCurrentTrilha();
    toast('Sticker atualizado');
  } catch (err) {
    toast(err.message || 'Falha ao salvar sticker');
  }
};

const createTrilhaStickyInline = async () => {
  if (!currentTrilhaDetail) return;
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/stickies`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Novo sticker' }),
      },
    );
    if (!res.ok) throw new Error(await res.text());
    const created = await res.json();
    newTrilhaStickyDraftId = created.id;
    await refreshCurrentTrilha();
    startTrilhaStickyEdit(created.id);
    toast('Sticker criado — edite o texto');
  } catch (err) {
    toast(err.message || 'Falha ao criar sticker');
  }
};

const bindTrilhaStickies = () => {
  const box = $('trilha-stickies');
  if (!box) return;
  box.querySelectorAll('[data-sticky-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTrilhaSticky(btn.dataset.stickyDel);
    });
  });
  box.querySelectorAll('.tr-sticky').forEach((el) => {
    if (el.classList.contains('editing')) return;
    let startX = 0;
    let startY = 0;
    let baseX = 0;
    let baseY = 0;
    let dragging = false;
    const id = el.dataset.stickyId;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, textarea, select, input')) return;
      dragging = true;
      trDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const s = trilhaStickyById(id);
      baseX = s.position.x;
      baseY = s.position.y;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // sem capture: o arrasto continua no move
      }
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = (e.clientX - startX) / trilhaZoom;
      const dy = (e.clientY - startY) / trilhaZoom;
      if (Math.abs(dx) + Math.abs(dy) < 4 / trilhaZoom) return;
      const s = trilhaStickyById(id);
      s.position = {
        x: Math.max(8, Math.round(baseX + dx)),
        y: Math.max(8, Math.round(baseY + dy)),
      };
      el.style.left = `${s.position.x}px`;
      el.style.top = `${s.position.y}px`;
      el.dataset.moved = '1';
    });
    el.addEventListener('pointerup', async () => {
      el.classList.remove('dragging');
      if (!dragging) return;
      dragging = false;
      trDragging = false;
      if (el.dataset.moved) {
        delete el.dataset.moved;
        const s = trilhaStickyById(id);
        await saveTrilhaStickyPosition(id, s.position);
      } else {
        onTrilhaStickyClick(id);
      }
    });
    el.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, textarea, select, input')) return;
      startTrilhaStickyEdit(id);
    });
  });
};

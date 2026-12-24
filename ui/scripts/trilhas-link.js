// ════ Trilhas — ligar blocos arrastando dos pontos de conexão ════
// Cada cartão tem quatro ports (laterais/topo/base). Arrastar de um port
// até outro bloco fecha a dependência (from = origem, to = destino): a seta
// nasce apontando para o bloco de destino. Ciclo é recusado pelo servidor
// (409) e vira toast; durante o arrasto uma curva elástica acompanha o cursor.

const trLinkDir = {
  l: { dx: -1, dy: 0 },
  r: { dx: 1, dy: 0 },
  t: { dx: 0, dy: -1 },
  b: { dx: 0, dy: 1 },
};

const trLinkStartPoint = (node, side) => {
  const r = trilhaRectOf(node);
  if (side === 'l') return { x: r.x, y: r.y + r.h / 2 };
  if (side === 't') return { x: r.x + r.w / 2, y: r.y };
  if (side === 'b') return { x: r.x + r.w / 2, y: r.y + r.h };
  return { x: r.x + r.w, y: r.y + r.h / 2 };
};

const trLinkCurve = (start, end, side) => {
  const dir = trLinkDir[side] || trLinkDir.r;
  const dist = Math.hypot(end.x - start.x, end.y - start.y);
  const k = Math.min(160, Math.max(44, dist / 2));
  const c1x = start.x + dir.dx * k;
  const c1y = start.y + dir.dy * k;
  const c2x = end.x - dir.dx * k * 0.35;
  const c2y = end.y - dir.dy * k * 0.35;
  return `M ${start.x} ${start.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${end.x} ${end.y}`;
};

const trLinkPoint = (e, canvas) => {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / trilhaZoom,
    y: (e.clientY - rect.top) / trilhaZoom,
  };
};

const trLinkNodeAt = (e) => {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  return el?.closest?.('#trilha-nodes .tr-node') || null;
};

const trLinkStart = (e, port) => {
  if (e.button !== 0) return;
  const card = port.closest('.tr-node');
  const fromNode = trilhaNodeById(card?.dataset.nodeId);
  const canvas = $('trilha-canvas');
  const svg = $('trilha-edges');
  if (!fromNode || !canvas || !svg) return;
  e.preventDefault();
  e.stopPropagation();

  const side = port.dataset.port || 'r';
  const start = trLinkStartPoint(fromNode, side);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('class', 'tr-link-draft');
  path.setAttribute('marker-end', 'url(#tr-arrow-hi)');
  path.setAttribute('d', trLinkCurve(start, start, side));
  svg.append(path);

  trDragging = true;
  card.classList.add('link-source');
  $('trilha-stage')?.classList.add('tr-linking');
  let hover = null;
  let active = true;

  const setHover = (el) => {
    if (hover === el) return;
    hover?.classList.remove('link-target');
    hover = el;
    hover?.classList.add('link-target');
  };

  const cleanup = () => {
    if (!active) return;
    active = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey);
    path.remove();
    setHover(null);
    card.classList.remove('link-source');
    $('trilha-stage')?.classList.remove('tr-linking');
    trDragging = false;
  };

  const onMove = (ev) => {
    if (!active) return;
    path.setAttribute('d', trLinkCurve(start, trLinkPoint(ev, canvas), side));
    const hit = trLinkNodeAt(ev);
    setHover(hit && hit !== card ? hit : null);
  };

  const onCancel = () => cleanup();

  const onKey = (ev) => {
    if (ev.key !== 'Escape') return;
    ev.preventDefault();
    cleanup();
  };

  const onUp = (ev) => {
    if (!active) return;
    const hit = trLinkNodeAt(ev);
    const targetId = hit?.dataset.nodeId;
    const shouldLink = !!targetId && targetId !== fromNode.id;
    cleanup();
    if (shouldLink) addTrilhaNodeDep(targetId, fromNode.id);
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('keydown', onKey);
};

const bindTrilhaPorts = () => {
  document.querySelectorAll('#trilha-nodes .tr-port').forEach((port) => {
    port.addEventListener('pointerdown', (e) => trLinkStart(e, port));
  });
};

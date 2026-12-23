// ════ Trilhas — artefatos em modal (embed) e execução de macros ════
// O modal NÃO reimplementa nota, skill, macro ou podcast: carrega o próprio
// app em modo embed (/?embed=<tipo>:<id>). A tela original é a única fonte
// da verdade — quando ela evolui, o modal evolui junto, sem duplicar código.

const TR_EMBED_OPEN = {
  note: (id) => openNote(id),
  skill: (id) => openSkill(id),
  macro: (id) => openMacro(id),
  podcast: (id) => openPodcast(id),
  source: (id) => {
    setMode('sources');
    openSourceTopic(id);
  },
};

let trilhaEmbed = null;

const trilhaArtifactMeta = (kind, id) => {
  const pool = Object.values(trilhaArsenalData || {}).flat();
  const hit = pool.find((i) => i.kind === kind && i.id === id) ||
    (currentTrilhaDetail?.refs || []).find((r) => r.kind === kind && r.targetId === id);
  return { title: hit?.title || 'Artefato', url: hit?.extra?.url || '' };
};

const openTrilhaArtifact = (kind, id) => {
  const meta = trilhaArtifactMeta(kind, id);
  if (kind === 'favorite') {
    openExternalUrl(meta.url);
    return;
  }
  trilhaEmbed = { kind, id };
  $('trilha-embed-title').textContent = meta.title;
  $('trilha-embed-body').innerHTML =
    `<iframe id="trilha-embed-frame" title="${escHtml(meta.title)}" src="/?embed=${kind}:${id}"></iframe>`;
  $('trilha-embed-modal-overlay').classList.add('visible');
};

const closeTrilhaEmbed = (e) => {
  if (e && e.target !== $('trilha-embed-modal-overlay')) return;
  $('trilha-embed-modal-overlay').classList.remove('visible');
  $('trilha-embed-body').innerHTML = ''; // descarrega o iframe (para áudio)
  trilhaEmbed = null;
  if (currentTrilhaDetail) {
    refreshCurrentTrilha();
    loadTrilhaArsenal();
  }
};

const openTrilhaEmbedFull = () => {
  const target = trilhaEmbed;
  if (!target) return;
  closeTrilhaEmbed();
  TR_EMBED_OPEN[target.kind]?.(target.id);
};

// ── Macro: popover ancorado no botão (entrada opcional + saída) ──

let trilhaMacroCtx = null;

const positionTrilhaMacroPop = (anchor) => {
  const pop = $('trilha-macro-pop');
  if (!pop) return;
  const r = anchor?.getBoundingClientRect?.();
  const pr = pop.getBoundingClientRect();
  const gap = 8;
  let left = r ? r.left : (window.innerWidth - pr.width) / 2;
  let top = r ? r.bottom + gap : 120;
  if (r && top + pr.height > window.innerHeight - 12) {
    top = r.top - pr.height - gap;
  }
  left = Math.max(12, Math.min(left, window.innerWidth - pr.width - 12));
  top = Math.max(12, Math.min(top, window.innerHeight - pr.height - 12));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
};

const runTrilhaMacro = (macroId, nodeId, anchor) => {
  const meta = trilhaFindMacro(macroId);
  trilhaMacroCtx = { id: macroId, nodeId: nodeId || '', ...meta };
  const pop = $('trilha-macro-pop');
  $('trilha-macro-title').textContent = meta.title;
  $('trilha-macro-input').value = '';
  $('trilha-macro-input-label').textContent = meta.inputLabel || 'Entrada';
  $('trilha-macro-input-wrap').style.display = meta.inputLabel ? '' : 'none';
  $('trilha-macro-result').hidden = true;
  $('trilha-macro-run-label').textContent = 'Executar';
  $('trilha-macro-run-btn').disabled = false;
  pop.hidden = false;
  positionTrilhaMacroPop(anchor);
  if (meta.inputLabel) {
    setTimeout(() => $('trilha-macro-input')?.focus(), 60);
  } else {
    submitTrilhaMacro();
  }
};

const closeTrilhaMacro = () => {
  const pop = $('trilha-macro-pop');
  if (pop) pop.hidden = true;
  trilhaMacroCtx = null;
};

document.addEventListener('mousedown', (e) => {
  const pop = $('trilha-macro-pop');
  if (!pop || pop.hidden) return;
  if (pop.contains(e.target)) return;
  closeTrilhaMacro();
});

document.addEventListener('keydown', (e) => {
  const pop = $('trilha-macro-pop');
  if (e.key === 'Escape' && pop && !pop.hidden) closeTrilhaMacro();
});

const submitTrilhaMacro = async (e) => {
  e?.preventDefault();
  if (!trilhaMacroCtx || !currentTrilhaDetail) return;
  const ctx = trilhaMacroCtx;
  const status = $('trilha-macro-status');
  $('trilha-macro-result').hidden = false;
  status.className = 'status info';
  status.textContent = 'Executando';
  $('trilha-macro-output').textContent = '';
  $('trilha-macro-run-btn').disabled = true;
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/macros/${ctx.id}/run`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: $('trilha-macro-input').value,
          nodeId: ctx.nodeId || undefined,
          by: TR_HUMAN,
        }),
      },
    );
    const data = await res.json();
    const ok = res.ok && data.ok;
    status.className = `status ${ok ? 'ok' : 'danger'}`;
    status.textContent = data.blocked ? `Bloqueada: ${data.reason}` : ok ? 'Concluída' : `Falhou (código ${data.code ?? res.status})`;
    $('trilha-macro-output').textContent = data.output || '(sem saída)';
    $('trilha-macro-run-label').textContent = 'Executar de novo';
  } catch (err) {
    status.className = 'status danger';
    status.textContent = err.message || 'Falha ao executar';
  } finally {
    $('trilha-macro-run-btn').disabled = false;
    if (currentTrilhaDetail) refreshCurrentTrilha();
  }
};

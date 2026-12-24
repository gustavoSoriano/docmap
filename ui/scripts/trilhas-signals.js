// ════ Trilhas — bandeiras (sinais): bloqueio, aviso, pergunta, pendência ════
// Humano e agente usam o mesmo canal. Bloqueio aberto trava o bloco;
// resolver o último libera de volta. A fila de atenção (rail) lê os sinais
// abertos; aqui ficam o compositor, a resolução inline e o reabrir/apagar.
// Na API o recurso continua /signals.

let trSignalKind = 'warning';
let trSignalDest = 'node'; // 'node' (bloco selecionado) | 'trail'
let trResolvingId = null;

const TR_SIGNAL_KINDS = [
  ['blocker', 'Bloqueio', 'x-circle'],
  ['warning', 'Aviso', 'alert-triangle'],
  ['question', 'Pergunta', 'alert-circle'],
  ['pending', 'Pendência', 'clock'],
];

const trSignalNode = () => trilhaNodeById(selectedTrilhaNodeId);

const trSignalTarget = () =>
  trSignalNode() && trSignalDest !== 'trail' ? 'node' : 'trail';

const setTrSignalKind = (kind) => {
  if (!TR_SIGNAL_LABEL[kind]) return;
  trSignalKind = kind;
  const form = $('tr-sig-form');
  if (!form) return;
  form.dataset.kind = kind;
  form.querySelectorAll('.tr-sig-kind').forEach((btn) => {
    const on = btn.dataset.kind === kind;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
};

const setTrSignalDest = (dest) => {
  if (!trSignalNode()) {
    trSignalDest = 'trail';
    return;
  }
  trSignalDest = dest === 'trail' ? 'trail' : 'node';
  const box = $('tr-sig-dest');
  if (!box) return;
  box.querySelectorAll('.tr-sig-dest-btn').forEach((btn) => {
    const on = btn.dataset.dest === trSignalDest;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });
};

// Compositor no rodapé de "Agora": tipo em chips, texto e destino explícito.
const trilhaSignalComposer = () => {
  const node = trSignalNode();
  const dest = trSignalTarget();
  const kinds = TR_SIGNAL_KINDS.map(([k, label, icon]) => {
    const on = trSignalKind === k;
    return `<button type="button" class="tr-sig-kind k-${k}${on ? ' on' : ''}"
        data-kind="${k}" aria-pressed="${on}" onclick="setTrSignalKind('${k}')"
        title="${label}">${ICON(icon)}<span>${label}</span></button>`;
  }).join('');
  const destBox = node
    ? `<div class="tr-sig-dest" id="tr-sig-dest" role="group" aria-label="Onde registrar a bandeira">
        <button type="button" class="tr-sig-dest-btn${dest === 'node' ? ' on' : ''}"
          data-dest="node" aria-pressed="${dest === 'node'}"
          onclick="setTrSignalDest('node')" title="Neste bloco">
          ${ICON('layers')}<span>${escHtml(node.title)}</span></button>
        <button type="button" class="tr-sig-dest-btn${dest === 'trail' ? ' on' : ''}"
          data-dest="trail" aria-pressed="${dest === 'trail'}"
          onclick="setTrSignalDest('trail')" title="Na trilha inteira">
          ${ICON('flag')}<span>Trilha</span></button>
      </div>`
    : `<div class="tr-sig-dest-note">${ICON('flag')} Na trilha inteira</div>`;
  return `<form class="tr-sig-form" id="tr-sig-form" data-kind="${trSignalKind}"
      onsubmit="submitTrilhaSignal(event)">
    <div class="tr-sig-head">
      <span class="tr-sig-title">${ICON('flag')} Abrir bandeira</span>
      <span class="tr-sig-by">${trByline(TR_HUMAN_NAME)}</span>
    </div>
    <div class="tr-sig-kinds" role="group" aria-label="Tipo da bandeira">${kinds}</div>
    <div class="tr-sig-compose">
      <textarea id="trilha-sig-text" class="tr-sig-text" rows="2" maxlength="500"
        placeholder="O que precisa de atenção?" aria-label="Texto da bandeira"
        onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();submitTrilhaSignal(event);}"></textarea>
      <button class="tr-sig-send" type="submit" title="Registrar bandeira"
        aria-label="Registrar bandeira">${ICON('send')}</button>
    </div>
    <div class="tr-sig-foot">${destBox}</div>
  </form>`;
};

const trilhaSignalById = (id) =>
  (currentTrilhaDetail?.signals || []).find((s) => s.id === id);

const submitTrilhaSignal = async (e) => {
  e?.preventDefault();
  if (!currentTrilhaDetail) return;
  const field = $('trilha-sig-text');
  const text = (field?.value || '').trim();
  if (!text) {
    toast('Descreva a bandeira');
    field?.focus();
    return;
  }
  const body = { kind: trSignalKind, text, by: TR_HUMAN_NAME };
  if (trSignalTarget() === 'node' && selectedTrilhaNodeId) {
    body.nodeId = selectedTrilhaNodeId;
  }
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/signals`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) throw new Error(await res.text());
    await refreshCurrentTrilha();
    toast('Bandeira registrada');
  } catch (err) {
    toast(err.message || 'Falha ao registrar bandeira');
  }
};

// ── Resolução inline: abre um campo no próprio item da fila ──

const trSignalStartResolve = (id) => {
  trResolvingId = trResolvingId === id ? null : id;
  renderTrilhaRail();
  if (trResolvingId) {
    setTimeout(() => $('tr-sig-resolve-input')?.focus(), 40);
  }
};

const cancelTrilhaSignalResolve = () => {
  trResolvingId = null;
  renderTrilhaRail();
};

const trilhaSignalResolveForm = (item) => `<form class="tr-sig-resolve"
    onclick="event.stopPropagation()"
    onsubmit="submitTrilhaSignalResolve(event,'${item.signalId}')">
    <input id="tr-sig-resolve-input" class="field tr-sig-resolve-input" type="text"
      maxlength="300" autocomplete="off"
      placeholder="${item.kind === 'question'
    ? 'Sua resposta (opcional)'
    : 'Como resolveu? (opcional)'}"
      aria-label="Resolução da bandeira">
    <div class="tr-sig-resolve-actions">
      <button type="button" class="ghost-btn"
        onclick="event.stopPropagation();cancelTrilhaSignalResolve()">Cancelar</button>
      <button type="submit" class="tool-btn primary"
        onclick="event.stopPropagation()">${ICON('check')} Resolver</button>
    </div>
  </form>`;

const submitTrilhaSignalResolve = async (e, signalId) => {
  e?.preventDefault();
  e?.stopPropagation();
  if (!currentTrilhaDetail) return;
  const resolution = ($('tr-sig-resolve-input')?.value || '').trim();
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/signals/${signalId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(resolution ? { resolution } : {}),
          by: TR_HUMAN_NAME,
        }),
      },
    );
    if (!res.ok) throw new Error(await res.text());
    trResolvingId = null;
    trResolvedOpen = true;
    await refreshCurrentTrilha();
    toast('Bandeira resolvida');
  } catch (err) {
    toast(err.message || 'Falha ao resolver bandeira');
  }
};

const reopenTrilhaSignal = async (signalId) => {
  if (!currentTrilhaDetail) return;
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/signals/${signalId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'open' }),
      },
    );
    if (!res.ok) throw new Error(await res.text());
    await refreshCurrentTrilha();
    toast('Bandeira reaberta');
  } catch (err) {
    toast(err.message || 'Falha ao reabrir bandeira');
  }
};

const deleteTrilhaSignal = async (signalId) => {
  if (!currentTrilhaDetail) return;
  const signal = trilhaSignalById(signalId);
  const label = (signal?.text || '').slice(0, 60);
  const ok = await confirmDialog(
    label ? `Apagar a bandeira "${label}"?` : 'Apagar esta bandeira?',
    { danger: true, okLabel: 'Apagar' },
  );
  if (!ok) return;
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/signals/${signalId}`,
      { method: 'DELETE' },
    );
    if (!res.ok) throw new Error(await res.text());
    await refreshCurrentTrilha();
    toast('Bandeira apagada');
  } catch (err) {
    toast(err.message || 'Falha ao apagar bandeira');
  }
};

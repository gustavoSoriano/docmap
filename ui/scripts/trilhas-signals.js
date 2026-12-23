// ════ Trilhas — bandeiras (sinais): bloqueio, aviso, pergunta, pendência ════
// Humano e agente usam o mesmo canal. Bloqueio aberto trava o bloco;
// resolver o último libera de volta. Na API o recurso continua /signals.

let trSignalKind = 'warning';
const TR_HUMAN = 'Você';

const trilhaSignalForm = () => {
  const node = trilhaNodeById(selectedTrilhaNodeId);
  const options = ['warning', 'blocker', 'question', 'pending'].map((k) =>
    `<option value="${k}"${trSignalKind === k ? ' selected' : ''}>${TR_SIGNAL_LABEL[k]}</option>`
  ).join('');
  return `<form class="tr-sig-form" onsubmit="submitTrilhaSignal(event)">
    <div class="tr-sig-head">
      <span class="tr-sig-title">Nova bandeira</span>
      <select id="trilha-sig-kind" class="sel tr-sig-kind-sel" aria-label="Tipo da bandeira" onchange="trSignalKind=this.value">${options}</select>
    </div>
    <div class="tr-sig-compose">
      <input id="trilha-sig-text" class="field" maxlength="500" autocomplete="off"
        placeholder="O que precisa de atenção?" aria-label="Texto da bandeira">
      <button class="tr-sig-send" type="submit" title="Registrar bandeira" aria-label="Registrar bandeira">${ICON('send')}</button>
    </div>
    <div class="tr-sig-target">${node ? `${ICON('layers')} Em: ${escHtml(node.title)}` : `${ICON('flag')} Na trilha inteira`}</div>
  </form>`;
};

const trilhaSignalById = (id) =>
  (currentTrilhaDetail?.signals || []).find((s) => s.id === id);

const submitTrilhaSignal = async (e) => {
  e.preventDefault();
  if (!currentTrilhaDetail) return;
  const text = $('trilha-sig-text').value.trim();
  if (!text) {
    toast('Descreva a bandeira');
    return;
  }
  const body = { kind: trSignalKind, text, by: TR_HUMAN };
  if (selectedTrilhaNodeId) body.nodeId = selectedTrilhaNodeId;
  try {
    const res = await fetch(`/trilhas/${currentTrilhaDetail.trilha.id}/signals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    await refreshCurrentTrilha();
  } catch (err) {
    toast(err.message || 'Falha ao registrar bandeira');
  }
};

const resolveTrilhaSignal = async (signalId, kind) => {
  if (!currentTrilhaDetail) return;
  let resolution = '';
  if (kind === 'question' || kind === 'pending') {
    const answer = await promptDialog(
      kind === 'question' ? 'Sua resposta (opcional)' : 'Como foi resolvido? (opcional)',
      { okLabel: 'Resolver', placeholder: 'Ex: pode seguir com a v2' },
    );
    if (answer === null) return;
    resolution = answer.trim();
  }
  try {
    const res = await fetch(
      `/trilhas/${currentTrilhaDetail.trilha.id}/signals/${signalId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(resolution ? { resolution } : {}), by: TR_HUMAN }),
      },
    );
    if (!res.ok) throw new Error(await res.text());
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

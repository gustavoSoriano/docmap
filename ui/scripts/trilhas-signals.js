// ════ Trilhas — sinais: bloqueio, aviso, pergunta, pendência ════
// Humano e agente usam o mesmo canal. Bloqueio aberto trava o bloco;
// resolver o último libera de volta.

let trSignalKind = 'warning';
const TR_HUMAN = 'Você';

const trilhaSignalForm = () => {
  const node = trilhaNodeById(selectedTrilhaNodeId);
  const options = ['warning', 'blocker', 'question', 'pending'].map((k) =>
    `<option value="${k}"${trSignalKind === k ? ' selected' : ''}>${TR_SIGNAL_LABEL[k]}</option>`
  ).join('');
  return `<form class="tr-sig-form" onsubmit="submitTrilhaSignal(event)">
    <div class="tr-sig-head">
      <span class="tr-sig-title">Novo sinal</span>
      <select id="trilha-sig-kind" class="sel tr-sig-kind-sel" aria-label="Tipo do sinal" onchange="trSignalKind=this.value">${options}</select>
    </div>
    <div class="tr-sig-compose">
      <input id="trilha-sig-text" class="field" maxlength="500" autocomplete="off"
        placeholder="O que precisa de atenção?" aria-label="Texto do sinal">
      <button class="tr-sig-send" type="submit" title="Registrar sinal" aria-label="Registrar sinal">${ICON('send')}</button>
    </div>
    <div class="tr-sig-target">${node ? `${ICON('layers')} Em: ${escHtml(node.title)}` : `${ICON('flag')} Na trilha inteira`}</div>
  </form>`;
};

const submitTrilhaSignal = async (e) => {
  e.preventDefault();
  if (!currentTrilhaDetail) return;
  const text = $('trilha-sig-text').value.trim();
  if (!text) {
    toast('Escreva o sinal');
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
    toast(err.message || 'Falha ao registrar sinal');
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
    await refreshCurrentTrilha();
    toast('Sinal resolvido');
  } catch (err) {
    toast(err.message || 'Falha ao resolver');
  }
};

// ════ Fontes — modal de tema (título, descrição, tags, guardrails) ════
// Guardrails seguem o editor "um por vez" dos monitores, com papel:
// ambos | registro | consumo. O travado aparece mas não sai nem muda.
// Ao criar, a lista já vem com os guardrails padrão (vindos do servidor) e
// o que o usuário vê é o que é salvo (defaultGuardrails: false).

let srcGuardDraft = [];
// Guardrails travados/padrão vêm do servidor (GET /sources/defaults).
let srcLockedCache = [];
let srcDefaultsCache = null;

const srcModalError = (id, msg) => {
  const el = $(id);
  el.textContent = msg || '';
  el.hidden = !msg;
};

const renderSourceGuardEditor = () => {
  const locked = (currentSourceTopic?.lockedGuardrails?.recorder || srcLockedCache)
    .map((text) => `<div class="src-edit-item locked"><span class="chip">registro</span>
      <span class="src-guard-text">${escHtml(text)}</span>
      <span class="chip" title="Regra fixa do docmap">${ICON('lock')} travado</span></div>`).join('');
  const editable = srcGuardDraft.map((raw, i) => {
    const g = srcSplitGuardrail(raw);
    return `<div class="src-edit-item"><span class="chip">${escHtml(SRC_ROLE_LABEL[g.role])}</span>
      <span class="src-guard-text">${escHtml(g.text)}</span>
      <button type="button" class="icon-btn danger" onclick="removeSourceGuardrail(${i})"
        title="Remover" aria-label="Remover guardrail">${ICON('x')}</button></div>`;
  }).join('');
  $('src-f-guards').innerHTML = locked + (editable || '<div class="src-muted">Nenhum guardrail editável.</div>');
};

const srcLoadDefaults = async () => {
  if (srcDefaultsCache) return srcDefaultsCache;
  const caps = await srcApi('/sources/defaults');
  srcDefaultsCache = caps;
  srcLockedCache = caps.lockedGuardrails.recorder;
  return caps;
};

const openSourceTopicModal = async (id) => {
  const t = id && currentSourceTopic?.id === id ? currentSourceTopic : null;
  try {
    const defaults = await srcLoadDefaults();
    srcGuardDraft = t ? [...t.guardrails] : [...defaults.defaultGuardrails];
  } catch (err) {
    return srcFail('Não consegui carregar os guardrails padrão', err);
  }
  $('src-topic-modal-title').textContent = t ? 'Editar tema' : 'Novo tema';
  $('src-f-topic-id').value = t?.id || '';
  $('src-f-title').value = t?.title || '';
  $('src-f-desc').value = t?.description || '';
  $('src-f-tags').value = (t?.tags || []).join(', ');
  $('src-f-guard-input').value = '';
  $('src-f-guard-role').value = 'both';
  srcModalError('src-topic-error', '');
  renderSourceGuardEditor();
  $('src-topic-overlay').classList.add('visible');
  setTimeout(() => $('src-f-title').focus(), 0);
};

const closeSourceTopicModal = (e) => {
  if (e && e.target !== $('src-topic-overlay')) return;
  $('src-topic-overlay').classList.remove('visible');
};

const addSourceGuardrail = () => {
  const input = $('src-f-guard-input');
  const text = String(input.value || '').trim();
  if (!text) return;
  const raw = srcJoinGuardrail($('src-f-guard-role').value, text);
  if (!srcGuardDraft.includes(raw)) srcGuardDraft.push(raw);
  input.value = '';
  renderSourceGuardEditor();
};

const removeSourceGuardrail = (index) => {
  srcGuardDraft = srcGuardDraft.filter((_, i) => i !== index);
  renderSourceGuardEditor();
};

const saveSourceTopicFromModal = async (e) => {
  e.preventDefault();
  const id = $('src-f-topic-id').value;
  const body = {
    title: $('src-f-title').value,
    description: $('src-f-desc').value,
    tags: $('src-f-tags').value.split(',').map((v) => v.trim()).filter(Boolean),
    guardrails: srcGuardDraft,
    ...(id ? {} : { defaultGuardrails: false }),
  };
  try {
    const saved = await srcApi(id ? srcTopicPath(id) : '/sources/topics', {
      method: id ? 'PUT' : 'POST',
      body,
    });
    $('src-topic-overlay').classList.remove('visible');
    toast(id ? 'Tema atualizado' : 'Tema criado: cadastre as fontes e copie o prompt de registro');
    await loadSources();
    await openSourceTopic(saved.id);
  } catch (err) {
    console.error('Fontes: falha ao salvar tema', err);
    srcModalError('src-topic-error', err.message);
  }
};

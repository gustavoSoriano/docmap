// ════ Fontes — lista de fontes do tema ════
// Clicar numa fonte filtra a linha do tempo só dela; clicar de novo limpa.

const srcSourceById = (id) =>
  (currentSourceTopic?.sources || []).find((s) => s.id === id) || null;

const srcSourceRow = (s) => {
  const kind = SRC_KIND[s.kind] || SRC_KIND.outro;
  const state = SRC_STATE[s.state] || SRC_STATE.pending;
  const active = s.id === srcFilterSource;
  const id = escHtml(s.id);
  const pending = srcAttentionOfSource(s.id);
  const tone = pending.some((e) => SRC_ATTENTION[srcAttOf(e)].tone === 'danger') ? 'danger' : 'warn';
  const attn = pending.length
    ? `<span class="chip src-attn-chip ${tone}" title="Registros desta fonte que pedem atenção">${ICON('alert-triangle')}${pending.length}</span>`
    : '';
  return `<li class="src-source ${active ? 'active' : ''}${pending.length ? ` attn-${tone}` : ''}">
    <button class="src-source-main" aria-pressed="${active}"
      onclick="toggleSourceFilter('${id}')"
      title="${active ? 'Mostrar todas as fontes' : 'Filtrar a linha do tempo por esta fonte'}">
      ${srcKindLogo(s.kind, 'src-kind')}
      <span class="src-source-text">
        <span class="src-source-title">${escHtml(s.title)}</span>
        <span class="src-source-sub">${escHtml(kind.label)} · ${escHtml(srcHost(s.url))}</span>
        <span class="src-source-watch">observa: ${escHtml((s.watch || ['conteudo']).map((w) => SRC_WATCH[w] || w).join(', '))}${s.watchNote ? ` · ${escHtml(s.watchNote)}` : ''}</span>
        ${s.lastError ? `<span class="src-source-error">${escHtml(s.lastError)}</span>` : ''}
      </span>
      ${attn}
      <span class="src-seen">${escHtml(s.lastSeenAt ? `visto ${srcAgo(s.lastSeenAt)}` : 'nunca visto')}</span>
      <span class="status ${state.cls}">${state.label}</span>
    </button>
    <a class="icon-btn" href="${escHtml(s.url)}" title="Abrir a fonte" aria-label="Abrir a fonte ${escHtml(s.title)}">${ICON('external-link')}</a>
    <button class="icon-btn" onclick="openSourceItemModal('${id}')" title="Editar fonte" aria-label="Editar fonte ${escHtml(s.title)}">${ICON('pencil')}</button>
    <button class="icon-btn danger" onclick="deleteSourceItem('${id}')" title="Excluir fonte" aria-label="Excluir fonte ${escHtml(s.title)}">${ICON('trash')}</button>
  </li>`;
};

const renderSourceList = () => {
  const sources = currentSourceTopic?.sources || [];
  $('src-source-count').textContent = sources.length;
  $('src-sources').innerHTML = sources.length
    ? sources.map(srcSourceRow).join('')
    : `<li class="src-section-empty">Nenhuma fonte ainda. Cadastre a thread, o doc,
        a planilha ou o ticket que a IA deve vigiar.</li>`;
};

const toggleSourceFilter = (id) => {
  srcFilterSource = srcFilterSource === id ? null : id;
  renderSourceList();
  renderSourceTimeline();
};

const deleteSourceItem = async (id) => {
  const s = srcSourceById(id);
  if (!s || !currentSourceTopic) return;
  const ok = await confirmDialog(`Excluir a fonte "${s.title}"?`, { okLabel: 'Excluir', danger: true });
  if (!ok) return;
  try {
    await srcApi(srcTopicPath(currentSourceTopic.id, `/sources/${encodeURIComponent(id)}`), { method: 'DELETE' });
    if (srcFilterSource === id) srcFilterSource = null;
    toast('Fonte excluída');
    await refreshSourceTopic();
  } catch (err) {
    srcFail('Não consegui excluir a fonte', err);
  }
};

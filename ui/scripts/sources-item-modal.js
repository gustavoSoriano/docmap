// ════ Fontes — modal de fonte (tipo com logo, o que observar) e bruto ════

// Tipo e "o que observar" são grupos de botões (o <select> nativo não
// mostra logo). Estado fica no DOM: aria-checked / aria-pressed.
const renderSourceKindPicker = (selected) => {
  $('src-f-kind').innerHTML = Object.entries(SRC_KIND).map(([id, k]) =>
    `<button type="button" role="radio" class="src-choice" data-kind="${id}"
      aria-checked="${id === selected}" tabindex="${id === selected ? 0 : -1}"
      onclick="setSourceKind('${id}')">${srcKindLogo(id)}<span>${escHtml(k.label)}</span></button>`).join('');
};

const setSourceKind = (id) => {
  document.querySelectorAll('#src-f-kind .src-choice').forEach((b) => {
    const on = b.dataset.kind === id;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on) b.focus();
  });
};

// Setas movem a seleção no grupo de tipo (padrão de radiogroup).
const onSourceKindKey = (e) => {
  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const ids = Object.keys(SRC_KIND);
  const i = ids.indexOf(srcSelectedKind());
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
  setSourceKind(ids[(i + step + ids.length) % ids.length]);
};

const srcSelectedKind = () =>
  document.querySelector('#src-f-kind [aria-checked="true"]')?.dataset.kind || 'slack';

const renderSourceWatchPicker = (selected) => {
  $('src-f-watch').innerHTML = Object.entries(SRC_WATCH).map(([id, label]) =>
    `<button type="button" class="src-choice" data-watch="${id}" aria-pressed="${selected.includes(id)}"
      onclick="this.setAttribute('aria-pressed', String(this.getAttribute('aria-pressed') !== 'true'))">${ICON('plus', 'off')}${ICON('check', 'on')}<span>${escHtml(label)}</span></button>`).join('');
};

const openSourceItemModal = (id) => {
  const s = id ? srcSourceById(id) : null;
  $('src-item-modal-title').textContent = s ? 'Editar fonte' : 'Nova fonte';
  $('src-f-item-id').value = s?.id || '';
  renderSourceKindPicker(s?.kind || 'slack');
  renderSourceWatchPicker(s?.watch || ['conteudo']);
  $('src-f-item-title').value = s?.title || '';
  $('src-f-url').value = s?.url || '';
  $('src-f-watch-note').value = s?.watchNote || '';
  srcModalError('src-item-error', '');
  $('src-item-overlay').classList.add('visible');
  setTimeout(() => $('src-f-item-title').focus(), 0);
};

const closeSourceItemModal = (e) => {
  if (e && e.target !== $('src-item-overlay')) return;
  $('src-item-overlay').classList.remove('visible');
};

const saveSourceItemFromModal = async (e) => {
  e.preventDefault();
  if (!currentSourceTopic) return;
  const id = $('src-f-item-id').value;
  const body = {
    kind: srcSelectedKind(),
    title: $('src-f-item-title').value,
    url: $('src-f-url').value.trim(),
    watch: [...document.querySelectorAll('#src-f-watch [aria-pressed="true"]')].map((b) => b.dataset.watch),
    watchNote: $('src-f-watch-note').value,
  };
  const path = srcTopicPath(currentSourceTopic.id, id ? `/sources/${encodeURIComponent(id)}` : '/sources');
  try {
    await srcApi(path, { method: id ? 'PUT' : 'POST', body });
    $('src-item-overlay').classList.remove('visible');
    toast(id ? 'Fonte atualizada' : 'Fonte adicionada');
    await refreshSourceTopic();
    await loadSources();
  } catch (err) {
    console.error('Fontes: falha ao salvar fonte', err);
    srcModalError('src-item-error', err.message);
  }
};

const openSourceRaw = async (entryId) => {
  if (!currentSourceTopic) return;
  try {
    const text = await srcApi(srcTopicPath(currentSourceTopic.id, `/entries/${encodeURIComponent(entryId)}/raw`));
    const entry = srcEntries.find((e) => e.id === entryId);
    $('src-raw-title').textContent = entry ? `Bruto: ${srcClip(entry.summary, 50)}` : 'Conteúdo bruto';
    $('src-raw-body').textContent = text;
    $('src-raw-overlay').classList.add('visible');
  } catch (err) {
    srcFail('Não consegui abrir o conteúdo bruto', err);
  }
};

const closeSourceRaw = (e) => {
  if (e && e.target !== $('src-raw-overlay')) return;
  $('src-raw-overlay').classList.remove('visible');
};

// Esc fecha o modal de Fontes que estiver aberto (o de confirmação tem o seu).
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || $('modal-overlay')?.classList.contains('visible')) return;
  for (const id of ['src-raw-overlay', 'src-review-overlay', 'src-item-overlay', 'src-topic-overlay']) {
    const el = $(id);
    if (el?.classList.contains('visible')) {
      el.classList.remove('visible');
      return;
    }
  }
});

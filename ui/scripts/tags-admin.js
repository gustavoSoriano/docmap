// ════ Gestão do vocabulário de tags (Ajustes › Tags) ════
// Gêmeo do cadastro de categorias (notas.js): busca, lista com descrição
// inline, seção "Nova tag" e botão Criar. Renomear/fundir usam promptDialog
// + confirmDialog (diálogos nativos do app); apagar só fora de uso.
// Órfãs (em uso fora do vocabulário, ex.: backup restaurado) registram em
// um clique. Escrita é exclusiva do humano — o servidor devolve 403 na IA.
'use strict';

const TAG_KIND_LABELS = {
  note: ['nota', 'notas'],
  task: ['tarefa', 'tarefas'],
  macro: ['macro', 'macros'],
  podcast: ['podcast', 'podcasts'],
  favorite: ['favorito', 'favoritos'],
  skill: ['skill', 'skills'],
  trilha: ['trilha', 'trilhas'],
  monitor: ['monitor', 'monitores'],
  agentchat: ['chat', 'chats'],
  mock: ['mock', 'mocks'],
  mock_collection: ['collection', 'collections'],
  source_topic: ['tema', 'temas'],
};

const PROTECTED_TAG = 'i-guardrail';

let tagsItems = [];
let tagsUsage = {};
let tagsQuery = '';

const tagUsesLabel = (uses) => {
  const parts = Object.entries(uses?.byKind || {}).map(([kind, n]) => {
    const [one, many] = TAG_KIND_LABELS[kind] || [kind, kind];
    return `${n} ${n === 1 ? one : many}`;
  });
  return parts.join(' · ');
};

const openTagsAdmin = async () => {
  tagsQuery = '';
  const search = $('tags-search');
  if (search) search.value = '';
  $('tags-modal-overlay').classList.add('visible');
  await loadTagsAdmin();
};

const closeTagsAdmin = (e) => {
  if (e && e.target !== e.currentTarget && e.type === 'click') return;
  $('tags-modal-overlay').classList.remove('visible');
};

const loadTagsAdmin = async () => {
  try {
    const [listRes, usageRes] = await Promise.all([
      fetch('/tags'),
      fetch('/tags/usage'),
    ]);
    tagsItems = await listRes.json();
    tagsUsage = await usageRes.json();
  } catch (err) {
    console.error('Erro ao carregar tags:', err);
  }
  renderTagsList();
};

const filterTags = (q) => {
  tagsQuery = q || '';
  renderTagsList();
};
const filterTagsDebounced = debounce((q) => filterTags(q), 160);

const tagRowHtml = (t) => {
  const isProtected = t.id === PROTECTED_TAG;
  const usesLabel = tagUsesLabel(t.uses);
  const origin = t.origin === 'ia'
    ? '<span class="tag-row-origin">criada pela IA</span>'
    : '';
  const actions = isProtected
    ? '<span class="tag-row-protected">protegida — o Arsenal das trilhas usa</span>'
    : `
      <button class="ghost-btn" onclick="renameTagItem('${escHtml(t.id)}')">${ICON('pencil')} Renomear</button>
      <button class="ghost-btn" onclick="mergeTagItem('${escHtml(t.id)}')">${ICON('swap')} Fundir</button>
      <button class="icon-btn danger" title="Excluir tag" aria-label="Excluir tag" onclick="deleteTagItem('${escHtml(t.id)}')">${ICON('trash')}</button>`;
  return `
    <div class="cat-row" data-tag="${escHtml(t.id)}">
      <div class="cat-row-head">
        <strong>${escHtml(t.name)}</strong>
        ${origin}
        <span class="cat-row-count">${usesLabel}</span>
        <span class="cat-row-actions">${actions}</span>
      </div>
      ${t.name !== t.id ? `<div class="cat-row-id">#${escHtml(t.id)}</div>` : ''}
      <input class="cat-desc-input" data-id="${escHtml(t.id)}"
        placeholder="Descrição para a IA entender o uso"
        value="${escHtml(t.description || '')}"
        onchange="saveTagDescription('${escHtml(t.id)}', this.value)" />
    </div>`;
};

const orphanRowHtml = (slug, uses) => `
  <div class="cat-row" data-orphan="${escHtml(slug)}">
    <div class="cat-row-head">
      <strong>#${escHtml(slug)}</strong>
      <span class="cat-row-count">${tagUsesLabel(uses)}</span>
      <span class="cat-row-actions">
        <button class="ghost-btn" onclick="registerOrphanTag('${escHtml(slug)}')">${ICON('plus')} Registrar</button>
      </span>
    </div>
  </div>`;

const renderTagsList = () => {
  const list = $('tags-list');
  const q = tagsQuery.trim().toLowerCase();
  const known = new Set(tagsItems.map((t) => t.id));
  const items = tagsItems.filter((t) =>
    !q || t.name.toLowerCase().includes(q) || t.id.includes(q) ||
    (t.description || '').toLowerCase().includes(q)
  );
  let html = '';
  if (items.length) {
    html += `<div class="cat-section-label">${
      q ? `Resultados (${items.length})` : `Vocabulário (${items.length})`
    }</div>` + items.map(tagRowHtml).join('');
  } else if (q) {
    html += `<div class="cats-empty">Nada encontrado para “${escHtml(q)}”.</div>`;
  } else {
    html += '<div class="cats-empty">Nenhuma tag ainda. Crie a primeira abaixo.</div>';
  }
  const orphans = Object.entries(tagsUsage)
    .filter(([slug]) => !known.has(slug));
  if (orphans.length) {
    html += '<div class="cat-section-label">Órfãs — em uso, fora do vocabulário</div>' +
      orphans.map(([slug, uses]) => orphanRowHtml(slug, uses)).join('');
  }
  list.innerHTML = html;
};

const tagsAdminApi = async (method, path, body) => {
  const res = await fetch(path, {
    method,
    ...(body !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.problem || data.error || `HTTP ${res.status}`);
  return data;
};

const afterTagChange = async () => {
  Tags.refresh();
  await loadTagsAdmin();
};

const saveTagDescription = async (id, description) => {
  try {
    await tagsAdminApi('PUT', '/tags/' + encodeURIComponent(id), { description });
    toast('Descrição salva');
  } catch (err) {
    console.error('Erro ao salvar descrição da tag:', err);
    toast('Erro ao salvar');
  }
};

const createTagFromModal = async () => {
  const name = $('tags-new-name').value.trim();
  const description = $('tags-new-desc').value.trim();
  if (!name) { $('tags-new-name').focus(); return toast('Dê um nome à tag'); }
  try {
    await tagsAdminApi('POST', '/tags', { name, description });
    $('tags-new-name').value = '';
    $('tags-new-desc').value = '';
    toast(`Tag “${name}” criada`);
    await afterTagChange();
  } catch (err) {
    toast(err.message.includes('409') || /exists/i.test(err.message) ? 'Tag já existe' : 'Erro ao criar tag');
  }
};

const renameTagItem = async (id) => {
  const item = tagsItems.find((t) => t.id === id);
  if (!item) return;
  const total = item.uses?.total ?? 0;
  const newName = await promptDialog(
    `Renomear #${id}${total ? ` — ${total} registro(s) serão reescritos` : ''}`,
    { value: item.name, okLabel: 'Renomear' },
  );
  if (newName === null) return;
  const name = newName.trim();
  if (!name || name === item.name) return;
  try {
    const target = Tags.matchExact(name);
    if (target && target.id !== id) {
      const ok = await confirmDialog(
        `A tag #${target.id} já existe. Fundir #${id} nela? ${total} registro(s) serão reescritos e #${id} sai do vocabulário.`,
        { okLabel: 'Fundir' },
      );
      if (!ok) return;
    }
    const res = await tagsAdminApi('PUT', '/tags/' + encodeURIComponent(id), { name });
    if (res.merged) {
      toast(`Fundida em #${res.id} — ${res.records} registro(s) reescritos`);
    } else if (res.records > 0) {
      toast(`Renomeada — ${res.records} registro(s) reescritos`);
    } else {
      toast('Tag atualizada');
    }
    await afterTagChange();
  } catch (err) {
    toast(err.message || 'Não consegui renomear');
  }
};

const mergeTagItem = async (id) => {
  const item = tagsItems.find((t) => t.id === id);
  if (!item) return;
  const total = item.uses?.total ?? 0;
  const answer = await promptDialog(
    `Fundir #${id} em qual tag existente?`,
    { placeholder: 'nome de uma tag do vocabulário', okLabel: 'Fundir' },
  );
  if (answer === null) return;
  const target = Tags.matchExact(answer);
  if (!target) return toast('Tag alvo não existe — use um nome cadastrado');
  if (target.id === id) return toast('Escolha uma tag diferente');
  const ok = await confirmDialog(
    `Fundir #${id} em #${target.id}? ${total} registro(s) serão reescritos e #${id} sai do vocabulário.`,
    { okLabel: 'Fundir' },
  );
  if (!ok) return;
  try {
    const res = await tagsAdminApi('PUT', '/tags/' + encodeURIComponent(id), {
      name: target.name,
    });
    toast(`Fundida em #${res.id} — ${res.records} registro(s) reescritos`);
    await afterTagChange();
  } catch (err) {
    toast(err.message || 'Não consegui fundir');
  }
};

const deleteTagItem = async (id) => {
  const item = tagsItems.find((t) => t.id === id);
  const total = item?.uses?.total ?? 0;
  if (total > 0) return toast(`Em uso em ${total} registro(s) — funda em outra antes`);
  const ok = await confirmDialog(`Excluir a tag #${id}?`, {
    danger: true,
    okLabel: 'Excluir',
  });
  if (!ok) return;
  try {
    await tagsAdminApi('DELETE', '/tags/' + encodeURIComponent(id));
    toast('Tag excluída');
    await afterTagChange();
  } catch (err) {
    toast(err.message || 'Não consegui excluir');
  }
};

const registerOrphanTag = async (slug) => {
  try {
    await tagsAdminApi('POST', '/tags', { name: slug });
    toast(`#${slug} registrada`);
    await afterTagChange();
  } catch (err) {
    toast(err.message || 'Não consegui registrar');
  }
};

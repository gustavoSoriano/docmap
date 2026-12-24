// ════ Campo de tags — componente compartilhado das telas ════
// Campo de SELEÇÃO: um botão em forma de campo mostra os chips das tags
// escolhidas; clicar abre o modal "Selecionar tags" com a lista do
// vocabulário para marcar/desmarcar (como o modal de Categorias). Não se
// digita tag: está fora do vocabulário não existe — tags novas nascem em
// Ajustes › Tags (ou pela IA, com consentimento).
//
// Uso nas telas:
//   Tags.value(input)      → string[] (slugs escolhidos)
//   Tags.set(input, tags)  → preenche os chips
//   Tags.init(input)       → aplicado no boot para os ids conhecidos
'use strict';

const Tags = (() => {
  const TTL = 15000;
  const cache = { list: [], at: 0 };
  let picker = null; // { input }

  const api = async (method, path, body) => {
    // Relativo: a UI pode rodar em qualquer porta (isolação de teste).
    const res = await fetch(path, {
      method,
      ...(body !== undefined
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    });
    if (!res.ok) throw new Error(`tags: HTTP ${res.status}`);
    return res.json();
  };

  const vocab = async (force = false) => {
    if (!force && cache.list.length && Date.now() - cache.at < TTL) {
      return cache.list;
    }
    const list = await api('GET', '/tags');
    cache.list = list || [];
    cache.at = Date.now();
    return cache.list;
  };

  const refresh = () => { cache.at = 0; };

  const norm = (t) => String(t || '').trim().toLowerCase();

  // Aceita id (slug) ou rótulo — usado pela gestão (renomear/fundir).
  const matchExact = (text) => {
    const q = norm(text);
    if (!q) return null;
    return cache.list.find((t) => t.id === q || t.name.toLowerCase() === q) ||
      null;
  };

  // ── trigger (o campo em si) ──
  const stateOf = (input) => input._tagsState || null;

  const triggerHtml = (chips, max) => {
    if (!chips.length) {
      return '<span class="tags-trigger-placeholder">Selecionar tags…</span>';
    }
    // Resumo compacto (padrão das listas do app): mostra parte dos chips e
    // "+N" — todas ficam visíveis/gerenciáveis no modal de seleção.
    const shown = chips.slice(0, max);
    const rest = chips.length - shown.length;
    return shown.map((slug) => `
      <span class="tag-chip" title="#${escHtml(slug)}"><span class="tag-chip-label">#${escHtml(slug)}</span><button type="button"
        class="tag-chip-x" data-rm="${escHtml(slug)}"
        aria-label="Remover tag ${escHtml(slug)}">${ICON('x')}</button></span>`).join('') +
      (rest > 0 ? `<span class="tag-chip tag-chip-more">+${rest}</span>` : '');
  };

  const renderTrigger = (input) => {
    const st = stateOf(input);
    if (!st) return;
    st.trigger.innerHTML = triggerHtml(st.chips, st.max);
  };

  const INLINE_IDS = ['note-tags-input', 'pod-tags-input'];

  const init = (input) => {
    if (!input || input._tagsState) return;
    const trigger = document.createElement('div');
    trigger.className = 'tags-trigger';
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-label', 'Selecionar tags');
    input.parentNode.insertBefore(trigger, input);
    input.classList.add('tags-input-hidden');
    // Notas e Podcasts: o label (ícone + borda) é o próprio campo — a classe
    // solta a altura fixa dele para os chips poderem quebrar linha.
    input.parentNode.classList.add('tags-inline-host');
    input._tagsState = { chips: [], trigger, max: INLINE_IDS.includes(input.id) ? 2 : 4 };
    renderTrigger(input);

    trigger.addEventListener('click', (ev) => {
      const rm = ev.target.closest('.tag-chip-x');
      if (rm) {
        ev.stopPropagation();
        const st = stateOf(input);
        st.chips = st.chips.filter((s) => s !== rm.dataset.rm);
        renderTrigger(input);
        return;
      }
      openPicker(input);
    });
    trigger.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openPicker(input);
      }
    });
  };

  // ── modal de seleção ──
  const renderPicker = (q) => {
    if (!picker) return;
    const listEl = document.getElementById('tags-picker-list');
    if (!listEl) return;
    if (!cache.list.length) {
      listEl.innerHTML =
        '<div class="cats-empty">Nenhuma tag no vocabulário ainda.<br>' +
        '<button type="button" class="ghost-btn" onclick="Tags.openAdminFromPicker()">' +
        `${ICON('settings')} Abrir gestão de tags</button></div>`;
      return;
    }
    const query = norm(q);
    const rows = cache.list.filter((t) =>
      !query || t.id.includes(query) || t.name.toLowerCase().includes(query) ||
      (t.description || '').toLowerCase().includes(query)
    );
    if (!rows.length) {
      listEl.innerHTML =
        `<div class="cats-empty">Nada encontrado para “${escHtml(q)}”.</div>`;
      return;
    }
    const st = stateOf(picker.input);
    listEl.innerHTML = rows.map((t) => {
      const sel = st.chips.includes(t.id);
      const uses = t.uses?.total ?? 0;
      return `<button type="button" class="tag-pick-row${sel ? ' selected' : ''}"
        data-id="${escHtml(t.id)}" aria-pressed="${sel ? 'true' : 'false'}">
        <span class="tag-pick-check">${sel ? ICON('check') : ''}</span>
        <strong>${escHtml(t.name)}</strong>
        ${t.name !== t.id ? `<span class="tag-pick-id">#${escHtml(t.id)}</span>` : ''}
        ${uses ? `<span class="tag-pick-uses">${uses} ${uses === 1 ? 'uso' : 'usos'}</span>` : ''}
      </button>`;
    }).join('');
  };

  const pickerSearch = (q) => renderPicker(q);

  const toggleChip = (slug) => {
    if (!picker) return;
    const st = stateOf(picker.input);
    st.chips = st.chips.includes(slug)
      ? st.chips.filter((s) => s !== slug)
      : [...st.chips, slug];
    renderTrigger(picker.input);
    renderPicker(document.getElementById('tags-picker-search')?.value || '');
  };

  const openPicker = async (input) => {
    picker = { input };
    const overlay = document.getElementById('tags-picker-overlay');
    const search = document.getElementById('tags-picker-search');
    if (!overlay) return;
    if (search) search.value = '';
    overlay.classList.add('visible');
    try {
      await vocab();
    } catch { /* lista vazia mostra a dica */ }
    renderPicker('');
    setTimeout(() => search?.focus(), 40);
  };

  const closePicker = (e) => {
    if (e && e.target !== e.currentTarget && e.type === 'click') return;
    document.getElementById('tags-picker-overlay')?.classList.remove('visible');
    picker = null;
  };

  const clearPicker = () => {
    if (!picker) return;
    stateOf(picker.input).chips = [];
    renderTrigger(picker.input);
    renderPicker(document.getElementById('tags-picker-search')?.value || '');
  };

  const openAdminFromPicker = () => {
    closePicker();
    if (typeof openTagsAdmin === 'function') openTagsAdmin();
  };

  const value = (input) => {
    const st = stateOf(input);
    return st ? [...st.chips] : [];
  };

  const set = (input, tags) => {
    const st = stateOf(input);
    if (!st) return;
    st.chips = [...new Set(tags || [])];
    renderTrigger(input);
  };

  const BOOT_IDS = [
    'note-tags-input',
    'skill-tags-input',
    'macro-tags-input',
    'mock-tags-input',
    'task-tags-input',
    'pod-tags-input',
    'trilha-new-tags',
    'trilha-tags-input',
    'ac-modal-tags',
    'mon-f-tags',
    'src-f-tags',
    'fav-modal-tags-input',
  ];

  const boot = () => {
    BOOT_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) init(el);
    });
    // Lista da seleção: um clique alterna a tag.
    document.getElementById('tags-picker-list')?.addEventListener('click', (ev) => {
      const row = ev.target.closest('.tag-pick-row');
      if (row) toggleChip(row.dataset.id);
    });
    vocab().catch(() => {});
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return {
    vocab,
    refresh,
    matchExact,
    value,
    set,
    init,
    pickerSearch,
    closePicker,
    clearPicker,
    openAdminFromPicker,
  };
})();

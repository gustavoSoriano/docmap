// ════ Trilhas — editor markdown em tela cheia (briefing e memória) ════
// Um só editor para dois documentos da trilha: o Contexto (trilha.description)
// e a Memória viva (GET/PUT /trilhas/:id/memory). WYSIWYG em contenteditable
// com saída markdown, no mesmo esquema do editor de notas, reusando as
// conversões de note-md.js. Estado local de runtime (um editor aberto por vez).
// depends on: dom.js, icons.js, note-md.js ($, toast, escHtml, promptDialog,
// noteMdToHtml, noteHtmlToMd, ICON)

const trilhaDoc = {
  open: false,
  kind: 'context', // 'context' | 'memory'
  source: false,
  baseMd: '',
  dirty: false,
  range: null,
  saving: false,
};

const trDocSurface = () => $('trilha-doc-surface');
const trDocTextarea = () => $('trilha-doc-textarea');
const trDocEmptyHtml = '<p><br></p>';

const trilhaDocIsOpen = () => trilhaDoc.open;

const trDocEnsureBlock = () => {
  const s = trDocSurface();
  if (s.firstChild) return;
  s.innerHTML = trDocEmptyHtml;
  getSelection().setPosition(s.firstChild, 0);
};

const trDocRefreshEmpty = () => {
  const s = trDocSurface();
  const empty = !s.textContent.trim() && !s.querySelector('img,hr,table,li');
  s.classList.toggle('is-empty', empty);
};

const trDocMarkDirty = () => {
  trilhaDoc.dirty = true;
  trDocRefreshEmpty();
  $('trilha-doc-save-btn')?.classList.add('dirty');
};

const trDocClearDirty = () => {
  trilhaDoc.dirty = false;
  $('trilha-doc-save-btn')?.classList.remove('dirty');
};

const trDocGetMarkdown = () => {
  if (trilhaDoc.source) return trDocTextarea().value;
  return trilhaDoc.dirty ? noteHtmlToMd(trDocSurface()) : trilhaDoc.baseMd;
};

const setTrilhaDocSourceMode = (on) => {
  trilhaDoc.source = on;
  $('trilha-doc-body').classList.toggle('source', on);
  const btn = $('trilha-doc-source-btn');
  btn.classList.toggle('active', on);
  btn.setAttribute('aria-pressed', String(on));
  btn.title = on ? 'Voltar ao editor visual' : 'Editar o markdown puro';
  $('trilha-doc-source-label').textContent = on ? 'Visual' : 'Markdown';
};

const trDocSetMarkdown = (md) => {
  trilhaDoc.baseMd = String(md ?? '');
  trilhaDoc.range = null;
  trDocSurface().innerHTML = noteMdToHtml(trilhaDoc.baseMd) || trDocEmptyHtml;
  trDocTextarea().value = trilhaDoc.baseMd;
  setTrilhaDocSourceMode(false);
  trDocRefreshEmpty();
  trDocClearDirty();
};

const trilhaDocToggleSource = () => {
  const ta = trDocTextarea();
  const s = trDocSurface();
  if (trilhaDoc.source) {
    trDocSetMarkdown(ta.value);
    s.focus();
    return;
  }
  const md = trDocGetMarkdown();
  ta.value = md;
  setTrilhaDocSourceMode(true);
  ta.focus();
};

// ── Metadados e abertura/fechamento ──

const trDocMetaText = () => {
  if (trilhaDoc.kind === 'context') {
    return 'Briefing da trilha · entra no pacote de contexto da IA';
  }
  const m = currentTrilhaMemory;
  if (!m?.updatedAt) return 'Sem memória ainda · documento vivo da trilha';
  const who = m.updatedBy ? ` · ${trByline(m.updatedBy)}` : '';
  return `Atualizada${who} · ${escHtml(trilhaTime(m.updatedAt))}`;
};

const renderTrilhaDocMeta = () => {
  $('trilha-doc-meta').innerHTML = trDocMetaText();
  $('trilha-doc-save-btn').disabled = trilhaDoc.saving;
};

const openTrilhaDoc = async (kind) => {
  if (!currentTrilhaDetail) return;
  const id = currentTrilhaDetail.trilha.id;
  trilhaDoc.kind = kind === 'memory' ? 'memory' : 'context';
  if (trilhaDoc.kind === 'memory') {
    try {
      currentTrilhaMemory = await fetchTrilhaMemory(id);
    } catch { /* usa o que já estiver em memória */ }
  }
  if (trilhaStage === 'artifact') trilhaEmbedReset();
  const md = trilhaDoc.kind === 'memory'
    ? currentTrilhaMemory?.markdown || ''
    : currentTrilhaDetail.trilha.description || '';
  $('trilha-doc-kind').textContent = trilhaDoc.kind === 'memory'
    ? 'Memória da trilha'
    : 'Briefing da trilha';
  $('trilha-doc-title').textContent = currentTrilhaDetail.trilha.title;
  $('trilha-doc-surface').dataset.placeholder = trilhaDoc.kind === 'memory'
    ? 'Estado atual, decisões, aprendizados, próximos passos… (mantido por você e pela IA)'
    : 'Restrições, decisões, pontos de atenção, links… (markdown)';
  trDocSetMarkdown(md);
  renderTrilhaDocMeta();
  trilhaDoc.open = true;
  setTrilhaStage('doc');
  hydrateIcons($('trilha-stage-doc'));
  setTimeout(() => {
    if (trilhaDoc.source) trDocTextarea().focus();
    else trDocSurface().focus();
  }, 60);
};

// Devolve true quando fechou (ou já estava fechado) e false se o humano
// cancelou o descarte das alterações.
const closeTrilhaDoc = async () => {
  if (!trilhaDoc.open) return true;
  if (trilhaDoc.dirty) {
    const ok = await confirmDialog('Descartar as alterações não salvas?', {
      okLabel: 'Descartar',
      danger: true,
    });
    if (!ok) return false;
  }
  trilhaDoc.open = false;
  trilhaDoc.dirty = false;
  trilhaDoc.source = false;
  setTrilhaStage('map');
  renderCurrentTrilha();
  return true;
};

const trilhaDocSave = async () => {
  if (!trilhaDoc.open || trilhaDoc.saving || !currentTrilhaDetail) return;
  const id = currentTrilhaDetail.trilha.id;
  const md = trDocGetMarkdown();
  trilhaDoc.saving = true;
  renderTrilhaDocMeta();
  try {
    let saved;
    if (trilhaDoc.kind === 'memory') {
      const res = await fetch(`/trilhas/${id}/memory`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trilhaBody({ markdown: md, by: TR_HUMAN_NAME })),
      });
      if (!res.ok) throw new Error(await res.text());
      saved = await res.json();
      currentTrilhaMemory = saved;
      renderTrilhaRail();
    } else {
      const res = await fetch(`/trilhas/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: md }),
      });
      if (!res.ok) throw new Error(await res.text());
      saved = await res.json();
      currentTrilhaDetail.trilha = saved;
      renderTrilhaHead();
    }
    trilhaDoc.baseMd = md;
    trilhaDoc.range = null;
    trDocClearDirty();
    renderTrilhaDocMeta();
    toast(trilhaDoc.kind === 'memory' ? 'Memória salva' : 'Briefing salvo');
  } catch (err) {
    toast(err.message || 'Falha ao salvar');
  } finally {
    trilhaDoc.saving = false;
    renderTrilhaDocMeta();
  }
};

// ── Formatação (toolbar + atalhos) ──

const trDocRestoreRange = () => {
  const s = trDocSurface();
  const sel = getSelection();
  if (sel.rangeCount && s.contains(sel.anchorNode)) return;
  s.focus();
  if (trilhaDoc.range && s.contains(trilhaDoc.range.startContainer)) {
    sel.removeAllRanges();
    sel.addRange(trilhaDoc.range);
    return;
  }
  sel.selectAllChildren(s);
  sel.collapseToEnd();
};

const trDocExec = (cmd, value) => {
  trDocRestoreRange();
  document.execCommand(cmd, false, value);
  trDocMarkDirty();
};

const trDocCaretEl = () => {
  const node = getSelection().anchorNode;
  if (!node || !trDocSurface().contains(node)) return null;
  return node.nodeType === 1 ? node : node.parentElement;
};

const trDocToggleBlock = (tag) => {
  const el = trDocCaretEl();
  const cur = el?.closest(tag);
  if (tag === 'blockquote' && cur) return trDocExec('outdent');
  trDocExec('formatBlock', cur ? '<p>' : `<${tag}>`);
};

const trDocLiHasCheckbox = (li) =>
  !!li.querySelector(':scope > input[type="checkbox"]');

const trDocAddCheckbox = (li) => {
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  li.prepend(cb, document.createTextNode(' '));
};

const trDocRemoveCheckbox = (li) => {
  li.querySelector(':scope > input[type="checkbox"]')?.remove();
  const first = li.firstChild;
  if (first?.nodeType === 3) {
    first.textContent = first.textContent.replace(/^\s+/, '');
  }
};

const trDocCaretAfterCheckbox = (li) => {
  const gap = li.querySelector(':scope > input[type="checkbox"]')?.nextSibling;
  if (gap?.nodeType === 3) getSelection().setPosition(gap, gap.length);
};

const trDocTaskList = () => {
  if (!trDocCaretEl()?.closest('li')) trDocExec('insertUnorderedList');
  trDocRestoreRange();
  const range = getSelection().getRangeAt(0);
  const items = [...trDocSurface().querySelectorAll('li')]
    .filter((li) => range.intersectsNode(li));
  const allTasks = items.every(trDocLiHasCheckbox);
  items.forEach((li) => {
    if (allTasks) trDocRemoveCheckbox(li);
    else if (!trDocLiHasCheckbox(li)) trDocAddCheckbox(li);
  });
  const caretLi = trDocCaretEl()?.closest('li');
  const bare = caretLi && !caretLi.textContent.trim();
  if (bare && trDocLiHasCheckbox(caretLi)) trDocCaretAfterCheckbox(caretLi);
  trDocMarkDirty();
};

const trDocTaskOnInput = (e) => {
  if (e.inputType !== 'insertParagraph') return;
  const li = trDocCaretEl()?.closest('li');
  const prev = li?.previousElementSibling;
  if (li && prev && trDocLiHasCheckbox(prev) && !trDocLiHasCheckbox(li)) {
    trDocAddCheckbox(li);
    trDocCaretAfterCheckbox(li);
  }
};

const trDocInlineCode = () => {
  trDocRestoreRange();
  const code = trDocCaretEl()?.closest('code');
  if (code && !code.closest('pre')) {
    code.replaceWith(document.createTextNode(code.textContent));
    return trDocMarkDirty();
  }
  const text = getSelection().toString() || 'código';
  trDocExec('insertHTML', `<code>${escHtml(text)}</code>`);
};

const TR_DOC_URL_BAD = /^\s*(javascript|data|vbscript):/i;

const trDocLink = async () => {
  const sel = getSelection();
  const selected = trDocSurface().contains(sel.anchorNode)
    ? sel.toString()
    : '';
  const raw = await promptDialog('URL do link', { placeholder: 'https://…' });
  const url = (raw || '').trim();
  if (!url) return;
  if (TR_DOC_URL_BAD.test(url)) return toast('Link inválido');
  const href = /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(url)
    ? url
    : `https://${url}`;
  if (selected) trDocExec('createLink', href);
  else {
    trDocExec(
      'insertHTML',
      `<a href="${escHtml(href)}">${escHtml(url)}</a>`,
    );
  }
};

const trDocInsertTable = () => {
  if (trDocCaretEl()?.closest('table')) {
    return toast('Já está dentro de uma tabela');
  }
  const cell = (t) => `<${t}>${t === 'th' ? 'Coluna' : '<br>'}</${t}>`;
  const row = (t) => `<tr>${[1, 2, 3].map(() => cell(t)).join('')}</tr>`;
  trDocExec(
    'insertHTML',
    `<table><thead>${row('th')}</thead><tbody>${row('td')}${row(
      'td',
    )}</tbody></table><p><br></p>`,
  );
};

const TR_DOC_FORMATS = {
  bold: () => trDocExec('bold'),
  italic: () => trDocExec('italic'),
  strike: () => trDocExec('strikeThrough'),
  h1: () => trDocToggleBlock('h1'),
  h2: () => trDocToggleBlock('h2'),
  h3: () => trDocToggleBlock('h3'),
  ul: () => trDocExec('insertUnorderedList'),
  ol: () => trDocExec('insertOrderedList'),
  task: trDocTaskList,
  quote: () => trDocToggleBlock('blockquote'),
  codeblock: () => trDocToggleBlock('pre'),
  code: trDocInlineCode,
  link: trDocLink,
  hr: () => trDocExec('insertHorizontalRule'),
  table: trDocInsertTable,
};

const trDocFormat = (name) => {
  if (trilhaDoc.source) return toast('Volte ao modo visual para formatar');
  TR_DOC_FORMATS[name]?.();
  trDocFmtRefresh();
};

const TR_DOC_FMT_STATES = {
  bold: () => document.queryCommandState('bold'),
  italic: () => document.queryCommandState('italic'),
  strike: () => document.queryCommandState('strikeThrough'),
  ul: () => document.queryCommandState('insertUnorderedList'),
  ol: () => document.queryCommandState('insertOrderedList'),
  h1: () => !!trDocCaretEl()?.closest('h1'),
  h2: () => !!trDocCaretEl()?.closest('h2'),
  h3: () => !!trDocCaretEl()?.closest('h3'),
  quote: () => !!trDocCaretEl()?.closest('blockquote'),
  codeblock: () => !!trDocCaretEl()?.closest('pre'),
};

const trDocFmtRefresh = () => {
  if (!trDocCaretEl()) return;
  document.querySelectorAll('#trilha-doc-fmt-bar [data-fmt]').forEach((b) => {
    const state = TR_DOC_FMT_STATES[b.dataset.fmt];
    b.classList.toggle('on', !!state && state());
  });
};

// ── Normalização de blocos do contenteditable ──

const TR_DOC_P_BAD =
  'p > ul, p > ol, p > pre, p > blockquote, p > table, p > hr, p > h1, p > h2, p > h3, p > p, p > div';
const TR_DOC_BLOCK_TAGS = /^(P|UL|OL|PRE|BLOCKQUOTE|TABLE|HR|H[1-6]|DIV)$/;

const trDocWrapLoose = (s) => {
  let run = [];
  const flush = () => {
    const blank = run.every((n) => n.nodeType === 3 && !n.textContent.trim());
    if (run.length && !blank) {
      const p = document.createElement('p');
      run[0].before(p);
      p.append(...run);
    }
    run = [];
  };
  [...s.childNodes].forEach((n) => {
    if (n.nodeType === 1 && TR_DOC_BLOCK_TAGS.test(n.nodeName)) flush();
    else run.push(n);
  });
  flush();
};

const trDocNormalizeBlocks = () => {
  const s = trDocSurface();
  const bad = new Set(
    [...s.querySelectorAll(TR_DOC_P_BAD)].map((n) => n.parentElement),
  );
  const sel = getSelection();
  const { anchorNode: an, anchorOffset: ao, focusNode: fn, focusOffset: fo } =
    sel;
  const next = an === s ? s.childNodes[ao] : null;
  bad.forEach((p) => p.replaceWith(...p.childNodes));
  trDocWrapLoose(s);
  if (next?.parentNode) {
    sel.setPosition(
      next.parentNode,
      [...next.parentNode.childNodes].indexOf(next),
    );
  } else if (an && fn && s.contains(an) && s.contains(fn)) {
    sel.setBaseAndExtent(an, ao, fn, fo);
  }
};

// ── Colagem e gatilhos markdown digitados ──

const TR_DOC_MD_HINT =
  /^(#{1,6}\s|\s*[-*+]\s|\s*\d+\.\s|>\s|```|\|.+\|)|\*\*.+\*\*|\[.+\]\(.+\)/m;

const trDocInPre = () => {
  const node = getSelection().anchorNode;
  return !!(
    node && (node.nodeType === 1 ? node : node.parentElement)?.closest('pre')
  );
};

const trDocPasteText = (text) => {
  if (!text) return;
  const s = trDocSurface();
  s.focus();
  if (!trDocInPre() && TR_DOC_MD_HINT.test(text)) {
    document.execCommand('insertHTML', false, noteMdToHtml(text));
  } else if (trDocInPre() || !text.includes('\n')) {
    document.execCommand('insertText', false, text);
  } else {
    text.split('\n').forEach((line, i) => {
      if (i) document.execCommand('insertParagraph');
      if (line) document.execCommand('insertText', false, line);
    });
  }
  trDocMarkDirty();
};

const TR_DOC_BLOCK_START = [
  [/^#{1,3}$/, (m) => `h${m.length}`],
  [/^[-*+]$/, () => 'ul'],
  [/^\d+\.$/, () => 'ol'],
  [/^>$/, () => 'quote'],
  [/^\[ ?\]$/, () => 'task'],
];

const trDocTextBeforeCaret = () => {
  const sel = getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return null;
  const block = trDocCaretEl()?.closest('p,div');
  if (!block || block === trDocSurface()) return null;
  const r = document.createRange();
  r.selectNodeContents(block);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return { block, text: r.toString() };
};

const trDocEraseBeforeCaret = (text) => {
  for (let i = 0; i < text.length; i++) document.execCommand('delete');
};

const trDocOnSpace = (e) => {
  const ctx = trDocTextBeforeCaret();
  if (!ctx) return;
  const hit = TR_DOC_BLOCK_START.find(([re]) => re.test(ctx.text));
  if (!hit) return;
  e.preventDefault();
  trDocEraseBeforeCaret(ctx.text);
  trDocFormat(hit[1](ctx.text));
};

const trDocOnEnterTrigger = (e) => {
  const ctx = trDocTextBeforeCaret();
  if (!ctx || ctx.block.textContent !== ctx.text) return false;
  const kind = ctx.text.startsWith('```')
    ? 'codeblock'
    : ctx.text === '---'
    ? 'hr'
    : '';
  if (!kind) return false;
  e.preventDefault();
  trDocEraseBeforeCaret(ctx.text);
  trDocFormat(kind);
  return true;
};

const trDocExitPre = (pre) => {
  while (pre.lastChild?.nodeName === 'BR') pre.lastChild.remove();
  const p = document.createElement('p');
  p.innerHTML = '<br>';
  pre.after(p);
  getSelection().setPosition(p, 0);
  trDocMarkDirty();
};

const trDocOnEnterInPre = (e, pre) => {
  const tail = pre.lastChild;
  const prev = tail?.previousSibling;
  if (tail?.nodeName !== 'BR' || prev?.nodeName !== 'BR') return;
  const sel = getSelection();
  if (!sel.isCollapsed) return;
  const r = document.createRange();
  r.selectNodeContents(pre);
  r.setStart(sel.anchorNode, sel.anchorOffset);
  if (r.toString() !== '') return;
  e.preventDefault();
  trDocExitPre(pre);
};

const trDocOnEnter = (e) => {
  const el = trDocCaretEl();
  if (!el || e.shiftKey) return;
  const pre = el.closest('pre');
  if (pre) return trDocOnEnterInPre(e, pre);
  const quote = el.closest('blockquote');
  if (quote && !quote.textContent.trim()) {
    e.preventDefault();
    return document.execCommand('outdent');
  }
  const li = el.closest('li');
  if (li && !li.textContent.replace(/\s+/g, '') && trDocLiHasCheckbox(li)) {
    li.innerHTML = '<br>';
    getSelection().setPosition(li, 0);
  }
  trDocOnEnterTrigger(e);
};

const trDocNextCell = (cell, back) => {
  const cells = [...cell.closest('table').querySelectorAll('th,td')];
  const next = cells[cells.indexOf(cell) + (back ? -1 : 1)];
  if (!next) return;
  getSelection().selectAllChildren(next);
  getSelection().collapseToEnd();
};

const trDocOnTab = (e) => {
  const el = trDocCaretEl();
  if (!el) return;
  const cell = el.closest('td,th');
  if (cell) {
    e.preventDefault();
    return trDocNextCell(cell, e.shiftKey);
  }
  if (el.closest('li')) {
    e.preventDefault();
    return trDocExec(e.shiftKey ? 'outdent' : 'indent');
  }
  if (el.closest('pre')) {
    e.preventDefault();
    trDocExec('insertText', '  ');
  }
};

const TR_DOC_SHORTCUTS = {
  b: () => trDocFormat('bold'),
  i: () => trDocFormat('italic'),
  k: () => trDocFormat('link'),
  e: () => trDocFormat('code'),
};

const trDocOnModKey = (e) => {
  const key = e.key.toLowerCase();
  if (key === 'z') {
    e.preventDefault();
    return trDocExec(e.shiftKey ? 'redo' : 'undo');
  }
  if (key === 's') {
    e.preventDefault();
    return trilhaDocSave();
  }
  const run = TR_DOC_SHORTCUTS[key];
  if (run && !e.shiftKey && !e.altKey) {
    e.preventDefault();
    run();
  }
};

// ── Eventos (ligados uma vez no load) ──

document.addEventListener('selectionchange', () => {
  if (!trilhaDoc.open) return;
  const sel = getSelection();
  if (!sel.rangeCount || !trDocSurface().contains(sel.anchorNode)) return;
  trilhaDoc.range = sel.getRangeAt(0).cloneRange();
});

document.addEventListener('selectionchange', () => {
  if (!trilhaDoc.open) return;
  requestAnimationFrame(trDocFmtRefresh);
});

document.addEventListener('keydown', (e) => {
  if (!trilhaDoc.open) return;
  if (e.key === 'Escape') {
    const otherModals = document.querySelector(
      '#modal-overlay.visible, .app-modal-overlay.visible, ' +
      '#trilha-macro-pop:not([hidden])',
    );
    if (otherModals) return;
    e.preventDefault();
    closeTrilhaDoc();
  }
});

const trDocSurfaceEl = trDocSurface();
if (trDocSurfaceEl) {
  trDocSurfaceEl.addEventListener('input', (e) => {
    trDocNormalizeBlocks();
    trDocEnsureBlock();
    trDocMarkDirty();
    trDocTaskOnInput(e);
  });
  trDocSurfaceEl.addEventListener('change', trDocMarkDirty);
  trDocSurfaceEl.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain');
    if (text === undefined) return;
    e.preventDefault();
    trDocPasteText(text);
  });
  trDocSurfaceEl.addEventListener('keydown', (e) => {
    if (!trilhaDoc.open || e.isComposing) return;
    if (e.ctrlKey || e.metaKey) return trDocOnModKey(e);
    if (e.key === ' ') trDocOnSpace(e);
    else if (e.key === 'Enter') trDocOnEnter(e);
    else if (e.key === 'Tab') trDocOnTab(e);
  });
  trDocSurfaceEl.addEventListener('click', (e) => {
    if (e.target.tagName !== 'IMG') return;
    getSelection().selectAllChildren(e.target.parentElement);
  });
  trDocTextarea().addEventListener('input', trDocMarkDirty);
  trDocTextarea().addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      trilhaDocSave();
    }
  });
  $('trilha-doc-fmt-bar').addEventListener('mousedown', (e) =>
    e.preventDefault());
  $('trilha-doc-fmt-bar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fmt]');
    if (btn) trDocFormat(btn.dataset.fmt);
  });
  hydrateIcons($('trilha-stage-doc'));
}

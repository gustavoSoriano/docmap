// ════ Fontes — cabeçalho do tema: título, tags, guardrails, prompts ════

const SRC_ROLE_PREFIX = { recorder: 'registro:', consumer: 'consumo:' };
const SRC_ROLE_LABEL = { recorder: 'registro', consumer: 'consumo', both: 'ambos' };

// "consumo: texto" → { role: 'consumer', text: 'texto' }. Sem prefixo = ambos.
const srcSplitGuardrail = (raw) => {
  const lower = raw.toLowerCase();
  for (const [role, prefix] of Object.entries(SRC_ROLE_PREFIX)) {
    if (lower.startsWith(prefix)) return { role, text: raw.slice(prefix.length).trim() };
  }
  return { role: 'both', text: raw };
};

const srcJoinGuardrail = (role, text) =>
  role === 'both' ? text : `${SRC_ROLE_PREFIX[role]} ${text}`;

const srcGuardrailRow = (g, locked) =>
  `<li class="src-guard ${locked ? 'locked' : ''}">
    <span class="chip">${escHtml(SRC_ROLE_LABEL[g.role])}</span>
    <span class="src-guard-text">${escHtml(g.text)}</span>
    ${locked ? `<span class="chip" title="Regra fixa do docmap: não pode ser removida nem editada">${ICON('lock')} travado</span>` : ''}
  </li>`;

const renderSourceGuardrails = (t) => {
  const locked = (t.lockedGuardrails?.recorder || []).map((text) => ({ role: 'recorder', text }));
  const editable = (t.guardrails || []).map(srcSplitGuardrail);
  $('src-guardrails').innerHTML =
    locked.map((g) => srcGuardrailRow(g, true)).join('') +
    (editable.length
      ? editable.map((g) => srcGuardrailRow(g, false)).join('')
      : '<li class="src-muted">Nenhum guardrail editável.</li>');
};

const renderSourceHead = () => {
  const t = currentSourceTopic;
  $('src-title').textContent = t.title;
  $('src-desc').textContent = t.description || '';
  $('src-desc').hidden = !t.description;
  $('src-tags').innerHTML = (t.tags || []).length
    ? t.tags.map((tag) => `<span class="chip">${ICON('tag')}${escHtml(tag)}</span>`).join('')
    : '<span class="src-muted">Sem tags</span>';
  renderSourceGuardrails(t);
};

const SRC_PROMPT_OK = {
  recorder: 'Prompt de registro copiado: cole na IA que vigia as fontes',
  consumer: 'Prompt de consumo copiado: cole nas sessões do tema',
};

const copySourcePrompt = async (role) => {
  if (!currentSourceTopic) return;
  try {
    const md = await srcApi(srcTopicPath(currentSourceTopic.id, `/prompt?role=${role}`));
    await navigator.clipboard.writeText(md);
    toast(SRC_PROMPT_OK[role]);
  } catch (err) {
    srcFail('Não consegui copiar o prompt', err);
  }
};

const deleteCurrentSourceTopic = async () => {
  const t = currentSourceTopic;
  if (!t) return;
  const ok = await confirmDialog(
    `Excluir "${t.title}", as fontes e todo o histórico de registros?`,
    { okLabel: 'Excluir', danger: true },
  );
  if (!ok) return;
  try {
    await srcApi(srcTopicPath(t.id), { method: 'DELETE' });
    toast('Tema excluído');
    showSourcesEmpty();
    await loadSources();
  } catch (err) {
    srcFail('Não consegui excluir o tema', err);
  }
};

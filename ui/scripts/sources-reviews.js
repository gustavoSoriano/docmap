// ════ Fontes — parecer (veredito do humano sobre registros) ════
// Só o humano grava (esta UI fala com :3333). Parecer não edita registro:
// só o anota. Mudar de ideia = parecer novo que substitui o antigo.

let srcReviewSupersedes = null;

const srcReviewRow = (r, byId, reviewById) => {
  const obsolete = r.status === 'obsolete';
  const cites = r.entryIds.map((id) => {
    const e = byId.get(id);
    return srcJumpBtn('entry', id, 'arrow-down', e ? srcClip(e.summary, 48) : 'registro');
  }).join('');
  const next = r.supersededBy && reviewById.get(r.supersededBy);
  const prev = r.supersedes && reviewById.get(r.supersedes);
  return `<li class="src-review ${obsolete ? 'obsolete' : ''}" id="src-review-${escHtml(r.id)}" tabindex="-1">
    <time class="src-entry-time" datetime="${escHtml(r.at)}">${escHtml(srcTime(r.at))}</time>
    <div class="src-entry-main">
      <div class="src-entry-top">
        <span class="src-review-kind">${ICON('user')}<span>parecer</span></span>
        <span class="status ${obsolete ? '' : 'ok'}">${obsolete ? 'obsoleto' : 'vigente'}</span>
      </div>
      <p class="src-review-verdict">${escHtml(r.verdict)}</p>
      ${r.comment ? `<p class="src-review-comment">${escHtml(r.comment)}</p>` : ''}
      <div class="src-entry-meta">
        <span class="src-muted">sobre:</span>${cites}
        ${next ? srcJumpBtn('review', next.id, 'arrow-right', `substituído por: ${srcClip(next.verdict)}`) : ''}
        ${prev ? srcJumpBtn('review', prev.id, 'arrow-left', `substitui: ${srcClip(prev.verdict)}`) : ''}
        ${obsolete ? '' : `<button class="ghost-btn" onclick="openSourceReviewModal(null, '${escHtml(r.id)}')">${ICON('rotate-ccw')}<span>Substituir parecer</span></button>`}
      </div>
    </div>
  </li>`;
};

const renderSourceReviewPicker = (checked) => {
  const current = srcEntries.filter((e) => e.status === 'current');
  $('src-r-entries').innerHTML = current.map((e) => {
    const source = srcSourceById(e.sourceId);
    return `<label class="src-pick">
      <input type="checkbox" value="${escHtml(e.id)}" ${checked.has(e.id) ? 'checked' : ''}>
      ${srcKindLogo(source?.kind)}
      <span class="src-pick-text"><span>${escHtml(e.summary)}</span>
        <span class="src-muted">${escHtml(source?.title || 'fonte removida')} · ${escHtml(srcTime(e.at))} · ${escHtml(e.day)}</span></span>
    </label>`;
  }).join('') || '<div class="src-muted">Nenhum registro vigente neste tema.</div>';
};

// De um registro (origem já marcada) ou substituindo um parecer existente.
const openSourceReviewModal = (entryId, supersedesId) => {
  const old = supersedesId ? srcReviews.find((r) => r.id === supersedesId) : null;
  srcReviewSupersedes = old ? old.id : null;
  const checked = new Set(old ? old.entryIds : entryId ? [entryId] : []);
  $('src-review-modal-title').textContent = old ? 'Substituir parecer' : 'Novo parecer';
  $('src-r-supersedes').hidden = !old;
  $('src-r-supersedes').textContent = old ? `Substitui o parecer "${old.verdict}" (que fica obsoleto).` : '';
  $('src-r-verdict').value = old ? old.verdict : '';
  $('src-r-comment').value = old ? old.comment : '';
  srcModalError('src-review-error', '');
  renderSourceReviewPicker(checked);
  $('src-review-overlay').classList.add('visible');
  setTimeout(() => $('src-r-verdict').focus(), 0);
};

const closeSourceReviewModal = (e) => {
  if (e && e.target !== $('src-review-overlay')) return;
  $('src-review-overlay').classList.remove('visible');
};

const saveSourceReviewFromModal = async (e) => {
  e.preventDefault();
  if (!currentSourceTopic) return;
  const entryIds = [...document.querySelectorAll('#src-r-entries input:checked')].map((i) => i.value);
  const body = {
    entryIds,
    verdict: $('src-r-verdict').value,
    comment: $('src-r-comment').value,
    ...(srcReviewSupersedes ? { supersedes: srcReviewSupersedes } : {}),
  };
  try {
    await srcApi(srcTopicPath(currentSourceTopic.id, '/reviews'), { method: 'POST', body });
    $('src-review-overlay').classList.remove('visible');
    toast(srcReviewSupersedes ? 'Parecer substituído' : 'Parecer registrado');
    await refreshSourceTopic();
  } catch (err) {
    console.error('Fontes: falha ao gravar parecer', err);
    srcModalError('src-review-error', err.message);
  }
};

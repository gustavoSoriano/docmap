// ════ Estudo — chamadas ao servidor e gravação do progresso ════
// O progresso local é a verdade da tela: aplica na hora e grava em seguida.

const studyJson = async (url, init) => {
  const res = await fetch(url, init);
  if (!res.ok) {
    const err = new Error(`${(init && init.method) || 'GET'} ${url} → ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
};

const studyFetchList = () => studyJson('/study');
const studyFetchDetail = (id) => studyJson('/study/' + id);

const studyPutProgress = (id, sectionId, patch, keepalive = false) =>
  studyJson(`/study/${id}/progress/${sectionId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
    keepalive,
  });

// sectionId → { id: sessão, patch, timer }
const studyPending = new Map();

const studyFlush = async (sectionId, keepalive = false) => {
  const entry = studyPending.get(sectionId);
  if (!entry) return;
  clearTimeout(entry.timer);
  studyPending.delete(sectionId);
  try {
    await studyPutProgress(entry.id, sectionId, entry.patch, keepalive);
  } catch (err) {
    console.error('Estudo: falha ao salvar o progresso', err);
    toast('Não consegui salvar o seu progresso');
    // devolve à fila: a próxima gravação leva junto o que ficou para trás
    const later = studyPending.get(sectionId);
    studyPending.set(sectionId, {
      id: entry.id,
      patch: { ...entry.patch, ...(later ? later.patch : {}) },
      timer: later ? later.timer : null,
    });
  }
};

const studyFlushAll = (keepalive = false) =>
  Promise.all([...studyPending.keys()].map((id) => studyFlush(id, keepalive)));

// Aplica na tela já e grava: digitando, com 350 ms de folga; mudança de passo, na hora.
const studySaveProgress = (sectionId, patch, immediate = false) => {
  const section = studyState.data.sections.find((s) => s.id === sectionId);
  Object.assign(section.progress, patch);
  const entry = studyPending.get(sectionId) || { id: studyState.id, patch: {}, timer: null };
  clearTimeout(entry.timer);
  entry.patch = { ...entry.patch, ...patch };
  studyPending.set(sectionId, entry);
  if (immediate) return studyFlush(sectionId);
  entry.timer = setTimeout(() => studyFlush(sectionId), 350);
  return Promise.resolve();
};

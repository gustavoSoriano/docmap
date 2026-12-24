// ════ Trilhas — atividade em sessões de trabalho ════
// O log cru de eventos vira sessões: mesmo autor + pausa < 45 min. Cada
// sessão tem cabeçalho com avatar, intervalo e contagem. Eventos com bloco
// levam ao bloco; novos desde a última visita ganham destaque.

let trilhaEventsCache = null; // null = nunca carregado
let trilhaEventsFor = null; // id da trilha do cache
let trActivityAuthor = 'all';
let trActivityTrilha = null;
let trCollapsedSessions = new Set();

const TR_SESSION_GAP_MS = 45 * 60 * 1000;

const TR_EVENT_TEXT = {
  'trilha.created': () => 'Trilha criada',
  'trilha.updated': (e) => `Trilha atualizada${e.detail ? ` (${e.detail})` : ''}`,
  'memory.updated': (e) => `Memória atualizada${e.detail ? ` (${e.detail})` : ''}`,
  'node.created': (e) => `Bloco criado: ${e.nodeTitle || ''}`,
  'node.updated': (e) => `Bloco editado: ${e.nodeTitle || ''}`,
  'node.status': (e) => `${e.nodeTitle || 'Bloco'}: ${e.detail || ''}`,
  'node.result': (e) => `Relatório em: ${e.nodeTitle || ''}`,
  'node.claim': (e) => `${e.nodeTitle || 'Bloco'} assumido`,
  'node.takeover': (e) =>
    `${e.nodeTitle || 'Bloco'} tomado${e.detail ? ` (${e.detail})` : ''}`,
  'node.release': (e) => `Trava liberada: ${e.nodeTitle || ''}`,
  'edge.created': (e) => `Seta: ${e.detail || ''}`,
  'edge.removed': (e) => `Seta removida: ${e.detail || ''}`,
  'sticky.created': (e) => `Sticker criado: ${(e.nodeTitle || '').slice(0, 60)}`,
  'sticky.updated': (e) => `Sticker editado: ${(e.nodeTitle || '').slice(0, 60)}`,
  'sticky.removed': (e) => `Sticker removido: ${(e.nodeTitle || '').slice(0, 60)}`,
  'signal.created': (e) =>
    `Bandeira aberta${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}: ${e.detail || ''}`,
  'signal.resolved': (e) =>
    `Bandeira resolvida${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}: ${e.detail || ''}`,
  'signal.reopened': (e) =>
    `Bandeira reaberta${e.nodeTitle ? ` em ${e.nodeTitle}` : ''}`,
  'ref.added': (e) =>
    `Anexado${e.nodeTitle ? `: ${e.nodeTitle}` : ''}${e.detail ? ` (${e.detail})` : ''}`,
  'ref.removed': (e) => `Desanexado${e.nodeTitle ? `: ${e.nodeTitle}` : ''}`,
  'macro.run': (e) => `Macro ${e.nodeTitle || ''}: ${e.detail || ''}`,
  'layout.applied': (e) => `Blocos organizados (${e.detail || ''})`,
};

const TR_EVENT_ICON = {
  'trilha.created': 'flag',
  'trilha.updated': 'pencil',
  'memory.updated': 'notebook',
  'node.created': 'plus',
  'node.updated': 'pencil',
  'node.status': 'refresh-cw',
  'node.result': 'check-circle',
  'node.claim': 'lock',
  'node.takeover': 'lock',
  'node.release': 'unlink',
  'edge.created': 'git-branch',
  'edge.removed': 'unlink',
  'sticky.created': 'sticky',
  'sticky.updated': 'sticky',
  'sticky.removed': 'trash',
  'signal.created': 'alert-circle',
  'signal.resolved': 'check-circle',
  'signal.reopened': 'alert-circle',
  'ref.added': 'link',
  'ref.removed': 'unlink',
  'macro.run': 'play',
  'layout.applied': 'move',
};

const trilhaEventIcon = (type) => TR_EVENT_ICON[type] || 'circle';
const trilhaEventAuthor = (e) => e.by || 'sistema';
const trilhaEventText = (e) =>
  (TR_EVENT_TEXT[e.type] || (() => e.type))(e);

// ── Sessões: função pura ──
// Recebe eventos DESC (servidor) e devolve sessões DESC; dentro da sessão os
// eventos ficam em ordem cronológica para contar a história do trabalho.
const groupTrilhaSessions = (events) => {
  const asc = [...events].sort((a, b) =>
    (a.createdAt || '').localeCompare(b.createdAt || ''));
  const sessions = [];
  let cur = null;
  for (const e of asc) {
    const author = trilhaEventAuthor(e);
    const t = new Date(e.createdAt).getTime();
    if (
      !cur || cur.author !== author ||
      t - new Date(cur.end).getTime() > TR_SESSION_GAP_MS
    ) {
      cur = {
        key: `${author}|${e.createdAt}`,
        author,
        start: e.createdAt,
        end: e.createdAt,
        events: [],
      };
      sessions.push(cur);
    }
    cur.end = e.createdAt;
    cur.events.push(e);
  }
  return sessions.reverse();
};

const trilhaIsNewSince = (e, since) =>
  since !== null && new Date(e.createdAt).getTime() > since;

// ── Carregamento ──

const trEventsSig = (list) =>
  (list || []).map((e) => `${e.id}:${e.type}`).join('|');

let trEventsSigLoaded = '';

const loadTrilhaEvents = async () => {
  const id = currentTrilhaDetail?.trilha.id;
  if (!id) return null;
  try {
    const res = await fetch(`/trilhas/${id}/events?limit=120`);
    if (!res.ok) throw new Error(await res.text());
    const list = await res.json();
    if (currentTrilhaDetail?.trilha.id !== id) return null;
    trilhaEventsCache = list;
    trilhaEventsFor = id;
    return list;
  } catch {
    return trilhaEventsFor === id ? trilhaEventsCache : null;
  }
};

// O editor do bloco pede a autoria da entrega sob demanda (sem loop: só
// dispara quando o cache está vazio e re-renderiza uma vez ao chegar).
let trEventsPending = false;
const ensureTrilhaEvents = () => {
  if (trilhaEventsCache || trEventsPending) return;
  trEventsPending = true;
  loadTrilhaEvents().finally(() => {
    trEventsPending = false;
    if (trilhaRailTab === 'node' && selectedTrilhaNodeId) renderTrilhaRail();
  });
};

// ── Controles ──

const toggleTrSession = (key) => {
  if (trCollapsedSessions.has(key)) trCollapsedSessions.delete(key);
  else trCollapsedSessions.add(key);
  const body = $('trilha-rail-body');
  if (body && trilhaRailTab === 'activity') renderTrilhaActivityBody(body);
};

const setTrActivityAuthor = (author) => {
  trActivityAuthor = author || 'all';
  const body = $('trilha-rail-body');
  if (body && trilhaRailTab === 'activity') renderTrilhaActivityBody(body);
};

// ── Formatação de tempo ──

const trActDayLabel = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Hoje';
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Ontem';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    ...(d.getFullYear() === today.getFullYear() ? {} : { year: '2-digit' }),
  });
};

const trActClock = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const trSessionRange = (s) => {
  const day = trActDayLabel(s.end);
  const a = trActClock(s.start);
  const b = trActClock(s.end);
  const sameDay = trActDayLabel(s.start) === day;
  if (!sameDay) return `${trActDayLabel(s.start)} ${a} – ${day} ${b}`;
  return a === b ? `${day} · ${a}` : `${day} · ${a}–${b}`;
};

// ── Render ──

const trActItem = (e, since) => {
  const clickable = e.nodeId && trilhaNodeById(e.nodeId);
  const tag = clickable ? 'button' : 'div';
  const attrs = clickable
    ? `type="button" onclick="focusTrilhaNode('${e.nodeId}')" title="Ir para o bloco"`
    : '';
  const isNew = trilhaIsNewSince(e, since);
  return `<${tag} class="tr-act-item${isNew ? ' is-new' : ''}" ${attrs}>
    <span class="tr-act-ico">${ICON(trilhaEventIcon(e.type))}</span>
    <div class="tr-act-main">
      <div class="tr-act-text">${escHtml(trilhaEventText(e))}</div>
      <div class="tr-act-time">${escHtml(trActClock(e.createdAt))}</div>
    </div>
    ${clickable ? `<span class="tr-act-go">${ICON('chevron-right')}</span>` : ''}
  </${tag}>`;
};

const trSessionBlock = (s, since) => {
  const collapsed = trCollapsedSessions.has(s.key);
  const count = s.events.length;
  return `<section class="tr-sess${collapsed ? ' collapsed' : ''}"
      data-session="${escHtml(s.key)}">
    <button type="button" class="tr-sess-head" aria-expanded="${!collapsed}"
      onclick="toggleTrSession('${escHtml(s.key).replace(/'/g, '&#39;')}')">
      <span class="tr-sess-chev">${ICON(collapsed ? 'chevron-right' : 'chevron-down')}</span>
      ${trAvatar(s.author)}
      <span class="tr-sess-main">
        <span class="tr-sess-name">${escHtml(s.author)}</span>
        <span class="tr-sess-range">${escHtml(trSessionRange(s))}</span>
      </span>
      <span class="tr-sess-count">${count} ${count === 1 ? 'ação' : 'ações'}</span>
    </button>
    <div class="tr-sess-body">${
    s.events.slice().reverse().map((e) => trActItem(e, since)).join('')
  }</div>
  </section>`;
};

const renderTrilhaActivityBody = (body) => {
  const id = currentTrilhaDetail?.trilha.id;
  if (!id) return;
  if (trActivityTrilha !== id) {
    trActivityTrilha = id;
    trActivityAuthor = 'all';
    trCollapsedSessions = new Set();
  }
  const events = trilhaEventsCache || [];
  if (!events.length) {
    body.innerHTML = `<div class="tr-act-empty">
      <span class="tr-act-empty-ico">${ICON('clock')}</span>
      <div class="tr-act-empty-title">Nada por aqui ainda</div>
      <div class="tr-act-empty-hint">Ações suas e da IA aparecem aqui, agrupadas por sessão.</div>
    </div>`;
    return;
  }
  const authors = trilhaEventAuthors(events);
  if (trActivityAuthor !== 'all' && !authors.includes(trActivityAuthor)) {
    trActivityAuthor = 'all';
  }
  const since = trilhaLastSeen ? new Date(trilhaLastSeen).getTime() : null;
  const filtered = trActivityAuthor === 'all'
    ? events
    : events.filter((e) => trilhaEventAuthor(e) === trActivityAuthor);
  const sessions = groupTrilhaSessions(filtered);

  let markerDone = false;
  const blocks = sessions.map((s) => {
    let marker = '';
    if (since !== null && !markerDone && s.events.some((e) => trilhaIsNewSince(e, since))) {
      marker = `<div class="tr-act-since"><span>Novas desde sua última visita</span></div>`;
      markerDone = true;
    }
    return marker + trSessionBlock(s, since);
  }).join('');

  const authorChip = (name) => {
    const on = name === trActivityAuthor;
    const label = name === 'all' ? 'Todos' : escHtml(name);
    const face = name === 'all' ? '' : trAvatar(name);
    return `<button type="button" class="tr-act-author${on ? ' on' : ''}"
      onclick="setTrActivityAuthor('${escHtml(name).replace(/'/g, '&#39;')}')">${face}<span>${label}</span></button>`;
  };

  body.innerHTML = `
    <div class="tr-act-filters" role="group" aria-label="Filtrar por autor">
      ${authorChip('all')}${authors.map(authorChip).join('')}
    </div>
    <div class="tr-act-sessions" id="trilha-activity-list">${blocks}</div>`;
  hydrateIcons(body);
};

const renderTrilhaActivity = (body) => {
  const id = currentTrilhaDetail?.trilha.id;
  if (!id) return;
  if (trilhaEventsFor === id && trilhaEventsCache) {
    renderTrilhaActivityBody(body);
    // Revalida em segundo plano: só redesenha se algo novo chegou.
    loadTrilhaEvents().then((fresh) => {
      if (!fresh) return;
      if (trEventsSig(fresh) !== trEventsSigLoaded) {
        trEventsSigLoaded = trEventsSig(fresh);
        if (trilhaRailTab === 'activity' && currentTrilhaDetail?.trilha.id === id) {
          renderTrilhaActivityBody($('trilha-rail-body'));
        }
      }
    });
    return;
  }
  body.innerHTML = '<div class="tr-rail-loading">Carregando…</div>';
  loadTrilhaEvents().then((list) => {
    if (list) trEventsSigLoaded = trEventsSig(list);
    if (trilhaRailTab === 'activity' && currentTrilhaDetail?.trilha.id === id) {
      renderTrilhaActivityBody(body);
    }
  }).catch(() => {
    if (trilhaRailTab === 'activity' && currentTrilhaDetail?.trilha.id === id) {
      body.innerHTML = '<div class="tr-rail-error">Falha ao carregar.</div>';
    }
  });
};

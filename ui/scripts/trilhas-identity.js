// ════ Trilhas — autoria: quem fez o quê, separado na hora ════
// Cada autor vira uma identidade visual: avatar com iniciais + cor própria.
// O humano ("Você") fica no âmbar reservado do app; cada agente recebe um
// matiz estável derivado do nome (mesma técnica dos agentchats: 75–330,
// fora do âmbar e do vermelho, que são de status). Tudo é função pura de
// render — o dado (by/claimedBy/updatedBy) continua vindo do servidor.

const TR_HUMAN_NAME = 'Você';

// Matiz estável por nome, entre 75 e 330: fora do âmbar (reservado ao
// humano) e do vermelho (reservado a status de perigo).
const trAuthorHue = (name) => {
  const str = String(name || '?').toLowerCase();
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 255;
  return 75 + h;
};

const trAuthorInitials = (name) => {
  const parts = String(name || '?').trim().split(/[\s_-]+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// kind: 'human' quando é o usuário da tela; 'agent' para qualquer outro nome
// (a AI API grava o nome do agente; a UI grava TR_HUMAN_NAME).
const trAuthorInfo = (name, kindHint) => {
  const clean = String(name || '').trim();
  const human = kindHint
    ? kindHint === 'human'
    : !clean || clean === TR_HUMAN_NAME;
  return {
    name: clean || TR_HUMAN_NAME,
    kind: human ? 'human' : 'agent',
    hue: human ? null : trAuthorHue(clean),
    initials: trAuthorInitials(clean || TR_HUMAN_NAME),
  };
};

// O agente genérico "IA" não tem nome próprio: usa o ícone de bot no lugar
// das iniciais para não repetir "IA IA" em avatar + rótulo.
const trIsGenericIA = (name) =>
  String(name || '').trim().toUpperCase() === 'IA';

// Só a bolinha com iniciais (presença, timeline, empilhados no header).
const trAvatar = (name, opts = {}) => {
  const a = trAuthorInfo(name, opts.kind);
  const style = a.kind === 'human' ? '' : ` style="--au-h:${a.hue}"`;
  const cls = `tr-au-face k-${a.kind}${opts.cls ? ` ${opts.cls}` : ''}`;
  const generic = a.kind === 'agent' && trIsGenericIA(a.name);
  return `<span class="${cls}${generic ? ' tr-au-bot' : ''}"${style}
    title="${escHtml(a.name)}">${
    generic ? ICON('bot') : escHtml(a.initials)
  }</span>`;
};

// Bolinha + nome — o "por quem" de bandeiras, memória, entregas e eventos.
const trByline = (name, opts = {}) => {
  const a = trAuthorInfo(name, opts.kind);
  const style = a.kind === 'human' ? '' : ` style="--au-h:${a.hue}"`;
  const generic = a.kind === 'agent' && trIsGenericIA(a.name);
  const icon = a.kind === 'human' || generic ? '' : ICON('bot', 'tr-au-kind');
  return `<span class="tr-au k-${a.kind}"${style}>${trAvatar(a.name, opts)}${
    icon
  }<span class="tr-au-name">${escHtml(a.name)}</span></span>`;
};

// Claim/reserva no cartão do mapa: pill colorida com cadeado.
const trClaimPill = (claimedBy, stale) => {
  const a = trAuthorInfo(claimedBy);
  const style = a.kind === 'human' ? '' : ` style="--au-h:${a.hue}"`;
  // "IA" genérico não repete iniciais + nome; o cadeado já abre a pílula.
  const face = a.kind === 'agent' && trIsGenericIA(a.name)
    ? ''
    : `<span class="tr-au-face k-${a.kind}">${escHtml(a.initials)}</span>`;
  return `<span class="tr-claim k-${a.kind}${stale ? ' stale' : ''}"${style}
    title="Reservado por ${escHtml(a.name)}${stale ? `: sem sinal ${stale}` : ''}">${
    ICON('lock')
  }${face}<span>${escHtml(a.name)}</span>${
    stale ? `<span class="tr-stale">${stale}</span>` : ''
  }</span>`;
};

// Presença: quem está trabalhando agora, derivado das reservas vivas.
// Devolve [{ name, nodeId, nodeTitle, stale }] — um por autor, o mais recente.
const trilhaPresence = () => {
  if (!currentTrilhaDetail) return [];
  const byName = new Map();
  currentTrilhaDetail.nodes.forEach((n) => {
    if (!n.claimedBy) return;
    const beat = n.lastHeartbeatAt || n.claimedAt || '';
    const prev = byName.get(n.claimedBy);
    if (!prev || beat > prev.beat) {
      byName.set(n.claimedBy, {
        name: n.claimedBy,
        nodeId: n.id,
        nodeTitle: n.title,
        beat,
        stale: !!trilhaStaleText(n),
      });
    }
  });
  return [...byName.values()].sort((a, b) => b.beat.localeCompare(a.beat));
};

// Autores presentes nos eventos (para o filtro da Atividade), estáveis.
const trilhaEventAuthors = (events) =>
  [...new Set(events.map((e) => e.by).filter(Boolean))];

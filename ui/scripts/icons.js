// ════ Ícones SVG do docmap (grade 24px, traço 1.75, currentColor) ════
// Linguagem visual: formas de "carta" — páginas com canto cortado, nós
// ligados por rotas, colchetes de mock. Ícones de modo ficam no topo;
// utilitários, editor e status mais abaixo.
// Uso estático: <span data-icon="map"></span>  → hidratado no load.
// Uso dinâmico: ICON('map')  → retorna o markup SVG.

const ICON_PATHS = {
  waypoints: '<circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="6" r="1.9"/><circle cx="19" cy="7" r="1.9"/><circle cx="12" cy="20" r="1.9"/><path d="m10.1 10.3-3.7-3M14.2 10.8l3.4-2.4M12 14.6v3.5"/>',
  route: '<circle cx="5.5" cy="18.5" r="2.3"/><circle cx="18.5" cy="5.5" r="2.3" fill="currentColor" fill-opacity=".25"/><path d="M7.8 18.5H15a3 3 0 0 0 0-6H9.5a3 3 0 0 1 0-6h6.7"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  study: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  code: '<path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/>',
  notebook: '<path d="M5 5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M9 13h6M9 16.5h4"/>',
  folder: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  tree: '<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>',
  highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  hash: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  'zoom-in': '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="11" x2="11" y1="8" y2="14"/><line x1="8" x2="14" y1="11" y2="11"/>',
  'zoom-out': '<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="8" x2="14" y1="11" y2="11"/>',
  'git-branch': '<line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  unlink: '<path d="m18.84 12.25 1.72-1.71a5.5 5.5 0 0 0-7.78-7.78l-1.72 1.72"/><path d="m5.17 11.75-1.71 1.71a5.5 5.5 0 0 0 7.78 7.78l1.71-1.71"/><line x1="8" x2="8" y1="2" y2="5"/><line x1="2" x2="5" y1="8" y2="8"/><line x1="16" x2="16" y1="19" y2="22"/><line x1="19" x2="22" y1="16" y2="16"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  bot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  robot: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>',
  kanban: '<rect x="3.5" y="4" width="4.8" height="16" rx="1.6"/><rect x="9.6" y="4" width="4.8" height="9.5" rx="1.6"/><rect x="15.7" y="4" width="4.8" height="12.5" rx="1.6"/>',
  minus: '<path d="M5 12h14"/>',
  maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  'scan-line': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="4" x2="20" y1="12" y2="12"/>',
  bookmark: '<path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V21L12 17.2 6.5 21z"/><circle cx="12" cy="9" r="1.2"/>',
  'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  'refresh-cw': '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h5"/>',
  'panel-right': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  'message-square': '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5V10a2.5 2.5 0 0 1-2.5 2.5H10L7 15v-2.5h-.5A2.5 2.5 0 0 1 4 10z"/><path d="M19.5 9.5a2.5 2.5 0 0 1 .5 1.5v3.5a2.5 2.5 0 0 1-2.5 2.5H17V19l-3-2.5h-3.5a2.5 2.5 0 0 1-1.4-.5"/>',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  rewind: '<polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/>',
  'fast-forward': '<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  'audio-lines': '<path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/>',
  settings: '<path d="M4 7h8.5M17 7h3M4 17h3M11.5 17H20"/><circle cx="14.7" cy="7" r="2.2"/><circle cx="9.3" cy="17" r="2.2"/>',
  paintbrush: '<path d="M2 21C14 21 18 17 20 14c2-3 0-7-2-9-2-2-6-4-9-2C7 5 3 9 3 21h-1z"/><path d="M17 13c-3 1-5 3-6 6"/>',
  bug: '<path d="M9 8.5V8a3 3 0 0 1 6 0v.5"/><path d="M7 12a5 5 0 0 1 10 0v2.5a5 5 0 0 1-10 0z"/><path d="M12 11v9M7 13.5H3.5M17 13.5h3.5M7.5 18 4.5 19.5M16.5 18l3 1.5M8 5 6.5 3.5M16 5l1.5-1.5"/>',
  skill: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="m12.9 8.3-3.2 4.1h4.2l-2.7 3.5"/>',
  macro: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="m7.5 10 2.8 2.2L7.5 14.4M13 15h3.5"/>',
  mock: '<path d="M8.5 4.5H8A2.5 2.5 0 0 0 5.5 7v2.4A2 2 0 0 1 3.8 12a2 2 0 0 1 1.7 2.6V17A2.5 2.5 0 0 0 8 19.5h.5M15.5 4.5h.5A2.5 2.5 0 0 1 18.5 7v2.4a2 2 0 0 0 1.7 2.6 2 2 0 0 0-1.7 2.6V17a2.5 2.5 0 0 1-2.5 2.5h-.5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  canvas: '<path d="M12.5 20H20"/><path d="M4 20l.9-3.6a2 2 0 0 1 .5-.9L15.8 5.1a2.1 2.1 0 0 1 3 3L8.4 18.6a2 2 0 0 1-.9.5z"/><path d="m14.5 6.5 3 3"/>',
  'panel-left': '<rect x="3" y="4" width="18" height="16" rx="2.8"/><path d="M9.5 4v16"/>',
  'chevrons-right': '<path d="m6.5 17 5-5-5-5M12.5 17l5-5-5-5"/>',
  'chevrons-left': '<path d="m17.5 17-5-5 5-5M11.5 17l-5-5 5-5"/>',

  // ── novos: utilitários, editor, status ──
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.2"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-up': '<path d="m6 15 6-6 6 6"/>',
  'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
  'arrow-down': '<path d="M12 5v14M6 13l6 6 6-6"/>',
  'arrow-up': '<path d="M12 19V5M6 11l6-6 6 6"/>',
  swap: '<path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/>',
  more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  tag: '<path d="M3.5 12.2V5.5A2 2 0 0 1 5.5 3.5h6.7a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.8l-6.7 6.7a2 2 0 0 1-2.8 0l-7-7a2 2 0 0 1-.6-1.4z"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/>',
  filter: '<path d="M3.5 5.5h17l-6.5 7.8v5.2l-4-2v-3.2z"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8-4.3-4.1 5.9-.8z"/>',
  zap: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3z"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  file: '<path d="M5 5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M14 3v4a1 1 0 0 0 1 1h4"/>',
  layers: '<path d="m12 3.5 9 4.7-9 4.7-9-4.7z"/><path d="m3 12.2 9 4.7 9-4.7M3 16.2l9 4.7 9-4.7"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.5"/>',
  'alert-circle': '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
  'x-circle': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  terminal: '<path d="m5 8 4 4-4 4M12 17h7"/>',
  database: '<ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/>',
  github: '<path d="M9.5 19c-4 1.2-4-2-5.5-2.5M15 21v-3.2c0-.9.1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.7 4.7 0 0 0-1.3-3.3 4.4 4.4 0 0 0-.1-3.3s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6.2 0C6.6 3.9 5.6 4.2 5.6 4.2a4.4 4.4 0 0 0-.1 3.3A4.7 4.7 0 0 0 4.2 10.8c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  send: '<path d="m21 3-9.5 18-2.3-7.7L1.5 11z"/><path d="m21 3-11.8 10.3"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  'list-checks': '<path d="m4 6.5 1.5 1.5L8 5.5M4 12.5 5.5 14 8 11.5M4 18.5 5.5 20 8 17.5M12 7h8.5M12 13h8.5M12 19h8.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M16 4.7a3.5 3.5 0 0 1 0 6.6M18.5 14.5A5 5 0 0 1 21.5 19v1"/>',
  sticky: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5V14l-5 5H7.5A2.5 2.5 0 0 1 5 16.5z"/><path d="M19 14h-3.5A1.5 1.5 0 0 0 14 15.5V19"/>',
  move: '<path d="M12 3v18M3 12h18M8.5 6.5 12 3l3.5 3.5M8.5 17.5 12 21l3.5-3.5M6.5 8.5 3 12l3.5 3.5M17.5 8.5 21 12l-3.5 3.5"/>',
  wand: '<path d="m5 19 9.5-9.5M14.5 9.5l2 2M15 4v3M13.5 5.5h3M19.5 10v3M18 11.5h3"/><path d="m12.8 11.2 2 2L5.7 20.3a1.4 1.4 0 0 1-2-2z"/>',
  bold: '<path d="M7 4.5h6a3.5 3.5 0 0 1 0 7H7zM7 11.5h7a3.5 3.5 0 0 1 0 7H7z"/>',
  italic: '<path d="M10 4.5h8M6 19.5h8M14.5 4.5l-5 15"/>',
  strike: '<path d="M4.5 12h15M16.5 7.2C15.8 5.9 14.2 5 12.2 5 9.6 5 8 6.3 8 8c0 1.2.8 2.1 2.2 2.7M8 16.8c.8 1.4 2.3 2.2 4.3 2.2 2.7 0 4.2-1.3 4.2-3.1 0-.6-.2-1.2-.6-1.6"/>',
  list: '<path d="M9.5 6h10.5M9.5 12h10.5M9.5 18h10.5"/><circle cx="4.8" cy="6" r="1" fill="currentColor"/><circle cx="4.8" cy="12" r="1" fill="currentColor"/><circle cx="4.8" cy="18" r="1" fill="currentColor"/>',
  'list-ordered': '<path d="M10.5 6H20M10.5 12H20M10.5 18H20M4.5 4.8 6 4v5M4.3 13.8c0-.9.7-1.4 1.5-1.4s1.4.5 1.4 1.2c0 .6-.4 1-1 1.5l-1.9 1.5h3M4.3 19.5h2.7l-1.5 1.7a1.5 1.5 0 1 1-1.2 2"/>',
  'check-square': '<rect x="3.5" y="3.5" width="17" height="17" rx="3.2"/><path d="m8 12.2 3 3L16.2 9"/>',
  quote: '<path d="M5 5v14"/><path d="M10 8h9.5M10 12h9.5M10 16h5.5"/>',
  'code-block': '<rect x="3" y="4" width="18" height="16" rx="2.8"/><path d="m9.5 10-2.5 2 2.5 2M14.5 10l2.5 2-2.5 2"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M3.5 15h17M10 4.5v15"/>',
  hr: '<path d="M4 12h16"/><path d="M8 6.5h8M8 17.5h8" opacity=".45"/>',
  heading: '<path d="M6 4.5v15M18 4.5v15M6 12h12"/>',
  reply: '<path d="m9.5 14-5-5 5-5"/><path d="M4.5 9H14a6 6 0 0 1 6 6v3.5"/>',
  shield: '<path d="M12 3 5 6v5.5c0 4.2 2.9 8 7 9.5 4.1-1.5 7-5.3 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  'bar-chart': '<path d="M4 20h16"/><path d="M7.5 16v-5M12 16V6M16.5 16v-8"/>',
  // Logos das fontes: glifos próprios e simplificados, monocromáticos
  // (currentColor), desenhados para esta grade — sem cor nem arquivo de marca.
  // Slack: quatro cápsulas em cata-vento ao redor do centro.
  'brand-slack': '<rect x="9.2" y="2.8" width="3.6" height="9" rx="1.8"/><rect x="12.2" y="9.2" width="9" height="3.6" rx="1.8"/><rect x="11.2" y="12.2" width="3.6" height="9" rx="1.8"/><rect x="2.8" y="11.2" width="9" height="3.6" rx="1.8"/>',
  // Jira: losango com o losango menor preenchido dentro.
  'brand-jira': '<path d="M12 2.8 21.2 12 12 21.2 2.8 12z"/><path d="M12 8.6 15.4 12 12 15.4 8.6 12z" fill="currentColor"/>',
  // Google Docs: folha com canto dobrado preenchido e linhas de texto.
  'brand-gdocs': '<path d="M6.5 3h7.5l4.5 4.5V21h-12z"/><path d="M14 3v4.5h4.5" fill="currentColor" fill-opacity=".35"/><path d="M9 11.5h6.5M9 14.5h6.5M9 17.5h4"/>',
  // Google Sheets: folha com canto dobrado e uma tabela 2x2.
  'brand-gsheets': '<path d="M6.5 3h7.5l4.5 4.5V21h-12z"/><path d="M14 3v4.5h4.5" fill="currentColor" fill-opacity=".35"/><rect x="8.8" y="10.8" width="7.4" height="7" rx=".6"/><path d="M8.8 14.3h7.4M12.5 10.8v7"/>',
  // Grid (arquivos do MELI): sem logo público conhecido; quadro com treliça.
  'brand-grid': '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
  // Outro: quadro com seta saindo (fonte genérica com link).
  'source-other': '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m9.5 14.5 5-5M10.5 9.5h4v4"/>',
  // Fontes: antena de sinais chegando (modo Fontes)
  rss: '<path d="M5 11a8 8 0 0 1 8 8"/><path d="M5 4.5A14.5 14.5 0 0 1 19.5 19"/><circle cx="6" cy="18" r="1.6" fill="currentColor"/>',
};

const ICON = (name, cls = '') =>
  `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name] || ''}</svg>`;

const hydrateIcons = (root = document) => {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.hydrated) return;
    el.innerHTML = ICON(el.dataset.icon);
    el.dataset.hydrated = '1';
  });
};

document.addEventListener('DOMContentLoaded', () => hydrateIcons());

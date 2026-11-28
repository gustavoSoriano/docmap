// ════ Sistema — update, backup, restore ════

let updateInfo = null;

// Abre URL externa no navegador padrão do SO
// (webview não suporta window.open — endpoint do servidor faz `open`/`xdg-open`/`start`)
const openExternalUrl = (url) =>
  fetch('/system/open-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  }).catch((err) => console.error('open-url failed:', err));

const initSystem = async () => {
  try {
    const res = await fetch('/system');
    const data = await res.json();
    updateInfo = data.update;
    if (updateInfo?.available) showUpdateBanner(updateInfo);
  } catch { /* offline — ignora */ }
};

const showUpdateBanner = (upd) => {
  $('update-text').textContent = `Nova versão ${upd.latest} disponível (você tem ${upd.current}).`;
  $('update-apply').style.display = upd.assetUrl ? 'inline-block' : 'none';
  $('update-banner').classList.add('visible');
};

const dismissUpdate = () => $('update-banner').classList.remove('visible');

const applyUpdate = async () => {
  const ok = await confirmDialog('Baixar e instalar a nova versão? O app precisará ser reiniciado.', { okLabel: 'Atualizar' });
  if (!ok) return;
  toast('Baixando atualização…');
  try {
    const res = await fetch('/system/update', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      dismissUpdate();
      await confirmDialog('Atualização instalada. Feche e abra o app novamente.', { okLabel: 'Ok' });
    } else {
      toast(data.message || 'Falha ao atualizar');
    }
  } catch { toast('Falha ao atualizar'); }
};

// ── Backup ──
const downloadBackup = async () => {
  try {
    const res  = await fetch('/system/backup', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      // modal com caminho copiável — toast some rápido demais
      // Avisos do export (ex.: conteúdo bruto de Fontes que sumiu do disco)
      // aparecem aqui, nunca só no log.
      const warnings = (data.warnings || []).length
        ? `<br><br><strong>Atenção:</strong> ${data.warnings.length} aviso(s):<br>` +
          data.warnings.map((w) => escHtml(w)).join('<br>')
        : '';
      if (warnings) console.error('Backup com avisos:', data.warnings);
      $('modal-msg').innerHTML =
        `Backup salvo com <strong>${data.entries} itens</strong> e ${data.files || 0} arquivo(s) de Fontes.${warnings}<br><br>` +
        `<code id="backup-path-text" style="word-break:break-all;font-size:12px;">${escHtml(data.path)}</code>`;
      $('modal-ok').textContent   = '⧉ Copiar caminho';
      $('modal-cancel').textContent = 'Fechar';
      $('modal-ok').classList.remove('danger');
      $('modal-overlay').classList.add('visible');
      const onEsc = (e) => { if (e.key === 'Escape') { close(); } };
      const close = () => {
        $('modal-overlay').classList.remove('visible');
        document.removeEventListener('keydown', onEsc, true);
      };
      document.addEventListener('keydown', onEsc, true);
      $('modal-ok').onclick = () => {
        copyToClipboard(data.path, 'Caminho copiado');
        close();
      };
      $('modal-cancel').onclick = () => close();
    } else {
      toast('Falha no backup');
    }
  } catch { toast('Falha no backup'); }
};

// ── Copiar bootstrap da Headless API para agentes ──
const copyHeadlessBootstrap = async () => {
  try {
    const res = await fetch('/headless/bootstrap');
    const md = await res.text();
    copyToClipboard(md, 'Headless bootstrap copiado');
  } catch { toast('Falha ao copiar bootstrap'); }
};

const triggerRestore = async () => {
  const ok = await confirmDialog('Selecionar um arquivo de backup para restaurar?\nOs dados atuais serão mesclados.', { okLabel: 'Escolher arquivo' });
  if (!ok) return;
  try {
    const res  = await fetch('/system/restore-pick', { method: 'POST' });
    if (!res.ok) {
      // O servidor explica por que recusou (ex.: caminho suspeito no backup).
      const msg = await res.text();
      console.error('Restore recusado:', msg);
      return toast(`Restore recusado: ${msg}`);
    }
    const data = await res.json();
    if (data.cancelled) return;
    if (data.ok) {
      toast(`${data.imported} itens restaurados`);
      loadNotesList();
    } else {
      toast('Falha ao restaurar');
    }
  } catch { toast('Erro ao restaurar'); }
};

document.addEventListener('DOMContentLoaded', initSystem);

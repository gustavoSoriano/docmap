// ════ Trilhas — palco: um contexto por vez, nunca overlay ════
// O palco é o centro da mesa: mapa (padrão), documento (briefing/memória)
// ou artefato (nota/skill/macro/podcast do Arsenal). Trocar de modo esconde
// o anterior sem cobri-lo — a barra de contexto sempre tem a volta ao mapa.

let trilhaStage = 'map'; // 'map' | 'doc' | 'artifact'

const TR_STAGE_PANEL = {
  map: 'trilha-stage-map',
  doc: 'trilha-stage-doc',
  artifact: 'trilha-stage-artifact',
};

const setTrilhaStage = (stage) => {
  trilhaStage = TR_STAGE_PANEL[stage] ? stage : 'map';
  Object.entries(TR_STAGE_PANEL).forEach(([key, id]) => {
    const el = $(id);
    if (el) el.hidden = key !== trilhaStage;
  });
};

// Poll de tempo real não redesenha durante interação delicada do palco.
const trilhaStageBusy = () =>
  trilhaStage === 'doc' && (trilhaDocIsOpen() && trilhaDoc.dirty);

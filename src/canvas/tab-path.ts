// Caminhos das abas no disco (funções puras). O id é validado ANTES de virar
// caminho: só `main` ou `t-<8 hex>`, então nada de `..`, `/` ou nomes livres.
//
//   <baseDir>/board.json          ← aba main (o arquivo de sempre)
//   <baseDir>/tabs.json           ← índice (ordem, títulos, último foco)
//   <baseDir>/tabs/<tabId>.json   ← demais abas
//   <baseDir>/trash/<id>-<stamp>.json ← aba excluída (nada se apaga de vez)

export const MAIN_TAB = 'main';

export const TAB_ID_RE = /^(main|t-[a-f0-9]{8})$/;

export const isTabId = (v: unknown): v is string =>
  typeof v === 'string' && TAB_ID_RE.test(v);

/** Novo id de aba (`t-` + 8 hex aleatórios). */
export const newTabId = (): string =>
  `t-${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;

export const dirOf = (path: string): string => {
  const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return i > 0 ? path.slice(0, i) : '.';
};

export interface CanvasPaths {
  /** Caminho do board.json (aba main); respeita DOCMAP_CANVAS_FILE. */
  readonly mainFile: string;
  readonly baseDir: string;
}

export const canvasPaths = (mainFile: string): CanvasPaths => ({
  mainFile,
  baseDir: dirOf(mainFile),
});

const assertTabId = (id: string): void => {
  if (!isTabId(id)) throw new Error(`id de aba inválido: ${id}`);
};

export const tabFilePath = (paths: CanvasPaths, id: string): string => {
  assertTabId(id);
  return id === MAIN_TAB ? paths.mainFile : `${paths.baseDir}/tabs/${id}.json`;
};

export const tabsDir = (paths: CanvasPaths): string => `${paths.baseDir}/tabs`;

export const tabsIndexPath = (paths: CanvasPaths): string =>
  `${paths.baseDir}/tabs.json`;

const stampOf = (iso: string): string => iso.replace(/[:.]/g, '-');

export const trashPath = (
  paths: CanvasPaths,
  id: string,
  nowIso: string,
): string => {
  assertTabId(id);
  return `${paths.baseDir}/trash/${id}-${stampOf(nowIso)}.json`;
};

export const corruptIndexPath = (paths: CanvasPaths, nowIso: string): string =>
  `${tabsIndexPath(paths)}.corrupt-${stampOf(nowIso)}`;

/** Id de aba a partir do nome de arquivo em tabs/ (null se não for aba). */
export const tabIdFromFileName = (name: string): string | null => {
  const m = /^(t-[a-f0-9]{8})\.json$/.exec(name);
  return m ? m[1] : null;
};

// Lado da chamada: 'ui' = servidor da tela (:3333), 'api' = AI API (:3334).
// Ações só humanas (excluir aba, diálogo nativo) e o transporte da tela
// (página, WS, frame) recebem 403 na AI API.

import { json } from '../server/response.ts';

export type CanvasSide = 'ui' | 'api';

export const uiOnly = (what: string): Response =>
  json({
    error: 'forbidden',
    message: `${what}: só a tela do DocMap faz isso (porta 3333).`,
  }, 403);

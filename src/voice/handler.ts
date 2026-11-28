// Ligação de voz. O mesmo handler atende a UI (:3333) e a AI API (:3334);
// o lado define quem escreve o quê:
//   ui  → abre/encerra, manda fala (áudio), avisa interrupção, toca a resposta.
//   api → ouve (long-poll) e responde (speak). Lê tudo.
// O DocMap não conhece a IA: qualquer agente com terminal entra pelo prompt.

import { badRequest } from '../server/response.ts';
import type { VoiceSide } from './http.ts';
import { apiRoutes } from './routes-api.ts';
import { readRoutes } from './routes-read.ts';
import { uiRoutes } from './routes-ui.ts';

export type { VoiceSide };

export const voiceHandler =
  (side: VoiceSide) => async (req: Request, url: URL): Promise<Response> => {
    const seg = url.pathname.replace(/^\/voice\/?/, '').split('/')
      .filter(Boolean);
    return (await readRoutes(req, url, seg)) ??
      (await apiRoutes(req, url, seg, side)) ??
      (await uiRoutes(req, url, seg, side)) ??
      badRequest('rota de voz desconhecida');
  };

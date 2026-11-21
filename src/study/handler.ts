// Rotas do Estudo. O mesmo handler atende a UI (:3333) e a AI API (:3334);
// o lado define quem pode escrever o quê:
//   api → publica e reforça conteúdo; lê tudo (inclusive o progresso).
//   ui  → grava o próprio progresso e descarta; lê tudo.

import { badRequest } from '../server/response.ts';
import { aiRoutes } from './routes-ai.ts';
import type { StudySide } from './routes-ai.ts';
import { readRoutes } from './routes-read.ts';
import { userRoutes } from './routes-user.ts';

export type { StudySide };

export const studyHandler =
  (side: StudySide) => async (req: Request, url: URL): Promise<Response> => {
    const seg = url.pathname.replace(/^\/study\/?/, '').split('/')
      .filter(Boolean);
    return (await readRoutes(req, url, seg)) ??
      (await aiRoutes(req, seg, side)) ??
      (await userRoutes(req, seg, side)) ??
      badRequest('rota de estudo desconhecida');
  };

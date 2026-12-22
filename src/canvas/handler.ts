// Roteador do canvas. Montado na UI (:3333, side 'ui') e na AI API (:3334,
// side 'api'). Na AI API não há página, WS nem upload de frame (403/404):
// a IA lê, desenha, cria e renomeia abas; excluir aba é só do humano.

import { json } from '../server/response.ts';
import type { HandlerDeps } from '../server/types.ts';
import { serveCanvasPage } from './page.ts';
import { routeCanvasRead } from './read-routes.ts';
import { type CanvasSide, uiOnly } from './side.ts';
import { isCanvasReady } from './tab-registry.ts';
import { routeCanvasTabs } from './tab-routes.ts';
import { routeCanvasTransfer } from './transfer-routes.ts';
import { isVendorFile, serveVendorFile } from './vendor.ts';
import { routeCanvasWrite } from './write-routes.ts';
import { handleWebSocket } from './ws.ts';

const VENDOR_PREFIX = '/canvas/vendor/quickdraw/';

const notFound = (): Response => new Response('Not found', { status: 404 });

const routeScreen = (req: Request, url: URL): Response | Promise<Response> | null => {
  const { pathname } = url;
  if (req.method === 'GET' && pathname === '/canvas') return serveCanvasPage();
  if (req.method === 'GET' && pathname.startsWith(VENDOR_PREFIX)) {
    const name = pathname.slice(VENDOR_PREFIX.length);
    return isVendorFile(name) ? serveVendorFile(name) : notFound();
  }
  if (pathname === '/canvas/ws') return handleWebSocket(req, url);
  return null;
};

const isScreenPath = (pathname: string): boolean =>
  pathname === '/canvas' || pathname === '/canvas/ws' ||
  pathname.startsWith(VENDOR_PREFIX);

export const createCanvasHandler = (
  { kv }: HandlerDeps,
  side: CanvasSide = 'ui',
) =>
async (req: Request, url: URL): Promise<Response> => {
  if (isScreenPath(url.pathname)) {
    if (side !== 'ui') return uiOnly('a lousa e o WebSocket ficam na tela');
    if (!isCanvasReady() && url.pathname === '/canvas/ws') {
      return json({ error: 'canvas_not_ready' }, 503);
    }
    return await routeScreen(req, url) ?? notFound();
  }
  if (!isCanvasReady()) {
    console.error('canvas: requisição antes do boot das abas', url.pathname);
    return json({ error: 'canvas_not_ready', message: 'O canvas ainda está carregando; tente de novo.' }, 503);
  }
  const res = routeCanvasTabs(req, url, side) ??
    routeCanvasRead(req, url) ??
    routeCanvasWrite(req, url, side) ??
    routeCanvasTransfer(kv, req, url, side);
  return res ? await res : notFound();
};

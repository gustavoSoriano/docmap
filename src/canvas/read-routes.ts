// Leitura por aba (IA e tela): info, snapshot com textos e frame PNG.
// Sem `?tab=`, vale a aba em foco; toda resposta ecoa a aba usada.

import { json } from '../server/response.ts';
import { getFrame, isStale } from './frames.ts';
import { viewersOf } from './presence.ts';
import { refusal, type Target, targetOf } from './tab-target.ts';
import { vendorVersion } from './vendor.ts';

const info = (t: Target): Response => {
  const frame = getFrame(t.hub.tabId);
  return json({
    vendor: `quickdraw@${vendorVersion()}`,
    peers: viewersOf(t.hub.tabId),
    shapes: t.hub.shapeCount(),
    updatedAt: t.hub.updatedAt(),
    hasFrame: frame !== null,
    stale: frame ? isStale(frame, t.hub.updatedAt()) : false,
    broken: t.hub.broken !== null,
    ...t.echo,
  });
};

const snapshot = (t: Target): Response => {
  if (t.hub.broken) return refusal('tab_broken', t);
  return json({
    snapshot: t.hub.getSnapshot(),
    texts: t.hub.texts(),
    shapes: t.hub.shapeCount(),
    updatedAt: t.hub.updatedAt(),
    ...t.echo,
  });
};

const framePng = (t: Target): Response => {
  const frame = getFrame(t.hub.tabId);
  if (!frame) {
    return json({
      error: 'no_frame_yet',
      message:
        `Ninguém está vendo esta aba agora; use /canvas/snapshot?tab=${t.echo.tab.id} (texts) ou peça ao usuário para abri-la.`,
      ...t.echo,
    }, 404);
  }
  return new Response(frame.bytes, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store',
      'X-Canvas-Updated-At': frame.updatedAt,
      'X-Canvas-Shapes': String(t.hub.shapeCount()),
      'X-Canvas-Tab': t.echo.tab.id,
      'X-Canvas-Tab-Title': encodeURIComponent(t.echo.tab.title),
      'X-Canvas-Resolved-By': t.echo.resolvedBy,
      'X-Canvas-Focus-Tab': t.echo.focusTabId,
      'X-Canvas-Stale': isStale(frame, t.hub.updatedAt()) ? '1' : '0',
    },
  });
};

const ROUTES: Record<string, (t: Target) => Response> = {
  '/canvas/info': info,
  '/canvas/snapshot': snapshot,
  '/canvas/frame.png': framePng,
};

/** Responde as rotas de leitura; null se a rota não é daqui. */
export const routeCanvasRead = (req: Request, url: URL): Response | null => {
  const route = req.method === 'GET' ? ROUTES[url.pathname] : undefined;
  if (!route) return null;
  const t = targetOf(url.searchParams.get('tab'));
  return t instanceof Response ? t : route(t);
};

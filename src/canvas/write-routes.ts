// Escrita por aba: a IA desenha (shapes), limpa (clear, `tab` obrigatório)
// e as telas mandam o frame PNG da aba que estão vendo (só na UI :3333).

import { json } from '../server/response.ts';
import { validateFrame } from './board-validate.ts';
import { dropFrame, setFrame } from './frames.ts';
import { validateShapeInputs } from './shapes.ts';
import { getIndex } from './tab-registry.ts';
import { tabRequired } from './tab-resolve.ts';
import { notifyTabs } from './tab-state.ts';
import {
  readBody,
  refusal,
  tabErrorResponse,
  tabParam,
  targetOf,
} from './tab-target.ts';
import type { CanvasSide } from './side.ts';
import { uiOnly } from './side.ts';

const shapes = async (req: Request, url: URL): Promise<Response> => {
  const body = await readBody(req);
  if (body instanceof Response) return body;
  const param = tabParam(url, body);
  if (param instanceof Response) return param;
  const t = targetOf(param);
  if (t instanceof Response) return t;
  const parsed = validateShapeInputs(body);
  if ('error' in parsed) {
    return json({ error: 'invalid_shapes', message: parsed.error, ...t.echo }, 400);
  }
  const result = t.hub.insertShapes(parsed.shapes);
  if ('error' in result) return refusal(result.error, t);
  notifyTabs();
  return json({ ok: true, ids: result.ok, count: result.ok.length, ...t.echo });
};

const clear = (url: URL): Response => {
  const param = url.searchParams.get('tab');
  if (!param) {
    return tabErrorResponse(tabRequired('clear apaga a aba inteira', getIndex()));
  }
  const t = targetOf(param);
  if (t instanceof Response) return t;
  const result = t.hub.clearBoard();
  if ('error' in result) return refusal(result.error, t);
  dropFrame(t.hub.tabId);
  notifyTabs();
  return json({ ok: true, ...t.echo });
};

const frameUpload = async (req: Request, url: URL): Promise<Response> => {
  const param = url.searchParams.get('tab');
  if (!param) {
    return tabErrorResponse(tabRequired('o frame é de uma aba', getIndex()));
  }
  const t = targetOf(param);
  if (t instanceof Response) return t;
  if (!(req.headers.get('content-type') ?? '').startsWith('image/png')) {
    return json({ error: 'unsupported_media_type' }, 415);
  }
  const bytes = new Uint8Array(await req.arrayBuffer());
  const err = validateFrame(bytes);
  if (err) {
    const status = err === 'frame excede 8MB' ? 413 : 400;
    return json({ error: 'invalid_frame', message: err }, status);
  }
  const updatedAt = setFrame(t.hub.tabId, bytes);
  return json({ ok: true, bytes: bytes.length, updatedAt, ...t.echo });
};

/** Responde as rotas de escrita; null se a rota não é daqui. */
export const routeCanvasWrite = (
  req: Request,
  url: URL,
  side: CanvasSide,
): Promise<Response> | Response | null => {
  if (req.method !== 'POST') return null;
  if (url.pathname === '/canvas/shapes') return shapes(req, url);
  if (url.pathname === '/canvas/clear') return clear(url);
  if (url.pathname === '/canvas/frame') {
    return side === 'ui' ? frameUpload(req, url) : uiOnly('o frame vem da tela');
  }
  return null;
};

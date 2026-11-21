// Rotas de leitura: iguais na UI (:3333) e na AI API (:3334).

import { json, notFound } from '../server/response.ts';
import { toMarkdown } from './export.ts';
import { buildStudyInstruction } from './prompt.ts';
import { getSession, listSessions } from './sessions.ts';
import { streamResponse } from './stream.ts';
import { detailOf, listItemOf } from './view.ts';
import { STUDY_GLOBAL, waitForNotify } from './watch.ts';
import { text } from './http.ts';

const MAX_WAIT_SECONDS = 120;

const waitRoute = async (id: string, url: URL): Promise<Response> => {
  const since = Number(url.searchParams.get('since') ?? '0');
  const waitRaw = Number(url.searchParams.get('wait') ?? '30');
  const wait = Number.isFinite(waitRaw)
    ? Math.min(MAX_WAIT_SECONDS, Math.max(0, Math.floor(waitRaw)))
    : 30;
  const current = getSession(id);
  if (!current) return notFound();
  if (current.rev > since) return json({ changed: true, ...detailOf(current) });
  await waitForNotify(id, wait * 1000);
  const after = getSession(id);
  if (!after) return notFound();
  return after.rev > since
    ? json({ changed: true, ...detailOf(after) })
    : json({ changed: false, rev: after.rev, waitedSeconds: wait });
};

export const readRoutes = (
  req: Request,
  url: URL,
  seg: readonly string[],
): Promise<Response> | Response | null => {
  if (req.method !== 'GET') return null;
  const [first, second] = seg;
  if (seg.length === 0) return json(listSessions().map(listItemOf));
  if (first === 'prompt') return text(buildStudyInstruction());
  if (first === 'stream') return streamResponse(STUDY_GLOBAL);
  const session = getSession(first);
  if (!session) return notFound();
  if (seg.length === 1) return json(detailOf(session));
  if (second === 'wait') return waitRoute(first, url);
  if (second === 'stream') return streamResponse(first);
  if (second === 'export') return text(toMarkdown(session));
  return null;
};

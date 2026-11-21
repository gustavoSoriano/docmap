// Rotas do usuário: progresso e descarte. Só existem na UI (:3333).
// A IA lê o progresso, mas recebe 403 se tentar escrever nele.

import { json } from '../server/response.ts';
import { forbidden, readBody, storeFailure, unprocessable } from './http.ts';
import { clearProgress, removeSession, saveProgress } from './sessions.ts';
import { parseProgress } from './validate-progress.ts';
import type { StudySide } from './routes-ai.ts';

const only = 'o progresso é só do usuário (a IA apenas lê)';

export const userRoutes = async (
  req: Request,
  seg: readonly string[],
  side: StudySide,
): Promise<Response | null> => {
  const [id, kind, sectionId] = seg;
  const save = req.method === 'PUT' && seg.length === 3 && kind === 'progress';
  const reset = req.method === 'DELETE' && seg.length === 2 &&
    kind === 'progress';
  const drop = req.method === 'DELETE' && seg.length === 1;
  if (!save && !reset && !drop) return null;
  if (side !== 'ui') return forbidden(only);

  if (drop) return json({ ok: removeSession(id) });

  if (reset) {
    const result = clearProgress(id);
    if (!result.ok) return storeFailure(result.code, result.detail);
    return json({ rev: result.value.rev });
  }

  const body = await readBody(req);
  if (!body.ok) return body.res;
  const parsed = parseProgress(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const result = saveProgress(id, sectionId, parsed.value);
  if (!result.ok) return storeFailure(result.code, result.detail);
  return json({
    progress: result.value.progress,
    rev: result.value.session.rev,
  });
};

// Rotas da IA: publicar e reforçar conteúdo. Só existem na AI API (:3334).
// A UI recebe 403: quem escreve conteúdo é a IA, nunca a tela.

import { json } from '../server/response.ts';
import { forbidden, readBody, storeFailure, unprocessable } from './http.ts';
import { appendSections, patchSection, publishSession } from './sessions.ts';
import {
  parseAddSections,
  parsePublish,
  parseSectionPatch,
} from './validate.ts';
import { deepLinkOf } from './view.ts';

export type StudySide = 'ui' | 'api';

const only = 'somente a IA escreve conteúdo (use a AI API, porta 3334)';

export const aiRoutes = async (
  req: Request,
  seg: readonly string[],
  side: StudySide,
): Promise<Response | null> => {
  const [id, kind, sectionId] = seg;
  const publish = req.method === 'POST' && seg.length === 0;
  const add = req.method === 'POST' && seg.length === 2 && kind === 'sections';
  const edit = req.method === 'PUT' && seg.length === 3 && kind === 'sections';
  if (!publish && !add && !edit) return null;
  if (side !== 'api') return forbidden(only);

  const body = await readBody(req);
  if (!body.ok) return body.res;

  if (publish) {
    const parsed = parsePublish(body.value);
    if (!parsed.ok) return unprocessable(parsed.problems);
    const result = publishSession(parsed.value);
    if (!result.ok) return storeFailure(result.code, result.detail);
    const s = result.value;
    return json({
      id: s.id,
      title: s.title,
      rev: s.rev,
      sections: s.order,
      deepLink: deepLinkOf(s.id),
    }, 201);
  }

  if (add) {
    const parsed = parseAddSections(body.value);
    if (!parsed.ok) return unprocessable(parsed.problems);
    const result = appendSections(id, parsed.value);
    if (!result.ok) return storeFailure(result.code, result.detail);
    const { session, ids } = result.value;
    return json({
      added: ids,
      order: session.order,
      rev: session.rev,
      contentRev: session.contentRev,
    }, 201);
  }

  const parsed = parseSectionPatch(body.value);
  if (!parsed.ok) return unprocessable(parsed.problems);
  const result = patchSection(id, sectionId, parsed.value);
  if (!result.ok) return storeFailure(result.code, result.detail);
  return json({
    section: result.value.sections[sectionId],
    rev: result.value.rev,
    contentRev: result.value.contentRev,
  });
};

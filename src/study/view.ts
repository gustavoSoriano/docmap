// Como o módulo aparece para quem consome: lista leve e detalhe completo.

import { statusOf, summarize } from './progress.ts';
import type { StudySession } from './types.ts';

const UI = 'http://127.0.0.1:3333';

export const deepLinkOf = (id: string): string => `${UI}/#study/${id}`;

export const listItemOf = (s: StudySession) => {
  const { total, checked } = summarize(s);
  return {
    id: s.id,
    title: s.title,
    total,
    checked,
    rev: s.rev,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    deepLink: deepLinkOf(s.id),
  };
};

// `sections` já junta conteúdo da IA + progresso do usuário + status derivado.
export const detailOf = (s: StudySession) => ({
  id: s.id,
  title: s.title,
  rev: s.rev,
  contentRev: s.contentRev,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
  deepLink: deepLinkOf(s.id),
  sections: s.order.map((id) => ({
    ...s.sections[id],
    progress: s.progress[id],
    status: statusOf(s.sections[id], s.progress[id]),
  })),
  summary: summarize(s),
});

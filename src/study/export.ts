// Resumo em Markdown do que você pensou: perguntas, explicações e lacunas.

import { statusOf, summarize } from './progress.ts';
import type { StudySession } from './types.ts';

const SIGNAL_LABEL: Readonly<Record<string, string>> = {
  'skipped-question': 'sem pergunta',
  'short-question': 'pergunta curta',
  'peeked': 'espiou o texto',
  'pasted': 'texto colado',
  'empty-explanation': 'explicação vazia',
};

const sectionLines = (s: StudySession, id: string): string[] => {
  const section = s.sections[id];
  const p = s.progress[id];
  const status = statusOf(section, p);
  const signals = status.signals.map((k) => SIGNAL_LABEL[k] ?? k);
  const checked = p.phase === 'check';
  return [
    `## ${section.heading}${
      section.kind === 'reinforcement' ? ' (reforço)' : ''
    }`,
    `- Pergunta: ${p.skipped ? '(sem pergunta)' : p.question || '(não abriu)'}`,
    checked
      ? `- Pontos cobertos: ${p.covered.length} de ${section.keyPoints.length}`
      : '- Não conferida',
    ...(signals.length ? [`- Sinais: ${signals.join(', ')}`] : []),
    '',
    'Minha explicação:',
    p.explanation.trim() || '(vazia)',
    '',
    ...(checked
      ? [
        ...section.keyPoints.map(
          (k, i) => `- [${p.covered.includes(i) ? 'x' : ' '}] ${k}`,
        ),
        '',
      ]
      : []),
  ];
};

export const toMarkdown = (s: StudySession): string => {
  const { total, checked } = summarize(s);
  return [
    `# ${s.title}`,
    '',
    `${checked} de ${total} seções conferidas.`,
    '',
    ...s.order.flatMap((id) => sectionLines(s, id)),
  ].join('\n');
};

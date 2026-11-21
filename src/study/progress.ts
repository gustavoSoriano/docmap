// Regras puras do progresso: mescla, nota, sinais e o resumo que a IA lê.
// Nada daqui é persistido: tudo é derivado do que o usuário marcou.

import type {
  ProgressPatch,
  SectionProgress,
  StudySection,
  StudySession,
} from './types.ts';

export type Level = 'strong' | 'partial' | 'weak';

export type SectionStatus = {
  readonly phase: SectionProgress['phase'];
  readonly score: number;
  /** Só existe depois da conferência. */
  readonly level: Level | null;
  readonly missed: readonly string[];
  readonly signals: readonly string[];
};

export type Need = {
  readonly sectionId: string;
  readonly heading: string;
  readonly level: Level | null;
  readonly missed: readonly string[];
  readonly signals: readonly string[];
};

export type Summary = {
  readonly total: number;
  readonly checked: number;
  readonly needs: readonly Need[];
};

export const blankProgress = (now: string): SectionProgress => ({
  phase: 'ask',
  question: '',
  skipped: false,
  explanation: '',
  pasted: false,
  peeks: 0,
  covered: [],
  updatedAt: now,
});

export const mergeProgress = (
  prev: SectionProgress,
  patch: ProgressPatch,
  keyCount: number,
  now: string,
): SectionProgress => ({
  ...prev,
  ...patch,
  covered: patch.covered
    ? [...new Set(patch.covered.filter((i) => i < keyCount))].sort(
      (a, b) => a - b,
    )
    : prev.covered,
  updatedAt: now,
});

export const levelOf = (score: number): Level =>
  score >= 0.8 ? 'strong' : score >= 0.4 ? 'partial' : 'weak';

const words = (text: string): number =>
  (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;

// Sinais de atalho: não bloqueiam nada, só aparecem para você e para a IA.
export const signalsOf = (p: SectionProgress): readonly string[] => [
  ...(p.skipped ? ['skipped-question'] : []),
  ...(!p.skipped && p.question.trim() && words(p.question) < 3
    ? ['short-question']
    : []),
  ...(p.peeks > 0 ? ['peeked'] : []),
  ...(p.pasted ? ['pasted'] : []),
  ...(p.phase === 'check' && p.explanation.trim() === ''
    ? ['empty-explanation']
    : []),
];

export const statusOf = (
  section: StudySection,
  p: SectionProgress,
): SectionStatus => {
  const score = section.keyPoints.length
    ? p.covered.length / section.keyPoints.length
    : 0;
  const checked = p.phase === 'check';
  return {
    phase: p.phase,
    score: Math.round(score * 100) / 100,
    level: checked ? levelOf(score) : null,
    missed: checked
      ? section.keyPoints.filter((_, i) => !p.covered.includes(i))
      : [],
    signals: signalsOf(p),
  };
};

export const summarize = (session: StudySession): Summary => {
  const needs: Need[] = [];
  let checked = 0;
  for (const id of session.order) {
    const status = statusOf(session.sections[id], session.progress[id]);
    if (status.phase !== 'check') continue;
    checked += 1;
    if (status.level !== 'strong' || status.signals.length) {
      needs.push({
        sectionId: id,
        heading: session.sections[id].heading,
        level: status.level,
        missed: status.missed,
        signals: status.signals,
      });
    }
  }
  return { total: session.order.length, checked, needs };
};

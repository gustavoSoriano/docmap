// Tetos do módulo Estudo. Tudo vive em memória, então tudo tem teto.

export const LIMITS = {
  title: 120,
  sections: 40,
  heading: 120,
  bodyLines: 40,
  bodyLine: 800,
  keyPoints: 12,
  keyPoint: 200,
  reason: 240,
  question: 300,
  explanation: 6000,
  payloadBytes: 262_144,
  sessions: 20,
  idleMs: 12 * 60 * 60 * 1000,
} as const;

export const PHASES = ['ask', 'read', 'explain', 'check'] as const;

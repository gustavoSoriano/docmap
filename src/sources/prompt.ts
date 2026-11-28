// Escolhe o prompt pelo papel (?role=recorder|consumer). Puro.
// Sem `role` = recorder (o prompt que alimenta o monitor/agendador).

import { PROMPT_ROLES } from './defaults.ts';
import type { PromptRole } from './defaults.ts';
import { buildConsumerPrompt } from './prompt-consumer.ts';
import { buildRecorderPrompt } from './prompt-recorder.ts';
import type { Parsed, Source, SourceTopic } from './types.ts';

export const parsePromptRole = (raw: string | null): Parsed<PromptRole> => {
  const value = raw ?? 'recorder';
  return (PROMPT_ROLES as readonly string[]).includes(value)
    ? { ok: true, value: value as PromptRole }
    : {
      ok: false,
      problems: [`role deve ser um de: ${PROMPT_ROLES.join(', ')}`],
    };
};

export const buildSourcesPrompt = (
  role: PromptRole,
  topic: SourceTopic,
  sources: readonly Source[],
  nowMs: number,
): string =>
  role === 'consumer'
    ? buildConsumerPrompt(topic, sources, nowMs)
    : buildRecorderPrompt(topic, sources, nowMs);

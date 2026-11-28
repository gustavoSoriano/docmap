// Troca manual de status pelo humano (UI). A IA nunca chama isto: `halted` e
// `review` são estados do sistema/da IA e não podem ser escolhidos à mão.

import type { MonitorStatus } from './types.ts';

export type ManualStatus = Extract<MonitorStatus, 'active' | 'paused' | 'done'>;

export type StatusChange = {
  readonly status: ManualStatus;
  readonly reason?: string;
};

export type ParsedStatusChange =
  | { readonly ok: true; readonly value: StatusChange }
  | { readonly ok: false; readonly problem: string };

const MANUAL: readonly ManualStatus[] = ['active', 'paused', 'done'];
const MAX_REASON = 500;

export const parseStatusChange = (
  body: Record<string, unknown>,
): ParsedStatusChange => {
  const status = MANUAL.find((s) => s === body.status);
  if (!status) {
    return { ok: false, problem: 'status deve ser active, paused ou done' };
  }
  const reason = typeof body.reason === 'string'
    ? body.reason.trim().slice(0, MAX_REASON)
    : '';
  return { ok: true, value: { status, ...(reason ? { reason } : {}) } };
};

// Motivo mostrado na UI: pausa manual explica quem pausou; os demais limpam.
export const reasonFor = (change: StatusChange): string | undefined =>
  change.status === 'paused'
    ? change.reason ?? 'Pausado por você.'
    : change.status === 'done'
    ? change.reason ?? 'Concluído por você.'
    : undefined;

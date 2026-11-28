// Peças puras de validação. Nunca lançam: acumulam `problems` para virar 422.

import type { Parsed } from './types.ts';

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const done = <T>(value: T, problems: string[]): Parsed<T> =>
  problems.length ? { ok: false, problems } : { ok: true, value };

// Texto obrigatório (não vazio) com teto.
export const requiredText = (
  v: unknown,
  max: number,
  label: string,
  problems: string[],
): string => {
  if (typeof v !== 'string' || v.trim() === '') {
    problems.push(`${label} é obrigatório (texto não vazio)`);
    return '';
  }
  const value = v.trim();
  if (value.length > max) {
    problems.push(`${label} passa de ${max} caracteres (${value.length})`);
  }
  return value;
};

// Texto opcional: ausente vira ''; presente precisa ser texto dentro do teto.
export const optionalText = (
  v: unknown,
  max: number,
  label: string,
  problems: string[],
): string => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') {
    problems.push(`${label} deve ser texto`);
    return '';
  }
  const value = v.trim();
  if (value.length > max) {
    problems.push(`${label} passa de ${max} caracteres (${value.length})`);
  }
  return value;
};

export const isHttpUrl = (value: string): boolean => {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  return (protocol === 'http:' || protocol === 'https:') && hostname !== '';
};

export const httpUrl = (
  v: unknown,
  max: number,
  label: string,
  problems: string[],
): string => {
  const value = requiredText(v, max, label, problems);
  if (value && !isHttpUrl(value)) {
    problems.push(`${label} deve ser uma URL http(s) válida`);
  }
  return value;
};

// Lista de textos (guardrails, tags): cada item é texto não vazio.
export const textList = (
  v: unknown,
  maxItems: number,
  maxLen: number,
  label: string,
  problems: string[],
): readonly string[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) {
    problems.push(`${label} deve ser uma lista de textos`);
    return [];
  }
  if (v.length > maxItems) problems.push(`${label} passa de ${maxItems} itens`);
  const items = v.map((item, i) =>
    requiredText(item, maxLen, `${label}[${i}]`, problems)
  );
  return [...new Set(items.filter(Boolean))];
};

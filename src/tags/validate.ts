// Validação pura de tags de registro — nunca lançam, acumulam `problems`
// para virar 422 (padrão do módulo Fontes). Quem existe no cadastro é
// verificado em handler.ts, que tem o KV na mão.
import { normalizeTags } from './normalize.ts';

// Mesmo teto do módulo Fontes: 20 tags por registro, 60 caracteres por tag.
export const TAGS_LIMIT = 20;
export const TAG_LEN_LIMIT = 60;

export type RecordTagsParse = {
  readonly problems: readonly string[];
  readonly slugs: readonly string[];
};

// Campo ausente (undefined/null) = "não toca em tags" — é o caminho de quem
// edita um registro sem mexer nas tags.
export const parseRecordTags = (raw: unknown): RecordTagsParse => {
  if (raw === undefined || raw === null) return { problems: [], slugs: [] };
  if (!Array.isArray(raw)) {
    return { problems: ['tags deve ser uma lista de textos'], slugs: [] };
  }
  const problems: string[] = [];
  if (raw.length > TAGS_LIMIT) {
    problems.push(`tags passa de ${TAGS_LIMIT} itens (${raw.length})`);
  }
  const texts: string[] = [];
  raw.forEach((item, i) => {
    if (typeof item !== 'string') {
      problems.push(`tags[${i}] deve ser texto`);
      return;
    }
    if (item.trim() === '') return; // vazio é ruído, não erro
    if (item.length > TAG_LEN_LIMIT) {
      problems.push(
        `tags[${i}] passa de ${TAG_LEN_LIMIT} caracteres (${item.length})`,
      );
    }
    texts.push(item);
  });
  return { problems, slugs: normalizeTags(texts) };
};

// Sugestões de parecido: prefixo comum (3 letras+), um slug dentro do outro,
// ou INICIAIS das palavras ("ml" ↔ "machine-learning", "ia" ↔
// "inteligencia-artificial"). Regra simples = sugestão previsível.
export const suggestTags = (
  known: readonly string[],
  missing: readonly string[],
): Record<string, string[]> => {
  const initials = (slug: string): string =>
    slug.split('-').filter(Boolean).map((w) => w[0]).join('');
  const suggestions: Record<string, string[]> = {};
  for (const slug of missing) {
    const matches: string[] = [];
    for (const candidate of known) {
      if (candidate === slug) continue;
      if (candidate.includes(slug) || slug.includes(candidate)) {
        matches.push(candidate);
        continue;
      }
      if (initials(candidate) === slug || initials(slug) === candidate) {
        matches.push(candidate);
        continue;
      }
      const min = Math.min(slug.length, candidate.length);
      let shared = 0;
      while (
        shared < min &&
        slug[shared] === candidate[shared] &&
        shared < 12
      ) {
        shared += 1;
      }
      if (shared >= 3) matches.push(candidate);
    }
    if (matches.length) suggestions[slug] = [...new Set(matches)].slice(0, 5);
  }
  return suggestions;
};

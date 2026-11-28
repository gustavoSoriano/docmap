// Texto que vira voz: funções puras.

const MAX_PARTS = 12;
const MIN_PART = 20;

/** Tira marcação que a voz leria em voz alta (asteriscos, crases, #). */
export const speakable = (text: string): string =>
  text.replace(/[`*_#>|]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Divide a resposta em frases para sintetizar em paralelo: a primeira toca
 * enquanto as outras ainda estão sendo geradas. A primeira fica sozinha
 * mesmo se curta (é ela que define quando o usuário começa a ouvir);
 * pedaços curtos depois dela juntam com o anterior.
 */
export const splitSentences = (text: string): string[] => {
  const raw = speakable(text).split(/(?<=[.!?…;])\s+/).filter(Boolean);
  const parts: string[] = [];
  for (const piece of raw) {
    const last = parts.length - 1;
    if (last >= 1 && piece.length < MIN_PART) parts[last] += ` ${piece}`;
    else if (last >= 1 && parts[last].length < MIN_PART) {
      parts[last] += ` ${piece}`;
    } else parts.push(piece);
  }
  if (parts.length <= MAX_PARTS) return parts;
  return [
    ...parts.slice(0, MAX_PARTS - 1),
    parts.slice(MAX_PARTS - 1).join(' '),
  ];
};

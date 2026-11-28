// Onde está o modelo do whisper e o que fazer com o texto que ele devolve.

const HOME = Deno.env.get('HOME') ?? '';

const MODEL_DIRS = [
  `${HOME}/whisper-models`,
  '/opt/homebrew/share/whisper-cpp',
  '/usr/local/share/whisper-cpp',
];

export const WHISPER_INSTALL =
  'brew install whisper-cpp e baixe um modelo ggml (ex.: ggml-large-v3-turbo-q5_0.bin) ' +
  'para ~/whisper-models, ou aponte DOCMAP_WHISPER_MODEL para o arquivo.';

const listModels = async (dir: string): Promise<string[]> => {
  const found: string[] = [];
  try {
    for await (const e of Deno.readDir(dir)) {
      if (e.isFile && /^ggml-.*\.bin$/.test(e.name)) {
        found.push(`${dir}/${e.name}`);
      }
    }
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) throw err;
  }
  return found.sort();
};

/** Env `DOCMAP_WHISPER_MODEL` ou o primeiro ggml-*.bin das pastas comuns. */
export const resolveWhisperModel = async (): Promise<string> => {
  const fromEnv = Deno.env.get('DOCMAP_WHISPER_MODEL');
  if (fromEnv) return fromEnv;
  for (const dir of MODEL_DIRS) {
    const [first] = await listModels(dir);
    if (first) return first;
  }
  throw new Error(`modelo do whisper não encontrado. ${WHISPER_INSTALL}`);
};

// Frases que o whisper inventa em silêncio/ruído (legendas de treino).
const HALLUCINATIONS = [
  /legendas? (pela|por) .*/i,
  /amara\.org/i,
  /inscreva-se/i,
];

// Confiança média (avg_logprob) medida no whisper large-v3-turbo:
// fala real ≈ -0,02; ruído rosa ≈ -0,49; bipe de 660 Hz ≈ -0,35 (ambos
// viram "E aí"). no_speech_prob não separa (fica ~0 nos três casos).
const MIN_LOGPROB = -0.8;
const MIN_LOGPROB_SHORT = -0.25;
const SHORT_WORDS = 3;

/**
 * Limpa marcações do whisper; devolve '' quando não sobra fala real ou
 * quando a frase é curta e o modelo estava inseguro (típico de ruído/eco).
 */
export const cleanTranscript = (raw: string, avgLogprob = 0): string => {
  const text = raw
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  if (HALLUCINATIONS.some((re) => re.test(text))) return '';
  if (avgLogprob < MIN_LOGPROB) return '';
  const words = text.split(' ').length;
  return words <= SHORT_WORDS && avgLogprob < MIN_LOGPROB_SHORT ? '' : text;
};

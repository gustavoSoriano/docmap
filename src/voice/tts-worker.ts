// edge-tts residente: um Python que já importou a biblioteca recebe pedidos
// por stdin (JSON por linha) e devolve o MP3 por stdout em quadros
// "cabeçalho JSON\n" + bytes. Vários pedidos em paralelo (asyncio).
// Ganha o arranque do processo (~150–300 ms por frase) e permite paralelizar
// as frases de uma resposta. O interpretador é o do próprio edge-tts
// (linha #! do executável), então serve qualquer instalação via pipx/pip.

import { EDGE_TTS_BIN } from '../config.ts';

const WORKER_PY = `
import sys, json, asyncio, edge_tts
out = sys.stdout.buffer
lock = asyncio.Lock()
async def emit(head, data=b""):
    async with lock:
        out.write((json.dumps(head) + "\\n").encode())
        if data:
            out.write(data)
        out.flush()
async def synth(req):
    rid = req["id"]
    try:
        com = edge_tts.Communicate(req["text"], req["voice"], rate=req["rate"])
        async for ch in com.stream():
            if ch["type"] == "audio" and ch["data"]:
                await emit({"id": rid, "type": "audio", "len": len(ch["data"])}, ch["data"])
        await emit({"id": rid, "type": "end"})
    except Exception as e:
        await emit({"id": rid, "type": "error", "error": repr(e)})
async def main():
    loop = asyncio.get_running_loop()
    reader = asyncio.StreamReader()
    await loop.connect_read_pipe(lambda: asyncio.StreamReaderProtocol(reader), sys.stdin)
    tasks = set()
    while True:
        line = await reader.readline()
        if not line:
            break
        t = asyncio.create_task(synth(json.loads(line)))
        tasks.add(t)
        t.add_done_callback(tasks.discard)
    if tasks:
        await asyncio.gather(*tasks)
asyncio.run(main())
`;

type Pending = {
  readonly parts: Uint8Array[];
  readonly resolve: (b: Uint8Array<ArrayBuffer>) => void;
  readonly reject: (e: Error) => void;
};

type Worker = {
  readonly proc: Deno.ChildProcess;
  readonly stdin: WritableStreamDefaultWriter<Uint8Array>;
  readonly pending: Map<string, Pending>;
};

let worker: Worker | null = null;
const enc = new TextEncoder();
const dec = new TextDecoder();

/** Interpretador do edge-tts: env, ou a linha #! do executável. */
const pythonOf = async (): Promise<string | null> => {
  const fromEnv = Deno.env.get('DOCMAP_EDGE_TTS_PYTHON');
  if (fromEnv) return fromEnv;
  if (!EDGE_TTS_BIN.includes('/')) return null;
  const head = (await Deno.readTextFile(EDGE_TTS_BIN)).split('\n', 1)[0];
  return head.startsWith('#!/') ? head.slice(2).trim().split(' ')[0] : null;
};

const concat = (parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

const failAll = (w: Worker, err: Error): void => {
  for (const p of w.pending.values()) p.reject(err);
  w.pending.clear();
};

const onFrame = (
  w: Worker,
  head: Record<string, unknown>,
  data: Uint8Array,
) => {
  const p = typeof head.id === 'string' ? w.pending.get(head.id) : undefined;
  if (!p) return;
  if (head.type === 'audio') p.parts.push(data);
  else if (head.type === 'end') {
    w.pending.delete(head.id as string);
    if (p.parts.length === 0) {
      p.reject(new Error('edge-tts não devolveu áudio'));
    } else p.resolve(concat(p.parts));
  } else {
    w.pending.delete(head.id as string);
    p.reject(new Error(`edge-tts: ${String(head.error)}`));
  }
};

/** Lê quadros "cabeçalho\n" + `len` bytes do stdout do worker. */
const readFrames = async (w: Worker): Promise<void> => {
  let buf = new Uint8Array(0);
  for await (const chunk of w.proc.stdout) {
    buf = concat([buf, chunk]);
    for (;;) {
      const nl = buf.indexOf(10);
      if (nl < 0) break;
      const head = JSON.parse(dec.decode(buf.subarray(0, nl))) as Record<
        string,
        unknown
      >;
      const len = typeof head.len === 'number' ? head.len : 0;
      if (buf.length < nl + 1 + len) break;
      onFrame(w, head, buf.slice(nl + 1, nl + 1 + len));
      buf = buf.slice(nl + 1 + len);
    }
  }
};

const spawn = (python: string): Worker => {
  const proc = new Deno.Command(python, {
    args: ['-I', '-c', WORKER_PY],
    stdin: 'piped',
    stdout: 'piped',
    stderr: 'inherit',
  }).spawn();
  const w: Worker = { proc, stdin: proc.stdin.getWriter(), pending: new Map() };
  readFrames(w).catch((err) => {
    console.error('voice: leitura do worker de TTS falhou', err);
    failAll(w, err instanceof Error ? err : new Error(String(err)));
  });
  proc.status.then((st) => {
    if (worker === w) worker = null;
    failAll(w, new Error(`worker de TTS saiu (código ${st.code})`));
  });
  return w;
};

/** Sobe o worker (se houver Python do edge-tts). `false` = usar a CLI. */
export const ensureTtsWorker = async (): Promise<boolean> => {
  if (worker) return true;
  const python = await pythonOf();
  if (!python) return false;
  worker = spawn(python);
  return true;
};

export const synthViaWorker = async (
  text: string,
  voice: string,
  rate: string,
): Promise<Uint8Array<ArrayBuffer>> => {
  if (!(await ensureTtsWorker()) || !worker) {
    throw new Error('worker de TTS indisponível');
  }
  const w = worker;
  const id = crypto.randomUUID();
  const done = new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    w.pending.set(id, { parts: [], resolve, reject });
  });
  await w.stdin.write(
    enc.encode(JSON.stringify({ id, text, voice, rate }) + '\n'),
  );
  return await done;
};

export const stopTtsWorker = (): void => {
  const w = worker;
  worker = null;
  if (!w) return;
  failAll(w, new Error('worker de TTS encerrado'));
  try {
    w.proc.kill('SIGTERM');
  } catch (err) {
    console.error('voice: falha ao encerrar worker de TTS', err);
  }
};

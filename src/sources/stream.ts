// SSE sem payload: só avisa "mudou". Quem escuta refaz o GET (fonte única).

import { watchSources } from './watch.ts';

const enc = new TextEncoder();

export const sourcesStream = (key: string): Response => {
  let off: (() => void) | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    off?.();
    clearInterval(ping);
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(enc.encode(chunk));
        } catch (err) {
          console.error('sources: stream fechado pelo cliente', err);
          stop();
        }
      };
      send('retry: 3000\n: ok\n\n');
      off = watchSources(key, () => send('event: change\ndata: {}\n\n'));
      ping = setInterval(() => send(': ping\n\n'), 20_000);
    },
    cancel: stop,
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    },
  });
};

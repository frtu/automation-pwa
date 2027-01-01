import type { FastifyReply } from 'fastify';
import { StreamEvent } from './contract.ts';

const HEARTBEAT_MS = 20_000;
const MAX_BUFFERED_BYTES = 4 * 1024 * 1024;

type Subscribe = (listener: (event: StreamEvent) => void) => Promise<() => void>;

/** Sends events until the client leaves. Runs are never affected by a client disconnecting. */
export async function openEventStream(reply: FastifyReply, subscribe: Subscribe): Promise<void> {
  const { raw } = reply;
  let isOpen = false;
  const early: string[] = [];
  const write = (text: string) => {
    if (raw.destroyed) return;
    raw.write(text);
    // A client that stopped reading would otherwise grow memory. It resynchronizes on reconnect.
    if (raw.writableLength > MAX_BUFFERED_BYTES) raw.destroy();
  };
  const unsubscribe = await subscribe((event) => {
    const frame = `event: ${event.type}\ndata: ${JSON.stringify(StreamEvent.parse(event))}\n\n`;
    if (isOpen) write(frame);
    else early.push(frame);
  });

  // Errors above still produce a normal JSON response; from here on the stream owns the socket.
  reply.hijack();
  raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-accel-buffering': 'no',
  });
  isOpen = true;
  write(`retry: 2000\n\n${early.join('')}`);
  const heartbeat = setInterval(() => write(': keep-alive\n\n'), HEARTBEAT_MS);
  const stop = () => {
    clearInterval(heartbeat);
    unsubscribe();
  };
  if (raw.destroyed) stop();
  else raw.once('close', stop);
}

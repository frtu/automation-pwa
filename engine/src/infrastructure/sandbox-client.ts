import { request } from 'node:http';
import { z } from 'zod';
import type { ToolContent } from '../tools/tool.ts';

const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;
const MAX_TOOL_MS = 30 * 60 * 1000;

/** The worker shares a UID with agent commands, so its answers are untrusted input. */
const WorkerResponse = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    content: z.array(
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('text'), text: z.string() }),
        z.object({ type: z.literal('image'), data: z.base64(), mimeType: z.string().max(100) }),
      ]),
    ),
  }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

export interface ToolExecutor {
  run(tool: string, params: unknown, signal: AbortSignal | undefined): Promise<ToolContent[]>;
}

/** Calls the sandbox worker through a Unix socket, the only link between Engine and sandbox. */
export class SandboxClient implements ToolExecutor {
  private readonly socketPath: string;

  constructor(socketPath: string) {
    this.socketPath = socketPath;
  }

  async run(tool: string, params: unknown, signal?: AbortSignal): Promise<ToolContent[]> {
    const timeout = AbortSignal.timeout(MAX_TOOL_MS);
    const text = await this.post(
      JSON.stringify({ tool, params }),
      signal ? AbortSignal.any([signal, timeout]) : timeout,
    );
    let response: z.infer<typeof WorkerResponse>;
    try {
      response = WorkerResponse.parse(JSON.parse(text));
    } catch {
      throw new Error('The sandbox returned an invalid response.');
    }
    if (!response.ok) throw new Error(response.message);
    return response.content;
  }

  private post(body: string, signal: AbortSignal): Promise<string> {
    return new Promise((resolve, reject) => {
      const fail = () =>
        reject(
          new Error(signal.aborted ? 'The tool call was stopped.' : 'The sandbox is unavailable.'),
        );
      const call = request(
        {
          socketPath: this.socketPath,
          path: '/run',
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(body),
          },
          signal,
        },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          response.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_RESPONSE_BYTES) {
              reject(new Error('The sandbox response is too large.'));
              call.destroy();
            } else chunks.push(chunk);
          });
          response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
          response.on('error', fail);
          response.on('aborted', fail);
        },
      );
      call.on('error', fail);
      call.end(body);
    });
  }
}

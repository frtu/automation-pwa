import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { FileExchange } from '../files/exchange.ts';
import { AppError } from '../infrastructure/errors.ts';
import type { Conversations } from '../orchestration/conversations.ts';
import type { ApprovalService } from '../permissions/approvals.ts';
import { Authenticator, COOKIE, COOKIE_SECONDS } from './auth.ts';
import * as contract from './contract.ts';
import { openEventStream } from './sse.ts';

export interface ServerOptions {
  accessToken: string;
  logLevel: string;
  maxUploadBytes: number;
}

export interface Services {
  conversations: Conversations;
  approvals: ApprovalService;
  files: FileExchange;
}

declare module 'fastify' {
  interface FastifyRequest {
    ownerId: string;
  }
}

/** Creates the HTTP server. Services are attached later because they share its logger. */
export function createServer(options: ServerOptions): FastifyInstance {
  return Fastify({
    logger: {
      level: options.logLevel,
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    bodyLimit: 256 * 1024,
    // Only the web container can reach the Engine, and it sets the forwarding headers.
    trustProxy: true,
    forceCloseConnections: true,
  });
}

export async function registerApi(
  app: FastifyInstance,
  options: ServerOptions,
  services: Services,
): Promise<void> {
  const { conversations, approvals, files } = services;
  const auth = new Authenticator(options.accessToken);

  await app.register(cookie);
  await app.register(multipart, {
    // The exchange enforces the exact size; this stops the parser shortly after.
    limits: { files: 1, fields: 0, parts: 1, fileSize: options.maxUploadBytes + 1024 },
    throwFileSizeLimit: false,
  });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  app.decorateRequest('ownerId', '');
  app.addHook('onSend', async (_request, reply) => {
    reply.header('cache-control', 'no-store').header('x-content-type-options', 'nosniff');
  });
  app.setNotFoundHandler((_request, reply) => {
    void reply.code(404).send(errorBody('not_found', 'Route not found.'));
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send(errorBody(error.code, error.message));
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) {
      return reply.code(429).send(errorBody('rate_limited', 'Too many requests. Try again later.'));
    }
    if (status === 413) return reply.code(413).send(errorBody('too_large', 'Request too large.'));
    if (status >= 400 && status < 500) {
      return reply.code(status).send(errorBody('invalid_request', 'The request is invalid.'));
    }
    request.log.error({ err: error }, 'Request failed');
    return reply.code(500).send(errorBody('internal', 'Internal error.'));
  });

  app.get('/health', { logLevel: 'warn', config: { rateLimit: false } }, async () =>
    output(contract.Health, { status: 'ok' }),
  );

  app.post(
    '/api/v1/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { token } = input(contract.LoginBody, request.body);
      if (!auth.isToken(token)) throw new AppError(401, 'unauthorized', 'Wrong access token.');
      reply.setCookie(COOKIE, auth.issueCookie(), {
        ...cookieOptions(request),
        maxAge: COOKIE_SECONDS,
      });
      return output(contract.AuthState, { authenticated: true });
    },
  );

  // Everything registered in this scope requires authentication.
  await app.register(
    async (api) => {
      api.addHook('onRequest', async (request) => {
        request.ownerId = auth.authenticate(request);
      });

      api.get('/auth/session', async () => output(contract.AuthState, { authenticated: true }));
      api.post('/auth/logout', async (request, reply) => {
        reply.clearCookie(COOKIE, cookieOptions(request));
        return output(contract.AuthState, { authenticated: false });
      });

      api.get('/sessions', async ({ ownerId }) =>
        output(contract.SessionList, { sessions: await conversations.list(ownerId) }),
      );
      api.post('/sessions', async (request, reply) => {
        const { title } = input(contract.CreateSessionBody, request.body ?? {});
        const session = await conversations.create(request.ownerId, title);
        return reply.code(201).send(output(contract.SessionSummary, session));
      });
      api.get<IdRoute>('/sessions/:id', async ({ params, ownerId }) =>
        output(contract.SessionDetail, await conversations.get(params.id, ownerId)),
      );
      api.post<IdRoute>('/sessions/:id/messages', async (request, reply) => {
        const { text, fileIds } = input(contract.SendMessageBody, request.body);
        await conversations.send(request.params.id, request.ownerId, text, fileIds);
        return reply.code(202).send(output(contract.Accepted, { accepted: true }));
      });
      api.post<IdRoute>('/sessions/:id/abort', async ({ params, ownerId }, reply) => {
        await conversations.abort(params.id, ownerId);
        return reply.code(202).send(output(contract.Accepted, { accepted: true }));
      });
      api.get<IdRoute>('/sessions/:id/events', async (request, reply) => {
        const { params, ownerId } = request;
        await openEventStream(reply, (listener) =>
          conversations.subscribe(params.id, ownerId, listener),
        );
      });

      api.get('/files', async () => output(contract.FileList, { files: await files.list() }));
      api.post('/files/upload', async (request, reply) => {
        const part = request.isMultipart() ? await request.file() : undefined;
        if (!part) throw new AppError(400, 'invalid_request', 'Send one file as multipart data.');
        const file = await files.upload(part.filename, part.file);
        return reply.code(201).send(output(contract.ExchangeFile, file));
      });
      api.get<IdRoute>('/files/:id/download', async ({ params }, reply) => {
        const { file, handle } = await files.openForDownload(params.id);
        void reply
          // Always a download, never rendered on this origin, whatever the agent generated.
          .header('content-type', 'application/octet-stream')
          .header('content-disposition', contentDisposition(file.name))
          .header('content-length', file.size);
        if (file.size === 0) {
          await handle.close();
          return reply.send('');
        }
        // `end` keeps the length exact if the agent appends to the file meanwhile.
        return reply.send(handle.createReadStream({ end: file.size - 1 }));
      });

      api.get('/approvals', async () =>
        output(contract.ApprovalList, { approvals: approvals.list() }),
      );
      api.post<IdRoute>('/approvals/:id/decision', async ({ params, body }) => {
        const { decision } = input(contract.ApprovalDecisionBody, body);
        return output(contract.Approval, await approvals.decide(params.id, decision));
      });
    },
    { prefix: '/api/v1' },
  );
}

interface IdRoute {
  Params: { id: string };
}

const errorBody = (code: string, message: string): contract.ErrorBody => ({
  error: { code, message },
});

/** Validates client input. Reports which fields are wrong, not their values. */
function input<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || 'body'))];
  throw new AppError(400, 'invalid_request', `Invalid value for: ${fields.join(', ')}.`);
}

/** Validates output and strips undeclared fields, so internals cannot leak by accident. */
const output = <T extends z.ZodType>(schema: T, value: z.input<T>): z.infer<T> =>
  schema.parse(value);

const cookieOptions = (request: FastifyRequest) =>
  ({
    path: '/api',
    httpOnly: true,
    sameSite: 'strict',
    secure: request.protocol === 'https',
  }) as const;

function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\w .-]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16)}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

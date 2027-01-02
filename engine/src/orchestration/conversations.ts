import { randomUUID } from 'node:crypto';
import { primaryAgent } from '../agents/primary-agent.ts';
import type { AgentEvent, AgentRuntime, AgentSession, FailureReason } from '../agents/runtime.ts';
import type {
  Approval,
  ChatMessage,
  RunStatus,
  SessionDetail,
  SessionSummary,
  StreamEvent,
} from '../api/contract.ts';
import type { FileExchange } from '../files/exchange.ts';
import { AppError } from '../infrastructure/errors.ts';
import type { Logger } from '../infrastructure/logger.ts';
import { DEFAULT_TITLE, type SessionMeta, type SessionStore } from '../sessions/session-store.ts';
import type { ToolRegistry } from '../tools/registry.ts';

const MAX_LOADED = 20;
const ATTACHMENTS = /\n\n<attached-files>\n([\s\S]*)\n<\/attached-files>$/;

/** What the owner sees. Provider details stay in the log. */
const FAILURE_TEXT: Record<FailureReason, string> = {
  authentication: 'The model provider rejected the API key. Check LLM_API_KEY in runtime/.env.',
  billing: 'The model provider account has no credit left. Add credit, then try again.',
  rate_limit: 'The model provider is limiting requests. Wait a minute, then try again.',
  overloaded: 'The model provider is having problems. Try again shortly.',
  model_not_found: 'The model provider does not offer this model. Check LLM_MODEL in runtime/.env.',
  refusal: 'The model declined this request. Try rephrasing it.',
  unreachable:
    'The model provider could not be reached. Check the connection and LLM_ALLOWED_HOSTS.',
  unknown: 'The model provider returned an error. Details are in the Engine log.',
};

interface Live {
  meta: SessionMeta;
  agent: AgentSession;
  messages: ChatMessage[];
  partial: { messageId: string; text: string } | null;
  isRunning: boolean;
  pendingApprovals: number;
  listeners: Set<(event: StreamEvent) => void>;
}

interface Dependencies {
  runtime: AgentRuntime;
  store: SessionStore;
  tools: ToolRegistry;
  files: FileExchange;
  log: Logger;
}

/** Owns loaded conversations: one run at a time each, and translation of agent events for clients. */
export class Conversations {
  private readonly deps: Dependencies;
  private readonly loaded = new Map<string, Promise<Live>>();

  constructor(deps: Dependencies) {
    this.deps = deps;
  }

  async create(ownerId: string, title?: string): Promise<SessionSummary> {
    return summary(await this.deps.store.create(ownerId, title), 'idle');
  }

  async list(ownerId: string): Promise<SessionSummary[]> {
    const sessions = await this.deps.store.list(ownerId);
    return Promise.all(
      sessions.map(async (meta) => {
        const live = await this.loaded.get(meta.id)?.catch(() => undefined);
        return summary(meta, live ? statusOf(live) : 'idle');
      }),
    );
  }

  async get(id: string, ownerId: string): Promise<SessionDetail> {
    const live = await this.load(id, ownerId);
    return { ...summary(live.meta, statusOf(live)), messages: [...live.messages] };
  }

  /** Starts a run and returns as soon as it is accepted. Progress is reported as events. */
  async send(id: string, ownerId: string, text: string, fileIds: string[]): Promise<void> {
    const live = await this.load(id, ownerId);
    const paths = await Promise.all(fileIds.map((fileId) => this.deps.files.agentPath(fileId)));
    // No await between this check and setting the flag, so two requests cannot both pass.
    if (live.isRunning) {
      throw new AppError(409, 'session_busy', 'The assistant is still working on this session.');
    }
    live.isRunning = true;
    const prompt = paths.length
      ? `${text}\n\n<attached-files>\n${paths.join('\n')}\n</attached-files>`
      : text;
    const message: ChatMessage = {
      id: randomUUID(),
      role: 'user',
      createdAt: new Date().toISOString(),
      ...splitAttachments(prompt),
    };
    live.messages.push(message);
    publish(live, { type: 'message.completed', message });
    publish(live, { type: 'agent.status', status: 'running' });
    void this.run(live, prompt, text);
  }

  async abort(id: string, ownerId: string): Promise<void> {
    const live = await this.load(id, ownerId);
    if (live.isRunning) await live.agent.abort();
  }

  /** Delivers a snapshot, then every later event, with nothing in between. */
  async subscribe(
    id: string,
    ownerId: string,
    listener: (event: StreamEvent) => void,
  ): Promise<() => void> {
    const live = await this.load(id, ownerId);
    listener({
      type: 'session.snapshot',
      status: statusOf(live),
      messages: [...live.messages],
      partial: live.partial && { ...live.partial },
    });
    live.listeners.add(listener);
    return () => live.listeners.delete(listener);
  }

  async close(): Promise<void> {
    const sessions = await Promise.allSettled(this.loaded.values());
    this.loaded.clear();
    for (const result of sessions) {
      if (result.status === 'fulfilled') result.value.agent.dispose();
    }
  }

  private async run(live: Live, prompt: string, text: string): Promise<void> {
    const { log, store } = this.deps;
    const sessionId = live.meta.id;
    log.info({ sessionId }, 'Run started');
    try {
      const { title } = live.meta;
      live.meta = {
        ...live.meta,
        title: title === DEFAULT_TITLE ? text.replace(/\s+/g, ' ').slice(0, 60) : title,
        updatedAt: new Date().toISOString(),
      };
      await store.save(live.meta);
      await live.agent.prompt(prompt);
    } catch (error) {
      log.error({ sessionId, err: error }, 'Run failed');
      publish(live, { type: 'error', code: 'internal', message: 'The run failed unexpectedly.' });
    } finally {
      live.isRunning = false;
      live.partial = null;
      publish(live, { type: 'agent.status', status: 'idle' });
      log.info({ sessionId }, 'Run finished');
    }
  }

  private async load(id: string, ownerId: string): Promise<Live> {
    // Ownership is checked on every call, including for conversations already in memory.
    const meta = await this.deps.store.get(id, ownerId);
    let entry = this.loaded.get(id);
    if (!entry) {
      await this.evictIdle();
      entry = this.loaded.get(id) ?? this.open(meta);
      // A failed load must not be cached.
      entry.catch(() => this.loaded.delete(id));
    }
    // Re-inserting keeps the map ordered by last use.
    this.loaded.delete(id);
    this.loaded.set(id, entry);
    return entry;
  }

  private async evictIdle(): Promise<void> {
    for (const [id, entry] of this.loaded) {
      if (this.loaded.size < MAX_LOADED) return;
      const live = await entry.catch(() => undefined);
      if (!live || live.isRunning || live.listeners.size > 0) continue;
      this.loaded.delete(id);
      live.agent.dispose();
    }
  }

  private async open(meta: SessionMeta): Promise<Live> {
    const { runtime, store, tools } = this.deps;
    const agent = await runtime.openSession({
      directory: store.directory(meta.id),
      agent: primaryAgent,
      tools: tools.list(),
      runTool: (name, params, signal) =>
        tools.run(name, params, {
          sessionId: meta.id,
          signal,
          onApprovalPending: (approval) => onApproval(live, approval),
          onApprovalSettled: () => onApprovalSettled(live),
        }),
    });
    // Tools only run during a prompt, so the callbacks above never see this uninitialized.
    const live: Live = {
      meta,
      agent,
      messages: agent.history().map((m) => ({ ...m, ...splitAttachments(m.text) })),
      partial: null,
      isRunning: false,
      pendingApprovals: 0,
      listeners: new Set(),
    };
    agent.subscribe((event) => this.onAgentEvent(live, event));
    return live;
  }

  private onAgentEvent(live: Live, event: AgentEvent): void {
    switch (event.type) {
      case 'text.delta': {
        if (!live.partial) {
          live.partial = { messageId: randomUUID(), text: '' };
          publish(live, { type: 'message.started', messageId: live.partial.messageId });
        }
        live.partial.text += event.delta;
        const { messageId } = live.partial;
        publish(live, { type: 'message.delta', messageId, delta: event.delta });
        break;
      }
      case 'text.end': {
        const id = live.partial?.messageId ?? randomUUID();
        live.partial = null;
        if (event.text === null) break;
        const message: ChatMessage = {
          id,
          role: 'assistant',
          text: event.text,
          attachments: [],
          createdAt: new Date().toISOString(),
        };
        live.messages.push(message);
        publish(live, { type: 'message.completed', message });
        break;
      }
      case 'tool.start':
        publish(live, { type: 'tool.started', toolCallId: event.toolCallId, tool: event.tool });
        break;
      case 'tool.end':
        publish(live, {
          type: 'tool.completed',
          toolCallId: event.toolCallId,
          tool: event.tool,
          ok: event.ok,
        });
        break;
      case 'error':
        this.deps.log.error(
          { sessionId: live.meta.id, reason: event.reason, detail: event.detail },
          'Agent error',
        );
        publish(live, {
          type: 'error',
          code: 'agent_failed',
          message: FAILURE_TEXT[event.reason],
        });
        break;
    }
  }
}

function onApproval(live: Live, approval: Approval): void {
  live.pendingApprovals += 1;
  publish(live, { type: 'approval.required', approval });
  publish(live, { type: 'agent.status', status: statusOf(live) });
}

function onApprovalSettled(live: Live): void {
  live.pendingApprovals = Math.max(0, live.pendingApprovals - 1);
  publish(live, { type: 'agent.status', status: statusOf(live) });
}

function publish(live: Live, event: StreamEvent): void {
  for (const listener of live.listeners) listener(event);
}

function statusOf(live: Live): RunStatus {
  if (!live.isRunning) return 'idle';
  return live.pendingApprovals > 0 ? 'waiting_approval' : 'running';
}

function summary(meta: SessionMeta, status: RunStatus): SessionSummary {
  const { id, title, createdAt, updatedAt } = meta;
  return { id, title, createdAt, updatedAt, status };
}

/** Separates the owner's text from the file paths added for the agent. Only names are exposed. */
function splitAttachments(prompt: string): Pick<ChatMessage, 'text' | 'attachments'> {
  const match = ATTACHMENTS.exec(prompt);
  if (!match?.[1]) return { text: prompt, attachments: [] };
  const names = match[1]
    .split('\n')
    .map((path) => (path.split('/').at(-1) ?? '').replace(/^[0-9a-f]{8}-/, ''));
  return { text: prompt.slice(0, match.index), attachments: names };
}

import { join } from 'node:path';
import {
  createAgentSession,
  createExtensionRuntime,
  ModelRuntime,
  SessionManager,
  SettingsManager,
  type AgentSession as PiSession,
  type CreateAgentSessionOptions,
  type ResourceLoader,
  type ToolDefinition,
} from '@earendil-works/pi-coding-agent';
import type { Config } from '../config/config.ts';
import { ConfigError } from '../config/config.ts';
import { WORKSPACE } from '../tools/sandbox-tools.ts';
import { classifyFailure } from './provider-failure.ts';
import type {
  AgentEvent,
  AgentRuntime,
  AgentSession,
  HistoryMessage,
  OpenSessionOptions,
} from './runtime.ts';

type LlmConfig = Pick<
  Config,
  | 'LLM_PROVIDER'
  | 'LLM_MODEL'
  | 'LLM_API_KEY'
  | 'LLM_BASE_URL'
  | 'LLM_CONTEXT_WINDOW'
  | 'LLM_EFFORT'
  | 'LLM_COMPACT_AT_TOKENS'
  | 'DATA_DIR'
>;

/** Pi's default: room for the answer that follows. */
const MIN_RESERVE_TOKENS = 16_384;

/** Pi compacts once the context exceeds its window minus this reserve. */
export const compactionReserve = (contextWindow: number, compactAt: number): number =>
  Math.max(MIN_RESERVE_TOKENS, contextWindow - compactAt);

/** Adapter for the Pi Coding Agent SDK. */
export class PiRuntime implements AgentRuntime {
  private readonly models: ModelRuntime;
  private readonly model: NonNullable<CreateAgentSessionOptions['model']>;
  private readonly agentDir: string;
  private readonly config: LlmConfig;

  private constructor(
    models: ModelRuntime,
    model: NonNullable<CreateAgentSessionOptions['model']>,
    agentDir: string,
    config: LlmConfig,
  ) {
    this.models = models;
    this.model = model;
    this.agentDir = agentDir;
    this.config = config;
  }

  static async create(config: LlmConfig): Promise<PiRuntime> {
    const agentDir = join(config.DATA_DIR, 'pi');
    const models = await ModelRuntime.create({
      authPath: join(agentDir, 'auth.json'),
      modelsPath: null,
      modelsStorePath: join(agentDir, 'models-store.json'),
      refreshOnCreate: false,
    });
    const { LLM_PROVIDER: provider, LLM_MODEL: modelId } = config;
    if (provider === 'custom') {
      models.registerProvider(provider, {
        baseUrl: config.LLM_BASE_URL!,
        api: 'openai-completions',
        apiKey: 'not-needed',
        models: [
          {
            id: modelId,
            name: modelId,
            reasoning: false,
            input: ['text'],
            cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
            contextWindow: config.LLM_CONTEXT_WINDOW,
            maxTokens: Math.min(16_384, Math.floor(config.LLM_CONTEXT_WINDOW / 4)),
          },
        ],
      });
    }
    // Held in memory only; Pi does not write runtime keys to disk.
    if (config.LLM_API_KEY) await models.setRuntimeApiKey(provider, config.LLM_API_KEY);
    const model = models.getModel(provider, modelId);
    if (!model) {
      throw new ConfigError(`LLM_MODEL: unknown model "${modelId}" for provider "${provider}"`);
    }
    return new PiRuntime(models, model, agentDir, config);
  }

  async openSession(options: OpenSessionOptions): Promise<AgentSession> {
    const customTools = options.tools.map((tool): ToolDefinition => ({
      name: tool.name,
      label: tool.label,
      description: tool.description,
      // Pi accepts plain JSON Schema at runtime; its static type is a TypeBox brand.
      parameters: tool.inputSchema as unknown as ToolDefinition['parameters'],
      ...(tool.prepare ? { prepareArguments: tool.prepare as (args: unknown) => never } : {}),
      execute: async (_id, params, signal) => ({
        content: await options.runTool(tool.name, params, signal),
        details: undefined,
      }),
    }));
    const { session } = await createAgentSession({
      cwd: WORKSPACE,
      agentDir: this.agentDir,
      model: this.model,
      modelRuntime: this.models,
      // Explicit, so a change also applies to existing conversations. Pi clamps it to the model.
      thinkingLevel: this.config.LLM_EFFORT,
      // Same-named custom tools replace Pi's local ones; the allowlist excludes everything else.
      tools: customTools.map((tool) => tool.name),
      customTools,
      resourceLoader: isolatedResources(options.agent.instructions),
      settingsManager: SettingsManager.inMemory({
        retry: { enabled: true, maxRetries: 2 },
        compaction: {
          reserveTokens: compactionReserve(
            this.model.contextWindow,
            this.config.LLM_COMPACT_AT_TOKENS,
          ),
        },
      }),
      sessionManager: SessionManager.continueRecent(WORKSPACE, options.directory),
    });
    return new PiAgentSession(session);
  }
}

class PiAgentSession implements AgentSession {
  private readonly session: PiSession;
  private readonly listeners = new Set<(event: AgentEvent) => void>();
  private failure: { detail: string; stopReason?: string | undefined } | undefined;

  constructor(session: PiSession) {
    this.session = session;
    session.subscribe((event) => {
      switch (event.type) {
        case 'message_update':
          if (event.assistantMessageEvent.type === 'text_delta') {
            this.emit({ type: 'text.delta', delta: event.assistantMessageEvent.delta });
          }
          break;
        case 'message_end':
          if (event.message.role === 'assistant') {
            const isFailed = event.message.stopReason === 'error';
            this.failure = isFailed
              ? {
                  detail: event.message.errorMessage ?? 'Unknown provider error',
                  stopReason: event.message.rawStopReason,
                }
              : undefined;
            this.emit({ type: 'text.end', text: isFailed ? null : textOf(event.message.content) });
          }
          break;
        case 'tool_execution_start':
          this.emit({ type: 'tool.start', toolCallId: event.toolCallId, tool: event.toolName });
          break;
        case 'tool_execution_end':
          this.emit({
            type: 'tool.end',
            toolCallId: event.toolCallId,
            tool: event.toolName,
            ok: !event.isError,
          });
          break;
      }
    });
  }

  history(): HistoryMessage[] {
    return this.session.sessionManager.getBranch().flatMap((entry) => {
      if (entry.type !== 'message') return [];
      const { message } = entry;
      if (message.role !== 'user' && message.role !== 'assistant') return [];
      if (message.role === 'assistant' && message.stopReason === 'error') return [];
      const text = textOf(message.content);
      if (!text) return [];
      return [{ id: entry.id, role: message.role, text, createdAt: entry.timestamp }];
    });
  }

  async prompt(text: string): Promise<void> {
    this.failure = undefined;
    try {
      await this.session.prompt(text, { expandPromptTemplates: false });
    } catch (error) {
      this.failure = { detail: error instanceof Error ? error.message : String(error) };
    }
    // Reported once, after Pi has exhausted its retries.
    if (this.failure !== undefined) {
      const { detail, stopReason } = this.failure;
      this.emit({ type: 'error', reason: classifyFailure(detail, stopReason), detail });
    }
  }

  async abort(): Promise<void> {
    await this.session.abort();
  }

  subscribe(listener: (event: AgentEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.listeners.clear();
    this.session.dispose();
  }

  private emit(event: AgentEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}

function textOf(content: string | ReadonlyArray<{ type: string; text?: string }>): string | null {
  const text =
    typeof content === 'string'
      ? content
      : content.map((part) => (part.type === 'text' ? (part.text ?? '') : '')).join('');
  return text.trim() ? text : null;
}

/** No extensions, skills, context files or project settings are ever discovered from disk. */
function isolatedResources(instructions: string): ResourceLoader {
  const runtime = createExtensionRuntime();
  return {
    getExtensions: () => ({ extensions: [], errors: [], runtime }),
    getSkills: () => ({ skills: [], diagnostics: [] }),
    getPrompts: () => ({ prompts: [], diagnostics: [] }),
    getThemes: () => ({ themes: [], diagnostics: [] }),
    getAgentsFiles: () => ({ agentsFiles: [] }),
    getSystemPrompt: () => instructions,
    getSystemPromptSource: () => undefined,
    getAppendSystemPrompt: () => [],
    getAppendSystemPromptSources: () => [],
    extendResources: () => {},
    reload: async () => {},
  };
}

import type { ToolContent, ToolSpec } from '../tools/tool.ts';
import type { AgentDefinition } from './primary-agent.ts';

/** The contract an agent implementation must satisfy. Nothing outside the adapter knows Pi. */
export interface AgentRuntime {
  /** Opens the conversation stored in `directory`, creating it if the folder holds none. */
  openSession(options: OpenSessionOptions): Promise<AgentSession>;
}

export interface OpenSessionOptions {
  directory: string;
  agent: AgentDefinition;
  tools: ToolSpec[];
  /** The only way for the runtime to execute a tool. */
  runTool(name: string, params: unknown, signal?: AbortSignal): Promise<ToolContent[]>;
}

export interface AgentSession {
  /** Completed messages restored from storage, oldest first. */
  history(): HistoryMessage[];
  /** Resolves when the run has finished. Failures are reported as `error` events. */
  prompt(text: string): Promise<void>;
  abort(): Promise<void>;
  subscribe(listener: (event: AgentEvent) => void): () => void;
  dispose(): void;
}

export interface HistoryMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

/** Why a provider call failed, as far as the owner can act on it. */
export type FailureReason =
  | 'authentication'
  | 'billing'
  | 'rate_limit'
  | 'overloaded'
  | 'model_not_found'
  | 'refusal'
  | 'unreachable'
  | 'unknown';

export type AgentEvent =
  | { type: 'text.delta'; delta: string }
  /** An assistant message ended. `text` is null if it has nothing to keep. */
  | { type: 'text.end'; text: string | null }
  | { type: 'tool.start'; toolCallId: string; tool: string }
  | { type: 'tool.end'; toolCallId: string; tool: string; ok: boolean }
  /** `detail` may contain provider internals and is for the log only. */
  | { type: 'error'; reason: FailureReason; detail: string };

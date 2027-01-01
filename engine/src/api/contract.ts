/**
 * The public API contract. This file is the only part of the Engine the App may import
 * (types only), so it must not import anything but Zod.
 */
import { z } from 'zod';

export const RunStatus = z.enum(['idle', 'running', 'waiting_approval']);
export type RunStatus = z.infer<typeof RunStatus>;

export const ChatMessage = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  attachments: z.array(z.string()),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

export const SessionSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  status: RunStatus,
});
export type SessionSummary = z.infer<typeof SessionSummary>;
export const SessionList = z.object({ sessions: z.array(SessionSummary) });

export const SessionDetail = SessionSummary.extend({ messages: z.array(ChatMessage) });
export type SessionDetail = z.infer<typeof SessionDetail>;

export const CreateSessionBody = z.strictObject({
  title: z.string().trim().min(1).max(80).optional(),
});

export const SendMessageBody = z.strictObject({
  text: z.string().trim().min(1).max(32_000),
  fileIds: z.array(z.string().max(64)).max(10).default([]),
});
export const Accepted = z.object({ accepted: z.literal(true) });

export const ExchangeFile = z.object({
  id: z.string(),
  name: z.string(),
  folder: z.string(),
  area: z.enum(['incoming', 'outgoing', 'shared']),
  size: z.number().int().nonnegative(),
  mimeType: z.string(),
  modifiedAt: z.iso.datetime(),
});
export type ExchangeFile = z.infer<typeof ExchangeFile>;
export const FileList = z.object({ files: z.array(ExchangeFile) });

export const Approval = z.object({
  id: z.uuid(),
  sessionId: z.uuid(),
  tool: z.string(),
  action: z.string(),
  reason: z.string(),
  risk: z.enum(['low', 'medium', 'high']),
  status: z.enum(['pending', 'approved', 'rejected', 'expired']),
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
});
export type Approval = z.infer<typeof Approval>;
export const ApprovalList = z.object({ approvals: z.array(Approval) });
export const ApprovalDecisionBody = z.strictObject({ decision: z.enum(['approve', 'reject']) });

export const LoginBody = z.strictObject({ token: z.string().min(1).max(512) });
export const AuthState = z.object({ authenticated: z.boolean() });

export const Health = z.object({ status: z.literal('ok') });

export const ErrorBody = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export type ErrorBody = z.infer<typeof ErrorBody>;

/** Events on GET /api/v1/sessions/:id/events. The SSE `event` field equals `type`. */
export const StreamEvent = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('session.snapshot'),
    status: RunStatus,
    messages: z.array(ChatMessage),
    /** Assistant message being generated right now, if any. */
    partial: z.object({ messageId: z.string(), text: z.string() }).nullable(),
  }),
  z.object({ type: z.literal('message.started'), messageId: z.string() }),
  z.object({ type: z.literal('message.delta'), messageId: z.string(), delta: z.string() }),
  z.object({ type: z.literal('message.completed'), message: ChatMessage }),
  z.object({ type: z.literal('agent.status'), status: RunStatus }),
  z.object({ type: z.literal('tool.started'), toolCallId: z.string(), tool: z.string() }),
  z.object({
    type: z.literal('tool.completed'),
    toolCallId: z.string(),
    tool: z.string(),
    ok: z.boolean(),
  }),
  z.object({ type: z.literal('approval.required'), approval: Approval }),
  z.object({ type: z.literal('error'), code: z.string(), message: z.string() }),
]);
export type StreamEvent = z.infer<typeof StreamEvent>;

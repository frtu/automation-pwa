/**
 * Scripted OpenAI-compatible model server, used by the test suite and by the container end-to-end
 * check. The last user message selects the behaviour; see `plan`.
 */
import { createServer, type Server } from 'node:http';

interface Message {
  role: string;
  content?: string | Array<{ type: string; text?: string }>;
}
interface Plan {
  text?: string;
  tool?: { name: string; args: unknown };
  delayMs?: number;
}

const textOf = (message: Message | undefined) =>
  typeof message?.content === 'string'
    ? message.content
    : (message?.content ?? []).map((part) => part.text ?? '').join('');

function plan(messages: Message[]): Plan | undefined {
  const last = messages.at(-1);
  if (last?.role === 'tool') return { text: `Tool said: ${textOf(last)}` };
  const text = textOf(last);
  if (text.startsWith('!fail')) return undefined;
  if (text.startsWith('!count')) {
    return { text: `User messages: ${messages.filter((m) => m.role === 'user').length}` };
  }
  if (text.startsWith('!slow')) return { text: 'word '.repeat(200), delayMs: 10 };
  if (text.startsWith('!bash ')) {
    return { tool: { name: 'bash', args: { command: text.slice(6) } } };
  }
  const tool = /^!tool (\w+) (.*)$/s.exec(text);
  if (tool) return { tool: { name: tool[1]!, args: JSON.parse(tool[2]!) } };
  return { text: `Echo: ${text}` };
}

export function createMockLlm(): Server {
  return createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const answer = plan((JSON.parse(body || '{}') as { messages?: Message[] }).messages ?? []);
    if (!answer) {
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end('{"error":{"message":"secret provider detail"}}');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (delta: object, finish: string | null = null) =>
      response.write(
        `data: ${JSON.stringify({
          id: 'mock',
          object: 'chat.completion.chunk',
          model: 'mock',
          choices: [{ index: 0, delta, finish_reason: finish }],
        })}\n\n`,
      );
    if (answer.tool) {
      const { name, args } = answer.tool;
      const call = {
        index: 0,
        id: `call_${Date.now()}`,
        type: 'function',
        function: { name, arguments: JSON.stringify(args) },
      };
      send({ role: 'assistant', tool_calls: [call] });
      send({}, 'tool_calls');
    } else {
      for (const word of answer.text!.match(/\S+\s*/g) ?? []) {
        if (response.destroyed) return;
        send({ content: word });
        if (answer.delayMs) await new Promise((done) => setTimeout(done, answer.delayMs));
      }
      send({}, 'stop');
    }
    response.end('data: [DONE]\n\n');
  });
}

if (import.meta.main) {
  createMockLlm().listen(9999, '0.0.0.0', () => console.log('Mock LLM ready'));
}

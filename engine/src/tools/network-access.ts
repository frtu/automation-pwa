import { z } from 'zod';
import { isPublicHostname } from '../infrastructure/network-address.ts';
import type { NetworkGrantStore } from '../permissions/network-grants.ts';
import type { ToolSpec } from './tool.ts';

const Params = z.object({
  host: z
    .string()
    .describe('Exact host name, for example api.example.com. No URL, port or wildcard.'),
  reason: z.string().max(500).describe('Why the host is needed, in one sentence, for the owner.'),
});

/** Lets the agent ask the owner to open one public host for the sandbox, for a limited time. */
export function networkAccessTool(grants: NetworkGrantStore, minutes: number): ToolSpec {
  return {
    name: 'request_network_access',
    label: 'Request network access',
    description:
      'Ask the owner for temporary HTTPS access from the sandbox to one public host. ' +
      'Package registries are already available. Blocks until the owner decides.',
    inputSchema: z.toJSONSchema(Params) as Record<string, unknown>,
    permission(params) {
      const parsed = Params.safeParse(params);
      if (!parsed.success) return { level: 'denied', reason: 'invalid arguments' };
      const { host, reason } = parsed.data;
      if (!isPublicHostname(host)) {
        return { level: 'denied', reason: 'only public DNS host names can be requested' };
      }
      return {
        level: 'approval',
        action: `Let the sandbox connect to ${host} over HTTPS for ${minutes} minutes`,
        reason,
        risk: 'medium',
      };
    },
    async execute(params) {
      const { host } = Params.parse(params);
      const expiresAt = await grants.grant(host);
      return [{ type: 'text', text: `Access to https://${host} is open until ${expiresAt}.` }];
    },
  };
}

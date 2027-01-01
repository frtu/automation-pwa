import {
  createBashToolDefinition,
  createEditToolDefinition,
  createReadToolDefinition,
  createWriteToolDefinition,
} from '@earendil-works/pi-coding-agent';
import type { ToolExecutor } from '../infrastructure/sandbox-client.ts';
import { automatic } from '../permissions/policy.ts';
import type { ToolSpec } from './tool.ts';

export const WORKSPACE = '/workspace';

/** Pi's coding tools with their original schemas, executed in the sandbox instead of the Engine. */
export function sandboxTools(executor: ToolExecutor): ToolSpec[] {
  const definitions = [
    createReadToolDefinition(WORKSPACE),
    createBashToolDefinition(WORKSPACE),
    createEditToolDefinition(WORKSPACE),
    createWriteToolDefinition(WORKSPACE),
  ];
  return definitions.map((definition) => ({
    name: definition.name,
    label: definition.label,
    description: definition.description,
    inputSchema: definition.parameters as unknown as Record<string, unknown>,
    ...(definition.prepareArguments ? { prepare: definition.prepareArguments } : {}),
    permission: automatic,
    execute: (params, { signal }) => executor.run(definition.name, params, signal),
  }));
}

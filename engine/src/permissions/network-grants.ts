import { join } from 'node:path';
import { z } from 'zod';
import { readJson, writeJson } from '../infrastructure/json-file.ts';

export const NetworkGrants = z.array(z.object({ host: z.string(), expiresAt: z.iso.datetime() }));
export const GRANTS_FILE = 'network-grants.json';

/** Publishes approved hosts to the sandbox egress proxy, which mounts this folder read-only. */
export class NetworkGrantStore {
  private readonly path: string;
  private readonly durationMs: number;
  private writes: Promise<unknown> = Promise.resolve();

  constructor(policyDir: string, durationMs: number) {
    this.path = join(policyDir, GRANTS_FILE);
    this.durationMs = durationMs;
  }

  grant(host: string): Promise<string> {
    const next = this.writes
      .catch(() => undefined)
      .then(async () => {
        const now = new Date().toISOString();
        const current = (await readJson(this.path, NetworkGrants)) ?? [];
        const expiresAt = new Date(Date.now() + this.durationMs).toISOString();
        const kept = current.filter((g) => g.expiresAt > now && g.host !== host);
        await writeJson(this.path, [...kept, { host, expiresAt }]);
        return expiresAt;
      });
    this.writes = next;
    return next;
  }
}

import { appendFile } from 'node:fs/promises';

/** Appends security-relevant decisions to a log that no sandbox process can reach. */
export class AuditLog {
  private readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  async record(event: string, details: Record<string, unknown>): Promise<void> {
    const line = JSON.stringify({ at: new Date().toISOString(), event, ...details });
    await appendFile(this.path, `${line}\n`, { mode: 0o600 });
  }
}

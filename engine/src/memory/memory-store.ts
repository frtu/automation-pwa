import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { z } from 'zod';
import { readJson, writeJson } from '../infrastructure/json-file.ts';

const Memory = z.object({ id: z.uuid(), text: z.string(), createdAt: z.iso.datetime() });
export type Memory = z.infer<typeof Memory>;

/**
 * Storage abstraction for future long-term memory. No tool exposes it to the agent yet; a vector or
 * database implementation can replace the file store without changing callers.
 */
export interface MemoryStore {
  add(text: string): Promise<Memory>;
  search(query: string): Promise<Memory[]>;
  remove(id: string): Promise<void>;
}

export class FileMemoryStore implements MemoryStore {
  private readonly path: string;

  constructor(dataDir: string) {
    this.path = join(dataDir, 'memory.json');
  }

  async add(text: string): Promise<Memory> {
    const memory = { id: randomUUID(), text, createdAt: new Date().toISOString() };
    await writeJson(this.path, [...(await this.all()), memory]);
    return memory;
  }

  async search(query: string): Promise<Memory[]> {
    const needle = query.toLowerCase();
    return (await this.all()).filter((memory) => memory.text.toLowerCase().includes(needle));
  }

  async remove(id: string): Promise<void> {
    await writeJson(
      this.path,
      (await this.all()).filter((memory) => memory.id !== id),
    );
  }

  private async all(): Promise<Memory[]> {
    return (await readJson(this.path, z.array(Memory))) ?? [];
  }
}

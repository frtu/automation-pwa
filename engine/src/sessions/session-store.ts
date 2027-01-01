import { randomUUID } from 'node:crypto';
import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { notFound } from '../infrastructure/errors.ts';
import { readJson, writeJson } from '../infrastructure/json-file.ts';

const SessionMeta = z.object({
  id: z.uuid(),
  ownerId: z.string(),
  title: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SessionMeta = z.infer<typeof SessionMeta>;

export const DEFAULT_TITLE = 'New conversation';

/** Session metadata. The conversation itself is persisted by the agent runtime in the same folder. */
export class SessionStore {
  private readonly root: string;

  constructor(dataDir: string) {
    this.root = join(dataDir, 'sessions');
  }

  directory(id: string): string {
    return join(this.root, z.uuid().parse(id));
  }

  async create(ownerId: string, title = DEFAULT_TITLE): Promise<SessionMeta> {
    const now = new Date().toISOString();
    const meta = { id: randomUUID(), ownerId, title, createdAt: now, updatedAt: now };
    await mkdir(this.directory(meta.id), { recursive: true, mode: 0o700 });
    await this.save(meta);
    return meta;
  }

  /** A session of another owner is indistinguishable from a missing one. */
  async get(id: string, ownerId: string): Promise<SessionMeta> {
    if (!z.uuid().safeParse(id).success) throw notFound('Session');
    const meta = await readJson(join(this.directory(id), 'meta.json'), SessionMeta);
    if (!meta || meta.ownerId !== ownerId) throw notFound('Session');
    return meta;
  }

  async list(ownerId: string): Promise<SessionMeta[]> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const ids = await readdir(this.root);
    const sessions = await Promise.all(ids.map((id) => this.get(id, ownerId).catch(() => null)));
    return sessions
      .filter((meta) => meta !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async save(meta: SessionMeta): Promise<void> {
    await writeJson(join(this.directory(meta.id), 'meta.json'), meta);
  }
}

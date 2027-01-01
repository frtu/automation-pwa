import { createHash, randomUUID } from 'node:crypto';
import { constants, createWriteStream } from 'node:fs';
import { link, lstat, open, readdir, realpath, rm, stat, type FileHandle } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ExchangeFile } from '../api/contract.ts';
import { AppError, notFound } from '../infrastructure/errors.ts';

const MAX_DEPTH = 5;
const MAX_FILES = 1000;
const MAX_NAME_BYTES = 180;
const PARTIAL_PREFIX = '.partial-';

const TYPES: Record<string, { mime: string; magic?: string }> = {
  '.txt': { mime: 'text/plain' },
  '.md': { mime: 'text/markdown' },
  '.csv': { mime: 'text/csv' },
  '.json': { mime: 'application/json' },
  '.xml': { mime: 'application/xml' },
  '.yaml': { mime: 'application/yaml' },
  '.yml': { mime: 'application/yaml' },
  '.pdf': { mime: 'application/pdf', magic: '25504446' },
  '.png': { mime: 'image/png', magic: '89504e47' },
  '.jpg': { mime: 'image/jpeg', magic: 'ffd8ff' },
  '.jpeg': { mime: 'image/jpeg', magic: 'ffd8ff' },
  '.gif': { mime: 'image/gif', magic: '47494638' },
  '.webp': { mime: 'image/webp', magic: '52494646' },
  '.heic': { mime: 'image/heic' },
  '.zip': { mime: 'application/zip', magic: '504b' },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    magic: '504b',
  },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    magic: '504b',
  },
  '.pptx': {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    magic: '504b',
  },
};

type Area = ExchangeFile['area'];
const AREAS: Area[] = ['incoming', 'outgoing', 'shared'];

/** Returns a safe file name or throws. Names are rejected rather than silently rewritten. */
export function validateFileName(input: string): string {
  const name = input.normalize('NFC');
  const invalid =
    name.length === 0 ||
    name !== name.trim() ||
    name.startsWith('.') ||
    /[/\\:\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name) ||
    Buffer.byteLength(name) > MAX_NAME_BYTES;
  if (invalid) throw new AppError(400, 'invalid_file_name', 'The file name is not allowed.');
  return name;
}

interface Entry {
  file: ExchangeFile;
  /** Path inside the Engine container. Never sent to the client. */
  path: string;
}

/**
 * Controlled access to the exchange folders. Callers only ever supply opaque identifiers; paths are
 * produced here by listing the folders. The sandbox can modify outgoing and shared at any moment,
 * so nothing found by a listing is trusted until the opened file itself has been verified.
 */
export class FileExchange {
  private readonly root: string;
  private readonly maxUploadBytes: number;

  constructor(root: string, maxUploadBytes: number) {
    this.root = root;
    this.maxUploadBytes = maxUploadBytes;
  }

  async list(): Promise<ExchangeFile[]> {
    const entries = await this.entries();
    return entries
      .map((entry) => entry.file)
      .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  }

  /** Path of a file as the agent sees it. Both containers mount the exchange at the same place. */
  async agentPath(id: string): Promise<string> {
    const entry = await this.find(id);
    return `/exchange/${entry.file.area}/${relative(join(this.root, entry.file.area), entry.path)}`;
  }

  async openForDownload(id: string): Promise<{ file: ExchangeFile; handle: FileHandle }> {
    const entry = await this.find(id);
    const handle = await openInside(join(this.root, entry.file.area), entry.path);
    const { size } = await handle.stat();
    return { file: { ...entry.file, size }, handle };
  }

  async upload(originalName: string, content: Readable): Promise<ExchangeFile> {
    const directory = join(this.root, 'incoming', 'uploads');
    const partial = join(directory, `${PARTIAL_PREFIX}${randomUUID()}`);
    try {
      const name = validateFileName(originalName);
      const type = TYPES[extname(name).toLowerCase()];
      if (!type) throw new AppError(415, 'unsupported_type', 'This file type is not accepted.');

      await pipeline(
        content,
        limitBytes(this.maxUploadBytes),
        createWriteStream(partial, { flags: 'wx', mode: 0o644 }),
      );
      await checkSignature(partial, type.magic);

      // link() fails if the target exists, so publishing is atomic and never overwrites.
      const target = join(directory, `${randomUUID().slice(0, 8)}-${name}`);
      await link(partial, target);
      const entry = await describe(join(this.root, 'incoming'), 'incoming', target);
      if (!entry) throw new Error('Uploaded file vanished');
      return entry.file;
    } finally {
      content.resume();
      await rm(partial, { force: true });
    }
  }

  private async find(id: string): Promise<Entry> {
    const entry = (await this.entries()).find((candidate) => candidate.file.id === id);
    if (!entry) throw notFound('File');
    return entry;
  }

  private async entries(): Promise<Entry[]> {
    const found: Entry[] = [];
    for (const area of AREAS) {
      const areaRoot = join(this.root, area);
      const before = found.length;
      const walk = async (directory: string, depth: number): Promise<void> => {
        const children = await readdir(directory, { withFileTypes: true }).catch(() => []);
        for (const child of children) {
          if (found.length - before >= MAX_FILES) return;
          if (child.name.startsWith('.')) continue;
          const path = join(directory, child.name);
          // Dirent types do not follow symbolic links, so links are neither branch.
          if (child.isDirectory() && depth < MAX_DEPTH) await walk(path, depth + 1);
          else if (child.isFile()) {
            const entry = await describe(areaRoot, area, path);
            if (entry) found.push(entry);
          }
        }
      };
      await walk(areaRoot, 1);
    }
    return found;
  }
}

async function describe(areaRoot: string, area: Area, path: string): Promise<Entry | undefined> {
  const info = await lstat(path).catch(() => undefined);
  if (!info?.isFile()) return undefined;
  const inside = relative(areaRoot, path);
  const folder = dirname(inside);
  // Uploads carry a random prefix on disk to keep names unique; the owner sees the original name.
  const name =
    area === 'incoming' && folder === 'uploads'
      ? basename(path).replace(/^[0-9a-f]{8}-/, '')
      : basename(path);
  return {
    path,
    file: {
      id: createHash('sha256').update(`${area}\0${inside}`).digest('base64url').slice(0, 32),
      name,
      folder: folder === '.' ? '' : folder,
      area,
      size: info.size,
      mimeType: TYPES[extname(path).toLowerCase()]?.mime ?? 'application/octet-stream',
      modifiedAt: info.mtime.toISOString(),
    },
  };
}

/**
 * Opens a regular file and proves that it lives inside `root`.
 *
 * O_NOFOLLOW covers the last component only. A parent directory could still be swapped for a
 * symbolic link between listing and opening, so the canonical path is checked after opening and must
 * be the same inode as the open descriptor. O_NONBLOCK keeps a planted FIFO from hanging the Engine.
 */
export async function openInside(root: string, path: string): Promise<FileHandle> {
  const handle = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ).catch(() => {
    throw notFound('File');
  });
  try {
    const opened = await handle.stat();
    const canonicalRoot = await realpath(root);
    const canonical = await realpath(path);
    const named = await stat(canonical);
    const safe =
      opened.isFile() &&
      canonical.startsWith(canonicalRoot + sep) &&
      named.ino === opened.ino &&
      named.dev === opened.dev;
    if (!safe) throw notFound('File');
    return handle;
  } catch (error) {
    await handle.close();
    throw error instanceof AppError ? error : notFound('File');
  }
}

function limitBytes(maximum: number) {
  return async function* (source: AsyncIterable<Buffer>) {
    let total = 0;
    for await (const chunk of source) {
      total += chunk.length;
      if (total > maximum) throw new AppError(413, 'file_too_large', 'The file is too large.');
      yield chunk;
    }
  };
}

async function checkSignature(path: string, magic: string | undefined): Promise<void> {
  if (!magic) return;
  const handle = await open(path, 'r');
  try {
    const expected = Buffer.from(magic, 'hex');
    const { buffer } = await handle.read(Buffer.alloc(expected.length), 0, expected.length, 0);
    if (!buffer.equals(expected)) {
      throw new AppError(415, 'type_mismatch', 'The content does not match the file type.');
    }
  } finally {
    await handle.close();
  }
}

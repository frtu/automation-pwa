import { execFileSync } from 'node:child_process';
import { mkdir, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileExchange, openInside, validateFileName } from '../src/files/exchange.ts';
import { makeExchange, tempDir } from './support/harness.ts';

let root: string;
let exchange: FileExchange;
const from = (content: string | Buffer) => Readable.from([Buffer.from(content)]);

beforeEach(async () => {
  root = await tempDir();
  await makeExchange(root);
  await writeFile(join(root, 'secret.txt'), 'SECRET');
  exchange = new FileExchange(root, 1000);
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('file names', () => {
  it.each(['report.pdf', 'Résumé 2026 (final).docx', '日本語.txt'])('accepts %s', (name) => {
    expect(validateFileName(name)).toBe(name.normalize('NFC'));
  });
  it.each([
    '',
    '.',
    '..',
    '.env',
    '../x.txt',
    'a/b.txt',
    'a\\b.txt',
    'C:x.txt',
    'a\0.txt',
    'a\n.txt',
    'gpj.\u202etxt',
    ' a.txt',
    'x'.repeat(181),
  ])('rejects %j', (name) => {
    expect(() => validateFileName(name)).toThrow('not allowed');
  });
});

describe('uploads', () => {
  it('stores and returns the same bytes', async () => {
    const file = await exchange.upload('note.txt', from('hello'));
    expect(file).toMatchObject({ name: 'note.txt', area: 'incoming', folder: 'uploads', size: 5 });
    const { handle } = await exchange.openForDownload(file.id);
    expect(await text(handle.createReadStream())).toBe('hello');
  });

  it('keeps concurrent uploads of the same name', async () => {
    const names = Array.from({ length: 10 }, (_, i) => exchange.upload('a.txt', from(`${i}`)));
    const files = await Promise.all(names);
    expect(new Set(files.map((f) => f.id)).size).toBe(10);
  });

  it.each([
    ['too large', 'a.txt', 'x'.repeat(1001), 413],
    ['disallowed type', 'run.exe', 'x', 415],
    ['disguised content', 'a.pdf', 'MZ not a pdf', 415],
    ['traversal', '../../a.txt', 'x', 400],
  ])('rejects %s and leaves nothing behind', async (_case, name, content, statusCode) => {
    await expect(exchange.upload(name, from(content))).rejects.toMatchObject({ statusCode });
    expect(await readdir(join(root, 'incoming/uploads'))).toEqual([]);
  });

  it('removes the partial file when the upload breaks off', async () => {
    const broken = Readable.from(
      (async function* () {
        yield Buffer.from('part');
        throw new Error('connection lost');
      })(),
    );
    await expect(exchange.upload('a.txt', broken)).rejects.toThrow('connection lost');
    expect(await readdir(join(root, 'incoming/uploads'))).toEqual([]);
  });
});

describe('reading', () => {
  it('lists regular files with opaque identifiers only', async () => {
    await writeFile(join(root, 'outgoing/reports/r.md'), '# hi');
    const [file] = await exchange.list();
    expect(file).toMatchObject({ name: 'r.md', folder: 'reports', area: 'outgoing' });
    expect(file!.id).toMatch(/^[\w-]{32}$/);
    expect(JSON.stringify(file)).not.toContain(root);
  });

  it.each(['../secret.txt', '/etc/passwd', 'outgoing/reports/r.md', '%2e%2e%2fsecret.txt', ''])(
    'rejects %j as an identifier',
    async (id) => {
      await expect(exchange.openForDownload(id)).rejects.toMatchObject({ statusCode: 404 });
    },
  );

  it('ignores links to files and folders, hidden files and FIFOs', async () => {
    await symlink(join(root, 'secret.txt'), join(root, 'outgoing/link.txt'));
    await symlink(root, join(root, 'outgoing/dir'));
    await writeFile(join(root, 'outgoing/.hidden'), 'x');
    execFileSync('mkfifo', [join(root, 'outgoing/pipe')]);
    expect(await exchange.list()).toEqual([]);
  });

  it('refuses a file replaced by a link after listing', async () => {
    const path = join(root, 'outgoing/a.txt');
    await rm(path, { force: true });
    await symlink(join(root, 'secret.txt'), path);
    await expect(openInside(join(root, 'outgoing'), path)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('refuses a file whose parent folder was replaced by a link', async () => {
    const outgoing = join(root, 'outgoing');
    await mkdir(join(outgoing, 'd'));
    await writeFile(join(outgoing, 'd/secret.txt'), 'public');
    await rename(join(outgoing, 'd'), join(outgoing, 'old'));
    await symlink(root, join(outgoing, 'd'));
    await expect(openInside(outgoing, join(outgoing, 'd/secret.txt'))).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('refuses folders and does not hang on a FIFO', async () => {
    const fifo = join(root, 'outgoing/pipe');
    execFileSync('mkfifo', [fifo]);
    const outgoing = join(root, 'outgoing');
    await expect(openInside(outgoing, fifo)).rejects.toThrow('not found');
    await expect(openInside(outgoing, join(outgoing, 'reports'))).rejects.toThrow('not found');
  });
});

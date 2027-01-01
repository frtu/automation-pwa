import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorNote } from '../../components/ErrorNote.tsx';
import { formatSize, formatTime } from '../../components/format.ts';
import { api, messageOf } from '../../services/api.ts';
import type { ExchangeFile } from '../../types/api.ts';

const AREAS = [
  { area: 'outgoing', title: 'From your assistant', empty: 'Files it creates appear here.' },
  { area: 'incoming', title: 'From you', empty: 'Upload a document for your assistant to read.' },
  { area: 'shared', title: 'Shared', empty: 'Files you both edit on the server appear here.' },
] as const;

export function Files() {
  const [files, setFiles] = useState<ExchangeFile[] | null>(null);
  const [uploads, setUploads] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const refresh = useCallback(
    () => api.listFiles().then(setFiles, (e: unknown) => setError(messageOf(e))),
    [],
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const upload = async (file: File) => {
    try {
      await api.upload(file, (progress) =>
        setUploads((all) => ({ ...all, [file.name]: progress })),
      );
      await refresh();
    } catch (e) {
      setError(`${file.name}: ${messageOf(e)}`);
    } finally {
      setUploads((all) =>
        Object.fromEntries(Object.entries(all).filter(([name]) => name !== file.name)),
      );
    }
  };

  return (
    <section className="page" aria-label="Files">
      <header>
        <h1>Files</h1>
        <button onClick={() => void refresh()}>Refresh</button>
        <button className="primary" onClick={() => picker.current?.click()}>
          Upload
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          aria-label="Choose files"
          onChange={({ target }) => {
            for (const file of target.files ?? []) void upload(file);
            target.value = '';
          }}
        />
      </header>
      <ErrorNote text={error} onDismiss={() => setError(null)} />
      {Object.entries(uploads).map(([name, progress]) => (
        <p key={name} role="status">
          Uploading {name} <progress value={progress} aria-label={`Upload of ${name}`} />
        </p>
      ))}
      {files &&
        AREAS.map(({ area, title, empty }) => {
          const inArea = files.filter((file) => file.area === area);
          return (
            <section key={area}>
              <h2>{title}</h2>
              {inArea.length === 0 && <p className="empty">{empty}</p>}
              <ul className="rows">
                {inArea.map((file) => (
                  <li key={file.id}>
                    <div>
                      <span className="title">{file.name}</span>
                      <span className="meta">
                        {[file.folder, formatSize(file.size), formatTime(file.modifiedAt)]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                    <a className="button" href={api.downloadUrl(file.id)} download={file.name}>
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
    </section>
  );
}

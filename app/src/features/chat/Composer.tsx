import { useRef, useState } from 'react';
import { ErrorNote } from '../../components/ErrorNote.tsx';
import { api, messageOf } from '../../services/api.ts';

interface Attachment {
  key: number;
  name: string;
  progress: number;
  fileId?: string;
}

interface Props {
  isBusy: boolean;
  isOnline: boolean;
  onSend: (text: string, fileIds: string[]) => Promise<void>;
  onStop: () => Promise<unknown>;
}

// On touch keyboards Return inserts a line break, as people expect there.
const isTouch = () => matchMedia('(pointer: coarse)').matches;
let nextKey = 0;

export function Composer({ isBusy, isOnline, onSend, onStop }: Props) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const isUploading = files.some((file) => !file.fileId);
  const canSend = isOnline && !isBusy && !isSending && !isUploading && text.trim() !== '';

  const attach = async (file: File) => {
    const key = nextKey++;
    const update = (change: Partial<Attachment>) =>
      setFiles((all) => all.map((f) => (f.key === key ? { ...f, ...change } : f)));
    setFiles((all) => [...all, { key, name: file.name, progress: 0 }]);
    try {
      const { id } = await api.upload(file, (progress) => update({ progress }));
      update({ fileId: id });
    } catch (e) {
      setFiles((all) => all.filter((f) => f.key !== key));
      setError(`${file.name}: ${messageOf(e)}`);
    }
  };

  const send = async () => {
    if (!canSend) return;
    setError(null);
    setIsSending(true);
    try {
      await onSend(
        text.trim(),
        files.flatMap((f) => f.fileId ?? []),
      );
      // Cleared only once accepted, so a failed send loses nothing.
      setText('');
      setFiles([]);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <ErrorNote text={error} onDismiss={() => setError(null)} />
      {files.length > 0 && (
        <ul className="attachments" aria-label="Files to send">
          {files.map((file) => (
            <li key={file.key}>
              {file.name}
              {file.fileId ? (
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setFiles((all) => all.filter((f) => f.key !== file.key))}
                >
                  ×
                </button>
              ) : (
                <span> {Math.round(file.progress * 100)}%</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="composer-row">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          aria-label="Choose files"
          onChange={({ target }) => {
            for (const file of target.files ?? []) void attach(file);
            target.value = '';
          }}
        />
        <button type="button" onClick={() => picker.current?.click()}>
          Attach
        </button>
        <textarea
          aria-label="Message"
          placeholder="Message"
          rows={1}
          value={text}
          onChange={({ target }) => setText(target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            if (isTouch()) return;
            event.preventDefault();
            void send();
          }}
        />
        {isBusy ? (
          <button
            type="button"
            className="primary"
            onClick={() => onStop().catch((e: unknown) => setError(messageOf(e)))}
          >
            Stop
          </button>
        ) : (
          <button type="submit" className="primary" disabled={!canSend}>
            Send
          </button>
        )}
      </div>
    </form>
  );
}

export function ErrorNote({ text, onDismiss }: { text: string | null; onDismiss?: () => void }) {
  if (!text) return null;
  return (
    <div className="note error" role="alert">
      <span>{text}</span>
      {onDismiss && (
        <button className="quiet" onClick={onDismiss}>
          Dismiss
        </button>
      )}
    </div>
  );
}

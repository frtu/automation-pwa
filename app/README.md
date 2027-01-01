# App

React PWA. It knows the Engine only through `/api/v1` and the types in `@pa/engine/contract`; ESLint
rejects any other Engine import.

- `services/api.ts`: all HTTP calls
- `hooks/useConversation.ts`: event stream, including reconnection
- `stores/conversation.ts`: pure reducer from events to what the chat shows
- `features/`: chat, sessions, files, approvals
- `public/sw.js`: caches the shell only and never touches `/api`

Each stream starts with a full snapshot, so reconnecting replaces state instead of merging it.
Assistant text is rendered as Markdown without HTML or images.

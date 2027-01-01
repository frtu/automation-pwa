import type { Approval, ErrorBody, ExchangeFile, SessionSummary } from '../types/api.ts';

const BASE = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: () => void = () => undefined;
/** Called whenever the Engine says the login is missing or expired. */
export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler;
};

async function call<T>(method: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method,
      ...(body
        ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach your assistant. Check the connection.');
  }
  return read<T>(response.status, await response.text());
}

function read<T>(status: number, text: string): T {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(status, 'Your assistant is not available right now.');
  }
  if (status >= 200 && status < 300) return data as T;
  if (status === 401) onUnauthorized();
  throw new ApiError(status, (data as Partial<ErrorBody>).error?.message ?? 'Request failed.');
}

const id = encodeURIComponent;

export const api = {
  checkLogin: () => call('GET', '/auth/session'),
  login: (token: string) => call('POST', '/auth/login', { token }),
  logout: () => call('POST', '/auth/logout'),

  listSessions: () =>
    call<{ sessions: SessionSummary[] }>('GET', '/sessions').then((r) => r.sessions),
  createSession: () => call<SessionSummary>('POST', '/sessions'),
  sendMessage: (session: string, text: string, fileIds: string[]) =>
    call('POST', `/sessions/${id(session)}/messages`, { text, fileIds }),
  abort: (session: string) => call('POST', `/sessions/${id(session)}/abort`),
  eventsUrl: (session: string) => `${BASE}/sessions/${id(session)}/events`,

  listFiles: () => call<{ files: ExchangeFile[] }>('GET', '/files').then((r) => r.files),
  downloadUrl: (file: string) => `${BASE}/files/${id(file)}/download`,
  /** XMLHttpRequest, because fetch does not report upload progress. */
  upload: (file: File, onProgress: (fraction: number) => void) =>
    new Promise<ExchangeFile>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', `${BASE}/files/upload`);
      request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      request.onerror = () => reject(new ApiError(0, 'The upload was interrupted.'));
      request.onload = () => {
        try {
          resolve(read<ExchangeFile>(request.status, request.responseText));
        } catch (error) {
          reject(error as Error);
        }
      };
      const form = new FormData();
      form.append('file', file);
      request.send(form);
    }),

  listApprovals: () =>
    call<{ approvals: Approval[] }>('GET', '/approvals').then((r) => r.approvals),
  decide: (approval: string, decision: 'approve' | 'reject') =>
    call<Approval>('POST', `/approvals/${id(approval)}/decision`, { decision }),
};

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong.';

export class RequestError extends Error {
  status: number;
  code: string;
  details: Record<string, string> & { conflicts?: string[] };
  constructor(status: number, code: string, message: string, details: never) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details ?? {};
  }
}

const KEY = 'campusbite.student';
let studentId = localStorage.getItem(KEY) ?? 'riya';
export const currentStudentId = () => studentId;
export const setStudentId = (id: string) => { studentId = id; localStorage.setItem(KEY, id); };

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'x-student-id': studentId, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new RequestError(0, 'offline', 'Could not reach CampusBite. Check your connection and try again.', undefined as never);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    // The dev proxy answers with an empty 5xx while the API is down.
    throw new RequestError(res.status, data?.error?.code ?? 'unavailable', data?.error?.message ?? 'CampusBite is not responding. Make sure the API server is running.', data?.error?.details as never);
  }
  return data as T;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');

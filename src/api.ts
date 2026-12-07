// Session token is held strictly in JS memory (never in localStorage/sessionStorage).
// Cookies (HttpOnly; Secure; SameSite=None; Partitioned) are also sent automatically when supported.
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'FreshnessPocketKeeper');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const errJson = await res.json().catch(() => null);
      if (errJson?.error) message = errJson.error;
    }
    throw new Error(message);
  }

  if (contentType.includes('application/json')) {
    return res.json() as Promise<T>;
  }
  return (await res.text()) as unknown as T;
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  headers.set('X-Requested-With', 'FreshnessPocketKeeper');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(path, { headers, credentials: 'include' });
  if (!res.ok) {
    throw new Error('Failed to export file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

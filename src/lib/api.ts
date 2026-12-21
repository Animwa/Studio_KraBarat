import type { ApiResponse } from '../types';

// Token sesi disimpan hanya di memori JS (tidak di penyimpanan browser maupun query string URL)
let memoryAccessToken = '';
let memoryAdminToken = '';

type AuthHandlers = {
  onAccessRequired: (message?: string) => void;
  onAdminUnauthorized: (message?: string) => void;
};

let authHandlers: AuthHandlers = {
  onAccessRequired: () => {},
  onAdminUnauthorized: () => {},
};

export function registerAuthHandlers(handlers: AuthHandlers): void {
  authHandlers = handlers;
}

export function setAccessToken(token: string): void {
  memoryAccessToken = token.trim();
}

export function setAdminToken(token: string): void {
  memoryAdminToken = token.trim();
}

export function clearAdminToken(): void {
  memoryAdminToken = '';
}

export function clearAllTokens(): void {
  memoryAccessToken = '';
  memoryAdminToken = '';
}

export function hasAccessToken(): boolean {
  return Boolean(memoryAccessToken);
}

export function hasAdminToken(): boolean {
  return Boolean(memoryAdminToken);
}

export async function postApi<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<ApiResponse<T>> {
  const body: Record<string, unknown> = { ...payload, action };
  if (memoryAccessToken && action !== 'verifyAccess' && action !== 'checkStatus') {
    body.accessToken = memoryAccessToken;
  }
  if (memoryAdminToken && action !== 'verifyAccess' && action !== 'verifyAdmin') {
    body.adminToken = memoryAdminToken;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (memoryAccessToken) {
    headers['Authorization'] = `Bearer ${memoryAccessToken}`;
  }
  if (memoryAdminToken) {
    headers['X-Admin-Token'] = memoryAdminToken;
  }

  const res = await fetch('/api/gas', {
    method: 'POST',
    headers,
    cache: 'no-store',
    body: JSON.stringify(body),
  });

  let json: ApiResponse<T>;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new Error('Respons server tidak dapat dibaca.');
  }

  if (json.code === 'ACCESS_REQUIRED' && action !== 'checkStatus' && action !== 'verifyAccess') {
    clearAllTokens();
    authHandlers.onAccessRequired(json.message);
  } else if (json.code === 'UNAUTHORIZED' && action !== 'verifyAdmin') {
    clearAdminToken();
    authHandlers.onAdminUnauthorized(json.message);
  }

  return json;
}

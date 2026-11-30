import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import i18n from '../i18n';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '');

const TOKEN_KEY = 'nc-fms.token';
let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(message: string, status: number, data?: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export const tokenStore = {
  async load() {
    token = await SecureStore.getItemAsync(TOKEN_KEY);
    return token;
  },
  async save(value: string) {
    token = value;
    await SecureStore.setItemAsync(TOKEN_KEY, value);
  },
  async clear() {
    token = null;
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};

/** Called once by AuthProvider so any 401 signs the member out cleanly. */
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

function errorMessage(data: any): string {
  if (!data) return i18n.t('common.generic_error');
  if (typeof data === 'string') return data;
  if (data.error) return String(data.error);
  if (data.detail) return String(data.detail);
  const first = Object.values(data)[0];
  if (Array.isArray(first) && first.length) return String(first[0]);
  if (typeof first === 'string') return first;
  return i18n.t('common.generic_error');
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  auth?: boolean;
};

export async function api<T = any>(path: string, { method = 'GET', body, query, auth = true }: Options = {}): Promise<T> {
  const qs = query
    ? '?' + Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')
    : '';
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': i18n.language };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && token) headers.Authorization = `Token ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}${qs === '?' ? '' : qs}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(i18n.t('common.network_error'), 0);
  }

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (response.status === 401 && auth && token) {
    onUnauthorized?.();
    throw new ApiError(i18n.t('common.session_expired'), 401, data);
  }
  if (!response.ok) throw new ApiError(errorMessage(data), response.status, data);
  return data as T;
}

/** Download an authenticated PDF into the cache and return its local URI. */
export async function downloadPdf(path: string, filename: string): Promise<string> {
  const destination = new File(Paths.cache, filename);
  try {
    const file = await File.downloadFileAsync(`${API_URL}${path}`, destination, {
      headers: token ? { Authorization: `Token ${token}` } : {},
      idempotent: true,
    });
    return file.uri;
  } catch (e: any) {
    throw new ApiError(i18n.t('receipt.download_failed'), 0, e?.message);
  }
}

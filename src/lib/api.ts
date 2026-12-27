import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { ACCESS, type Area, type Settings, type User } from '../../shared/types';
import { setFormat } from './format';

export class ApiError extends Error {
  constructor(public status: number, message: string, public data: Record<string, unknown> = {}) { super(message); }
}
export async function api<T = unknown>(path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError(0, 'Cannot reach the theatre server. Check the network.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Something went wrong.', data);
  return data as T;
}
export function upload<T>(file: File, onProgress?: (p: number) => void): Promise<T> {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('PUT', `/api/media?name=${encodeURIComponent(file.name.replace(/\.\w+$/, ''))}`);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    x.onload = () => { let d: Record<string, unknown> = {}; try { d = JSON.parse(x.responseText); } catch { /* not JSON */ } if (x.status === 200) ok(d as T); else no(new ApiError(x.status, String(d.error ?? 'Upload failed.'))); };
    x.onerror = () => no(new ApiError(0, 'Upload failed. Check the network.'));
    x.send(file);
  });
}

export const client = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } });

/** Runs a change, reports problems as a toast, and refreshes the given topics. Returns undefined when it failed. */
export async function act<T>(fn: () => Promise<T>, done?: string | ((r: T) => string), ...refresh: string[]): Promise<T | undefined> {
  try {
    const r = await fn();
    if (done) toast.success(typeof done === 'function' ? done(r) : done);
    refresh.forEach((k) => client.invalidateQueries({ queryKey: [k] }));
    return r;
  } catch (e) { toast.error((e as Error).message); return undefined; }
}

/** GET with caching. The first part of the key is the live topic that refreshes it. */
export const useGet = <T,>(topic: string, path: string | null, opts: { every?: number } = {}) =>
  useQuery<T, ApiError>({ queryKey: [topic, path], queryFn: () => api<T>(path!), enabled: path !== null, refetchInterval: opts.every });

export function useLive(...topics: string[]) {
  const qc = useQueryClient();
  const key = topics.join(',');
  useEffect(() => {
    if (!key) return;
    const es = new EventSource(`/api/events?topics=${encodeURIComponent(key)}`);
    let opened = false;
    es.onmessage = (e) => qc.invalidateQueries({ queryKey: [e.data] });
    es.onopen = () => { if (opened) key.split(',').forEach((t) => qc.invalidateQueries({ queryKey: [t] })); opened = true; };
    return () => es.close();
  }, [key, qc]);
}

export function useVenue() {
  const q = useGet<{ installed: boolean; settings: Settings }>('settings', '/venue');
  if (q.data) setFormat(q.data.settings);
  return q;
}
export const useSettings = () => useVenue().data!.settings;
export function useMe() {
  const q = useGet<{ user: User | null }>('me', '/me');
  const user = q.data?.user ?? null;
  return { user, loading: q.isLoading, can: (a: Area) => !!user && ACCESS[user.role].includes(a), staff: !!user && user.role !== 'customer' };
}

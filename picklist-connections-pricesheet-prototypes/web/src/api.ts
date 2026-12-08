import type { Graph, NewPricesheet, Pricesheet } from '../../shared/types.ts';

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `${res.status} ${res.statusText}`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  graph: () => call<Graph>('/api/graph'),
  sheets: () => call<Pricesheet[]>('/api/pricesheets'),
  saveSheet: (s: NewPricesheet) =>
    call<{ id: number }>('/api/pricesheets', { method: 'POST', body: JSON.stringify(s) }),
  deleteSheet: (id: number) => call<void>(`/api/pricesheets/${id}`, { method: 'DELETE' }),
  reseed: () => call<void>('/api/reseed', { method: 'POST' }),
};

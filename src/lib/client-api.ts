export class ClientApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

/** Browser helper for our own API envelope: returns `data`, or throws with the server's message. */
export async function apiFetch<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: { "content-type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ClientApiError(json?.error?.message ?? "Request failed. Please try again.", res.status, json?.error?.details);
  }
  return json.data as T;
}

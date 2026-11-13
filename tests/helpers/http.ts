import { vi } from "vitest";

/** Set by tests; the mocked `auth()` reads it. null = signed out. */
export const sessionState: { userId: string | null } = { userId: null };
export const asUser = (id: string | null) => void (sessionState.userId = id);

export const authMock = () => ({
  auth: vi.fn(async () => (sessionState.userId ? { user: { id: sessionState.userId } } : null)),
  getSessionUserId: vi.fn(async () => sessionState.userId),
});

export const jsonReq = (method: string, body?: unknown, url = "http://localhost/api/test") =>
  new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const params = (id: string) => ({ params: { id } });

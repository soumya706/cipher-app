const BASE = "/api";

async function request(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<any> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));

  if (!data.success) {
    if (data.details && typeof data.details === "object") {
      const fieldErrors = Object.entries(data.details as Record<string, string[]>)
        .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs[0] : msgs}`)
        .join("; ");
      throw new Error(fieldErrors || data.error || `Request failed (${res.status})`);
    }
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }

  return data.data ?? data;
}

export const apiClient = {
  get: (path: string, token?: string) => request("GET", path, undefined, token),
  post: (path: string, body: unknown, token?: string) => request("POST", path, body, token),
  put: (path: string, body: unknown, token?: string) => request("PUT", path, body, token),
  patch: (path: string, body: unknown, token?: string) => request("PATCH", path, body, token),
  del: (path: string, token?: string) => request("DELETE", path, undefined, token),
};

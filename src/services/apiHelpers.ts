export function buildApiHeaders(
  accessToken?: string | null,
  includeJsonBody = true,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

let unauthorizedHandler: (() => void) | null = null;

/** Called when the server rejects the token, so the app can sign out. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function extractApiErrorMessage(
  response: Response,
): Promise<string> {
  if (response.status === 401) {
    unauthorizedHandler?.();
    return 'Your session has ended. Please sign in again.';
  }
  try {
    const raw = await response.text();
    if (!raw) {
      return `Request failed with status ${response.status}.`;
    }
    const parsed = JSON.parse(raw) as {
      detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
      message?: string;
      error?: string;
    };
    if (typeof parsed.detail === 'string') {
      return parsed.detail;
    }
    if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
      return parsed.detail
        .map(item => item.msg || JSON.stringify(item))
        .join('; ');
    }
    return (
      parsed.message ||
      parsed.error ||
      `Request failed with status ${response.status}.`
    );
  } catch {
    return `Request failed with status ${response.status}.`;
  }
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export async function platformApiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<ApiResult<T>> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }

    const res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const json = (await res.json().catch(() => null)) as
      | (T & { ok?: boolean; error?: { code?: string; message?: string; details?: unknown } })
      | null;

    if (!res.ok || !json) {
      return {
        ok: false,
        error: {
          code: json?.error?.code || `http_${res.status}`,
          message:
            json?.error?.message || 'Unable to complete workspace request.',
          details: json?.error?.details,
        },
      };
    }

    return { ok: true, data: json as T };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: 'network_error',
        message:
          err instanceof Error ? err.message : 'Network error communicating with OppSift server.',
      },
    };
  }
}

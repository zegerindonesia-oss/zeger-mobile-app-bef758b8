// Server-only: never import this module into the browser application.
export function selectAdminKey(serviceKey?: string, fallbackKey?: string): string | undefined {
  return serviceKey?.trim() || fallbackKey?.trim() || undefined;
}

export function adminClientOptions(key: string, transport: typeof fetch = fetch) {
  return {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        headers.set('apikey', key);
        // Opaque secret keys are API keys, not JWT bearer tokens.
        if (key.startsWith('sb_secret_')) headers.delete('Authorization');
        else headers.set('Authorization', `Bearer ${key}`);
        return transport(input, { ...init, headers });
      },
    },
  };
}
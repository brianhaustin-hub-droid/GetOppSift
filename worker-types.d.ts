// Minimal type declarations for the Cloudflare Workers runtime pieces used by worker.ts.
// Kept local so the existing Node.js toolchain (tsc --noEmit) can type-check worker.ts
// without adding a second, conflicting set of global types.

declare module 'cloudflare:node' {
  export function httpServerHandler(
    target: { port: number } | { listen: (port: number) => unknown },
  ): { fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

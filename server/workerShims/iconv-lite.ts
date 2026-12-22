// Cloudflare Worker build shim for iconv-lite.
//
// Express depends on body-parser -> raw-body -> iconv-lite. iconv-lite throws
// at load time inside Cloudflare's nodejs_compat runtime ("require_streams is
// not a function"). OppSift only accepts UTF-8 JSON, so this shim keeps Express
// loadable while implementing the tiny surface raw-body and body-parser use.
// It is wired in through the "alias" block in wrangler.jsonc; Node.js code
// paths never load it.

interface ShimDecoder {
  write(chunk: unknown): string;
  end(): string;
}

function toUtf8(chunk: unknown): string {
  if (typeof chunk === 'string') return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk).toString('utf8');
  return String(chunk ?? '');
}

export function encodingExists(): boolean {
  return true;
}

export function decode(chunk: unknown, _encoding?: string): string {
  return toUtf8(chunk);
}

export function encode(input: unknown, _encoding?: string): Buffer {
  return Buffer.from(String(input ?? ''), 'utf8');
}

export function getDecoder(encoding?: string): ShimDecoder {
  if (encoding && !/^utf-?8$/i.test(encoding)) {
    throw new Error('Only UTF-8 request bodies are supported in the Cloudflare Worker.');
  }
  return {
    write(chunk: unknown): string {
      return toUtf8(chunk);
    },
    end(): string {
      return '';
    },
  };
}

export function getEncoder(): ShimDecoder {
  return {
    write(chunk: unknown): string {
      return String(chunk ?? '');
    },
    end(): string {
      return '';
    },
  };
}

export default { encodingExists, decode, encode, getDecoder, getEncoder };

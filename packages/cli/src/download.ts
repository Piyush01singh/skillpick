import { setTimeout as wait } from "node:timers/promises";

class PermanentError extends Error {}

function reason(error: unknown) {
  if (!(error instanceof Error)) return "network error";
  const code = (error.cause as { code?: string } | undefined)?.code;
  return code ? error.message + ": " + code : error.message;
}

// Node's fetch ignores proxy variables unless it is told to use them.
export function proxyHint(env = process.env) {
  const proxy =
    env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy;
  return proxy && env.NODE_USE_ENV_PROXY !== "1"
    ? " A proxy is configured. Set NODE_USE_ENV_PROXY=1 (Node 22.21+ or 24+) or see docs/TROUBLESHOOTING.md."
    : "";
}

export function progress(message: string) {
  if (process.stderr.isTTY && !process.argv.includes("--json"))
    console.error(message);
}

// Only retry transport failures. Verification and activation run outside this loop.
export async function downloadFile(
  url: string,
  label: string,
  limit: number,
  pause: (ms: number) => Promise<void> = wait,
  random = Math.random,
  idleMs = 60000,
) {
  for (let attempt = 1; ; attempt++) {
    let delay = 500 * 2 ** (attempt - 1) + Math.floor(random() * 250);
    // Time out on a stalled connection, not on a slow one that keeps moving.
    const stall = new AbortController();
    const expire = () =>
      stall.abort(new DOMException("No data received", "TimeoutError"));
    const idle = setTimeout(expire, idleMs);
    const cap = setTimeout(expire, 30 * 60000);
    try {
      progress(`Downloading ${label} (attempt ${attempt}/3)`);
      const response = await fetch(url, { signal: stall.signal });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        const status = response.status;
        const message = `${label} download failed: HTTP ${status}`;
        if (![408, 429, 500, 502, 503, 504].includes(status))
          throw new PermanentError(message);
        const retry = response.headers.get("retry-after");
        if (retry) {
          const ms = /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : Date.parse(retry) - Date.now();
          if (ms > 30000)
            throw new PermanentError(message + ". Try again later.");
          if (ms > delay) delay = ms;
        }
        throw Error(message);
      }
      if (!response.body) throw Error("Empty response");
      // Fetch transparently decodes compressed responses. Only compare wire
      // length with delivered bytes when they represent the same data.
      const total = response.headers.has("content-encoding")
        ? 0
        : Number(response.headers.get("content-length"));
      function report(size: number) {
        const fraction =
          Number.isSafeInteger(total) && total >= size && total > 0
            ? ` / ${total} bytes (${Math.floor((100 * size) / total)}%)`
            : " bytes";
        progress(`${label}: ${size}${fraction} received`);
      }
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0,
        lastReported = 0;
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          idle.refresh();
          size += part.value.byteLength;
          if (size > limit) throw new PermanentError("Oversized " + label);
          chunks.push(part.value);
          if (size - lastReported >= 5_000_000) {
            report(size);
            lastReported = size;
          }
        }
        if (total > 0 && size < total) throw Error("Incomplete transfer");
        if (lastReported !== size || !size) report(size);
        return Buffer.concat(chunks, size);
      } finally {
        await reader.cancel().catch(() => {});
      }
    } catch (error) {
      if (
        error instanceof PermanentError ||
        (error instanceof Error && error.name === "AbortError")
      )
        throw error;
      if (attempt === 3)
        throw Error(
          `${label} download failed after 3 attempts. Check your connection and retry skillpick update. (${reason(error)})` +
            proxyHint(),
        );
      await pause(delay);
    } finally {
      clearTimeout(idle);
      clearTimeout(cap);
    }
  }
}

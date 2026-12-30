/**
 * One HTTPS request. It has its own agent, so no proxy from
 * the environment is used; it follows no redirect, so a token is never sent
 * to another address; and it refuses anything but https.
 */
import { Agent, request } from "node:https";

import type { HttpAnswer, Send } from "./context.ts";

const TIMEOUT_MS = 60_000;
const MAX_BYTES = 20 * 1024 * 1024;

export const send: Send = (r) =>
  new Promise<HttpAnswer>((resolve, reject) => {
    const url = new URL(r.url);
    if (url.protocol !== "https:")
      return reject(new Error("only https addresses are called"));
    const agent = new Agent({ keepAlive: false });
    const req = request(
      url,
      { method: r.method, headers: r.headers, agent, timeout: TIMEOUT_MS },
      (res) => {
        const parts: Buffer[] = [];
        let size = 0;
        res.on("data", (d: Buffer) => {
          size += d.length;
          if (size > MAX_BYTES)
            req.destroy(new Error("the answer is too large"));
          else parts.push(d);
        });
        res.on("error", reject);
        res.on("end", () => {
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers))
            if (v !== undefined)
              headers[k] = Array.isArray(v) ? v.join(", ") : v;
          resolve({
            status: res.statusCode ?? 0,
            headers,
            body: Buffer.concat(parts).toString("utf8"),
          });
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("no answer in 60 seconds")));
    req.on("error", reject);
    if (r.body !== undefined) req.write(r.body);
    req.end();
  });

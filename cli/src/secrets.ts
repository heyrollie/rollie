/**
 * What may never be printed: a Rollie key or token, a pairing
 * secret, a private key, a payment. Every line the CLI prints passes `mask`,
 * which hides Rollie's prefixes wherever they turn up and each value this run
 * was given.
 */
const PREFIXED = /\b(rollie_live_|rat_|rps_|rwt_|rrt_)[A-Za-z0-9_-]{8,}/g;
const RAW_KEY = /\b0x[0-9a-fA-F]{64}\b/;

export class Secrets {
  #known = new Set<string>();
  add(value: string | undefined): void {
    if (value !== undefined && value.length >= 8) this.#known.add(value);
  }
  mask(text: string): string {
    let out = text;
    // The longest first, so a value inside another leaves nothing behind.
    for (const s of [...this.#known].sort((a, b) => b.length - a.length))
      out = out.replaceAll(s, "[hidden]");
    return out.replace(PREFIXED, "$1[hidden]");
  }
}

/** A value on the command line that belongs in a setting, not an argument. */
export const looksSecret = (v: string): boolean =>
  new RegExp(PREFIXED.source).test(v) || RAW_KEY.test(v);

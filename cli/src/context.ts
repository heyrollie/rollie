/** Everything a command touches outside itself, so a test can hand in its own. */
import type { Secrets } from "./secrets.ts";

export interface HttpRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}
export interface HttpAnswer {
  status: number;
  headers: Record<string, string>;
  body: string;
}
/** Throws when no answer came back. It never follows a redirect. */
export type Send = (r: HttpRequest) => Promise<HttpAnswer>;

export interface Context {
  env: Readonly<Record<string, string | undefined>>;
  /** The home folder `~/.rollie` sits in. */
  home: string;
  /** Whether a person is at a terminal: only then is anything asked. */
  terminal: boolean;
  nodeVersion: string;
  out(line: string): void;
  err(line: string): void;
  /** Ask a yes or no; anything but y or yes is no. */
  ask(question: string): Promise<boolean>;
  send: Send;
  sleep(ms: number): Promise<void>;
  now(): number;
  openUrl(url: string): void;
  secrets: Secrets;
}

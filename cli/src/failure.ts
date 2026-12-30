/** Exit codes, and the one error every command ends with. */
export const EXIT = {
  ok: 0,
  error: 1,
  usage: 2,
  notFound: 3,
  auth: 4,
  conflict: 5,
  limit: 6,
  validation: 7,
} as const;
export type Exit = (typeof EXIT)[keyof typeof EXIT];

export class Failure extends Error {
  readonly exit: Exit;
  /** The server's own error body, for `--json`. */
  readonly body: unknown;
  /** Lines printed after the message: how to go on. */
  readonly more: readonly string[];
  constructor(
    exit: Exit,
    message: string,
    o: { body?: unknown; more?: readonly string[] } = {},
  ) {
    super(message);
    this.exit = exit;
    this.body = o.body;
    this.more = o.more ?? [];
  }
}

/** No answer came back, so what the call did is not known. */
export class NoAnswer extends Failure {}

export const usage = (message: string, more: readonly string[] = []) =>
  new Failure(EXIT.usage, message, { more });

/** The exit code an HTTP answer ends with. */
export function exitOf(status: number): Exit {
  if (status === 401 || status === 402 || status === 403) return EXIT.auth;
  if (status === 404) return EXIT.notFound;
  if (status === 409 || status === 412) return EXIT.conflict;
  if (status === 429) return EXIT.limit;
  if (status === 400 || status === 422) return EXIT.validation;
  return EXIT.error;
}

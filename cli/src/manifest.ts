/** The generated tool manifest: the only thing the CLI knows about the tools. */
import { readFileSync } from "node:fs";

export interface Schema {
  type?: string | readonly string[];
  description?: string;
  enum?: readonly unknown[];
  const?: unknown;
  anyOf?: readonly Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: readonly string[];
  default?: unknown;
}

export interface Tool {
  name: string;
  cli: string;
  description: string;
  input: Schema;
  annotations: {
    title: string;
    readOnlyHint: boolean;
    destructiveHint: boolean;
    openWorldHint: boolean;
  };
}

export interface Manifest {
  tools: readonly Tool[];
}

/** Every tool that is a command. The two calls of a sign-in are `rollie login`. */
export function loadManifest(): Manifest {
  const { tools } = JSON.parse(
    readFileSync(new URL("../tool-manifest.json", import.meta.url), "utf8"),
  ) as { tools: readonly (Omit<Tool, "cli"> & { cli: string | null })[] };
  return { tools: tools.filter((t): t is Tool => t.cli !== null) };
}

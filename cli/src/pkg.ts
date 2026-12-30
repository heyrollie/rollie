/**
 * The package's own name and version, and Rollie's address. The npm name is
 * written once, in package.json, so a rename is one edit.
 */
import { readFileSync } from "node:fs";

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { name: string; version: string };

export const PACKAGE = pkg.name;
export const VERSION = pkg.version;
export const COMMAND = "rollie";
export const SITE = "https://heyrollie.com";
export const API = "/api/v1";

/**
 * Small helpers shared by the offline build scripts (items:build, mobs:build)
 * for reading an rAthena server folder.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

/** True when the server is built pre-renewal: `#define PRERE` active in renewal.hpp, or in our own src/custom/defines_pre.hpp (PANDORA2027_RA). */
export function detectPrerenewal(server: string): boolean {
  return ["src/config/renewal.hpp", "src/custom/defines_pre.hpp"].some((rel) => {
    const file = path.join(server, rel);
    return existsSync(file) && /^\s*#define\s+PRERE\b/m.test(readFileSync(file, "utf8"));
  });
}

/** `--renewal` / `--prerenewal` win; otherwise the mode is read from the server source. */
export function resolveMode(server: string, flags: { renewal?: boolean; prerenewal?: boolean }): boolean {
  if (flags.prerenewal) return true;
  if (flags.renewal) return false;
  return detectPrerenewal(server);
}

interface YamlDoc<T> {
  Body?: T[];
  Footer?: { Imports?: { Path: string; Mode?: string }[] };
}

/**
 * Reads an rAthena YAML database and its Footer.Imports, in load order.
 * Later files (import/) override an entry field by field, like rAthena does.
 */
export function loadYamlDb<T extends object>(
  server: string,
  rel: string,
  prerenewal: boolean,
  keyOf: (entry: T) => number | string | undefined,
  merge: (old: T | undefined, next: T) => T = (old, next) => ({ ...old, ...next }),
): Map<number | string, T> {
  const out = new Map<number | string, T>();
  const seen = new Set<string>();
  const load = (r: string) => {
    const file = path.join(server, r);
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    const doc = yaml.load(readFileSync(file, "utf8")) as YamlDoc<T> | null;
    for (const it of doc?.Body ?? []) {
      const k = it && keyOf(it);
      if (k === undefined) continue;
      out.set(k, merge(out.get(k), it));
    }
    for (const imp of doc?.Footer?.Imports ?? []) {
      if (imp.Mode && imp.Mode.toLowerCase() !== (prerenewal ? "prerenewal" : "renewal")) continue;
      load(imp.Path);
    }
  };
  load(rel);
  return out;
}

/** `key: value` conf files (battle_athena.conf and friends), following `import:` lines. Later values win. */
export function loadConf(server: string, rel: string): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Set<string>();
  const load = (r: string) => {
    const file = path.join(server, r);
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
      const line = raw.replace(/\/\/.*$/, "").trim();
      const m = /^([\w.]+)\s*:\s*(.+)$/.exec(line);
      if (!m) continue;
      if (m[1] === "import") load(m[2].trim());
      else out.set(m[1].toLowerCase(), m[2].trim());
    }
  };
  load(rel);
  return out;
}

/** rAthena config value → number (yes/no/on/off, decimal or 0x hex). */
export function confNum(conf: Map<string, string>, key: string, def: number): number {
  const v = conf.get(key.toLowerCase());
  if (v === undefined) return def;
  const l = v.toLowerCase();
  if (l === "yes" || l === "on" || l === "true") return 1;
  if (l === "no" || l === "off" || l === "false") return 0;
  const n = l.startsWith("0x") ? parseInt(l, 16) : Number(l);
  return Number.isFinite(n) ? n : def;
}

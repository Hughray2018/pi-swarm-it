#!/usr/bin/env node
/**
 * Deterministic Blue-Zone Log & Diff Sanitizer (Zero LLM)
 *
 * Usage:
 *   node scripts/sanitize.mjs < raw_error.log
 *   node scripts/sanitize.mjs --file raw_error.log
 *   node scripts/sanitize.mjs --restore --file claude_patch.diff
 *
 * Also exports sanitizeText / restoreText for reuse by other scripts.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const aliasMapPath = path.resolve("scripts", "alias_map.json");

function loadAliasMap() {
  try {
    if (fs.existsSync(aliasMapPath)) {
      return JSON.parse(fs.readFileSync(aliasMapPath, "utf8"));
    }
  } catch {
    // ignore broken local alias map; sanitization still works without aliases
  }
  return {};
}

export function sanitizeText(raw, aliasMap = loadAliasMap()) {
  let out = String(raw ?? "");

  // 1. Redact inline JSON "text": "..." prose values while keeping keys and structure
  out = out.replace(/("text"\s*:\s*)"(?:\\.|[^"\\])*"/g, '$1"[REDACTED_TEXT]"');

  // 2. Redact raw content/ file dump blocks if accidentally included
  out = out.replace(
    /(content[\\/][^\s:]+):[^\r\n]*/gi,
    "$1:[REDACTED_RED_ZONE_LINE]"
  );

  // 3. Apply optional bidirectional identifier aliases (raw -> neutral)
  for (const [rawTerm, neutralAlias] of Object.entries(aliasMap || {})) {
    if (!rawTerm) continue;
    out = out.split(rawTerm).join(neutralAlias);
  }

  return out;
}

export function restoreText(sanitized, aliasMap = loadAliasMap()) {
  let out = String(sanitized ?? "");
  for (const [rawTerm, neutralAlias] of Object.entries(aliasMap || {})) {
    if (!neutralAlias) continue;
    out = out.split(neutralAlias).join(rawTerm);
  }
  return out;
}

function readStdin() {
  return fs.readFileSync(0, "utf8");
}

function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  const a = path.resolve(entry);
  const b = fileURLToPath(import.meta.url);
  return process.platform === "win32"
    ? a.toLowerCase() === b.toLowerCase()
    : a === b;
}

if (isMainModule()) {
  const args = process.argv.slice(2);
  const isRestore = args.includes("--restore");
  const fileIdx = args.indexOf("--file");
  const inputFile = fileIdx !== -1 ? args[fileIdx + 1] : null;

  const input = inputFile ? fs.readFileSync(inputFile, "utf8") : readStdin();
  process.stdout.write(isRestore ? restoreText(input) : sanitizeText(input));
}

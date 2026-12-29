#!/usr/bin/env node
/**
 * Deterministic Red-Zone Locale Pack Validator
 *
 * Checks every JSON file in content/locales/ against docs/content_schema.json rules.
 * All diagnostics are auto-sanitized: output is limited to
 *   file:line key=<key> errorCode=<code> reason=<reason>
 * and NEVER includes raw prose text.
 *
 * Exports:
 *   validateLocaleData(data, { file, rawText, globalKeys })
 *   validateAllLocales({ localesDir })
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { sanitizeText } from "./sanitize.mjs";

export const KEY_PATTERN = /^[a-z0-9_]+$/;

const SAFE_KEY_RE = /^[a-z0-9_.-]{1,128}$/i;

/**
 * Produce a safe, metadata-only key representation. Never leaks prose.
 */
function safeKey(key) {
  if (typeof key !== "string") return "-";
  const trimmed = key.trim();
  if (SAFE_KEY_RE.test(trimmed)) return trimmed;
  return "<invalid_key>";
}

/**
 * Strip control characters and cap a short machine reason string.
 */
function safeReason(text) {
  return sanitizeText(String(text ?? ""))
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, 200);
}

function formatIssue({ file, line, key, errorCode, reason }) {
  const loc = `${file}:${Number.isInteger(line) && line > 0 ? line : 1}`;
  return `${loc} key=${safeKey(key)} errorCode=${errorCode} reason=${safeReason(reason)}`;
}

/**
 * Best-effort source line number for a JSON key inside a raw locale file.
 */
function findKeyLine(rawText, key) {
  if (typeof rawText !== "string" || typeof key !== "string" || !key) return 1;
  const needle = `"${key}"`;
  const idx = rawText.indexOf(needle);
  if (idx === -1) return 1;
  let line = 1;
  for (let i = 0; i < idx; i++) {
    if (rawText.charCodeAt(i) === 10) line++;
  }
  return line;
}

/**
 * Extract a line number from JSON.parse error messages without echoing text.
 */
function parseErrorLine(message) {
  if (typeof message !== "string") return 1;
  const mLines = /line\s+(\d+)/i.exec(message);
  if (mLines) {
    const n = Number(mLines[1]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return 1;
}

function classifyJsonParseReason(message) {
  if (typeof message !== "string") return "invalid_json_syntax";
  if (/unexpected end/i.test(message)) return "invalid_json_unexpected_end";
  if (/unexpected token/i.test(message)) return "invalid_json_unexpected_token";
  return "invalid_json_syntax";
}

/**
 * Validate a single parsed locale object.
 * Returns { file, line, key, errorCode, reason }[].
 */
export function validateLocaleData(
  data,
  { file = "<memory>", rawText = "", globalKeys = null } = {},
) {
  const issues = [];
  const push = (key, line, errorCode, reason) => {
    issues.push({ file, line, key, errorCode, reason });
  };

  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    push("-", 1, "invalid_root", "locale pack must be a JSON object");
    return issues;
  }

  const sceneLine = findKeyLine(rawText, "scene_id");
  if (typeof data.scene_id !== "string" || !KEY_PATTERN.test(data.scene_id)) {
    push("scene_id", sceneLine, "invalid_scene_id", "scene_id must match ^[a-z0-9_]+$");
  }

  if (data.trigger !== undefined && typeof data.trigger !== "string") {
    push("trigger", findKeyLine(rawText, "trigger"), "invalid_trigger", "trigger must be a string");
  }

  const tagsLine = findKeyLine(rawText, "tags");
  if (!Array.isArray(data.tags)) {
    push("tags", tagsLine, "invalid_tags", "tags must be an array");
  } else {
    for (let i = 0; i < data.tags.length; i++) {
      if (typeof data.tags[i] !== "string") {
        push(`tags[${i}]`, tagsLine, "invalid_tag_item", "tag items must be strings");
      }
    }
  }

  const linesLine = findKeyLine(rawText, "lines");
  if (!Array.isArray(data.lines) || data.lines.length === 0) {
    push("lines", linesLine, "empty_lines", "lines must be a non-empty array");
    return issues;
  }

  for (let i = 0; i < data.lines.length; i++) {
    const line = data.lines[i];
    const keyLabel = line && typeof line === "object" ? line.key : undefined;
    const lineNo = findKeyLine(rawText, typeof keyLabel === "string" ? keyLabel : "");

    if (line === null || typeof line !== "object" || Array.isArray(line)) {
      push(`lines[${i}]`, linesLine, "invalid_line", "line entry must be an object");
      continue;
    }

    if (typeof line.key !== "string" || !KEY_PATTERN.test(line.key)) {
      push(keyLabel ?? `lines[${i}]`, lineNo, "invalid_key", "key must match ^[a-z0-9_]+$");
    } else if (globalKeys) {
      const scopeKey = String(line.key);
      if (globalKeys.has(scopeKey)) {
        push(scopeKey, lineNo, "duplicate_key", "duplicate global line key");
      } else {
        globalKeys.add(scopeKey);
      }
    }

    if (typeof line.speaker !== "string" || line.speaker.length === 0) {
      push(keyLabel ?? `lines[${i}]`, lineNo, "missing_speaker", "speaker must be a non-empty string");
    }

    for (const opt of ["expr", "cg"]) {
      if (line[opt] !== undefined && typeof line[opt] !== "string") {
        push(keyLabel ?? `lines[${i}]`, lineNo, `invalid_${opt}`, `${opt} must be a string`);
      }
    }

    if (typeof line.text !== "string" || line.text.trim().length === 0) {
      push(keyLabel ?? `lines[${i}]`, lineNo, "empty_text", "text must be a non-empty string");
    } else {
      const openCount = (line.text.match(/\{/g) || []).length;
      const closeCount = (line.text.match(/\}/g) || []).length;
      if (openCount !== closeCount) {
        push(keyLabel ?? `lines[${i}]`, lineNo, "unbalanced_placeholder", "unbalanced {placeholder} braces in text");
      }
    }
  }

  return issues;
}

/**
 * Validate every locale JSON file in a directory.
 * Returns { ok, fileCount, keyCount, issues }.
 */
export function validateAllLocales({ localesDir = path.resolve("content", "locales") } = {}) {
  if (!fs.existsSync(localesDir)) {
    return {
      ok: false,
      fileCount: 0,
      keyCount: 0,
      identity: { file: path.basename(localesDir), line: 1, key: "-", errorCode: "missing_directory", reason: "locales directory does not exist" },
      issues: [],
      missingDir: true,
    };
  }

  const files = fs
    .readdirSync(localesDir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const globalKeys = new Set();
  const issues = [];

  for (const file of files) {
    const fullPath = path.join(localesDir, file);
    const relLabel = `content/locales/${file}`;
    let rawText = "";
    let data;
    try {
      rawText = fs.readFileSync(fullPath, "utf8");
    } catch {
      issues.push({
        file: relLabel,
        line: 1,
        key: "-",
        errorCode: "unreadable_file",
        reason: "could not read locale file",
      });
      continue;
    }
    try {
      data = JSON.parse(rawText);
    } catch (err) {
      issues.push({
        file: relLabel,
        line: parseErrorLine(err?.message),
        key: "-",
        errorCode: "json_parse_error",
        reason: classifyJsonParseReason(err?.message),
      });
      continue;
    }
    issues.push(
      ...validateLocaleData(data, { file: relLabel, rawText, globalKeys }),
    );
  }

  return {
    ok: issues.length === 0,
    fileCount: files.length,
    keyCount: globalKeys.size,
    issues,
  };
}

/**
 * Print sanitized diagnostics and return process exit code.
 */
export function reportValidationResult(result) {
  if (result.missingDir) {
    const msg = formatIssue(result.identity);
    process.stderr.write(`[FAIL] ${sanitizeText(msg)}\n`);
    return 1;
  }
  if (result.fileCount === 0 && result.ok) {
    process.stdout.write("[OK] No locale JSON files to validate yet.\n");
    return 0;
  }
  for (const issue of result.issues) {
    process.stderr.write(`[FAIL] ${sanitizeText(formatIssue(issue))}\n`);
  }
  if (!result.ok) {
    process.stderr.write(
      `\nValidation FAILED with ${result.issues.length} error(s).\n`,
    );
    return 1;
  }
  process.stdout.write(
    `[OK] Validated ${result.fileCount} locale file(s), ${result.keyCount} unique line key(s).\n`,
  );
  return 0;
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
  const result = validateAllLocales();
  process.exit(reportValidationResult(result));
}

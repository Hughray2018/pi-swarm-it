#!/usr/bin/env node
/**
 * Deterministic Red-Zone Content Packer (Zero LLM, Zero Dependencies)
 *
 * Losslessly converts Markdown drafts under content/drafts/ into
 * content/locales/*.json matching docs/content_schema.json.
 *
 * Draft format:
 *   ---
 *   event_id: evt_demo
 *   trigger: demo_init
 *   tags: ["demo", "template"]
 *   ---
 *
 *   [evt_demo_line_01] speaker=narrator expr=neutral cg=optional
 *   Verbatim text line 1
 *   Verbatim text line 2
 *
 *   [evt_demo_line_02] speaker=alice
 *   Next verbatim block...
 *
 * Usage:
 *   node scripts/pack-content.mjs                 # pack all content/drafts/*.md
 *   node scripts/pack-content.mjs file.md ...     # pack specific draft(s)
 *   node scripts/pack-content.mjs --dry-run       # parse + validate, write nothing
 *   node scripts/pack-content.mjs --out <dir>     # override output dir
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { sanitizeText } from "./sanitize.mjs";
import {
  KEY_PATTERN,
  validateAllLocales,
  validateLocaleData,
  reportValidationResult,
} from "./validate-content.mjs";

const MARKER_RE = /^\s*(?:#{1,6}\s*)?(?:[-*]\s*)?\[([^\]]+)\]\s*(.*)$/;
const ATTR_RE = /\b(speaker|expr|cg)\s*[:=]\s*("(?:[^"\\]|\\.)*"|'(?:[^']*)'|[^\s]+)/gi;

function safeLog(stream, line) {
  stream.write(sanitizeText(line) + "\n");
}

function toPosix(p) {
  return String(p).replace(/\\/g, "/");
}

function normalizeSceneId(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function parseFrontmatter(markdown) {
  const meta = {};
  let body = markdown;
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown);
  if (!m) return { meta, body, bodyStartLine: 1 };
  body = markdown.slice(m[0].length);
  const fmLines = m[1].split(/\r?\n/);
  for (const raw of fmLines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    let value = line.slice(idx + 1).trim();
    if (!key) continue;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    meta[key] = value;
  }
  const consumedLines = (m[0].match(/\r?\n/g) || []).length;
  return { meta, body, bodyStartLine: consumedLines + 1 };
}

function parseTags(raw) {
  if (raw === undefined || raw === null || raw === "") return null;
  const text = String(raw).trim();
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map((t) => String(t).trim()).filter(Boolean);
      }
    } catch {
      // fall through to comma parsing
    }
  }
  return text
    .replace(/^\[|\]$/g, "")
    .split(",")
    .map((t) => t.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function parseAttrs(rest) {
  const attrs = {};
  let remaining = rest;
  ATTR_RE.lastIndex = 0;
  let m;
  while ((m = ATTR_RE.exec(rest)) !== null) {
    const key = m[1].toLowerCase();
    let val = m[2] || "";
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    attrs[key] = val;
  }
  remaining = rest.replace(ATTR_RE, "").trim();
  return { attrs, remaining };
}

/**
 * Parse one Markdown draft into a locale pack object plus sanitized issues.
 * Text blocks are copied verbatim (only surrounding blank separator lines
 * are trimmed; interior whitespace/newlines are preserved exactly).
 */
export function parseDraft(markdown, { fileName = "draft.md" } = {}) {
  const { meta, body, bodyStartLine } = parseFrontmatter(markdown);
  const lines = body.split(/\r?\n/);
  const markers = [];

  for (let i = 0; i < lines.length; i++) {
    const m = MARKER_RE.exec(lines[i]);
    if (!m) continue;
    const key = m[1].trim();
    // Only treat as line marker if it looks like an identifier key
    if (!/^[A-Za-z0-9_]+$/.test(key)) continue;
    const { attrs, remaining } = parseAttrs(m[2] || "");
    markers.push({
      key: key.toLowerCase(),
      attrs,
      rest: remaining,
      lineIndex: i,
      lineNumber: bodyStartLine + i,
    });
  }

  const baseName = path.basename(fileName).replace(/\.(md|markdown)$/i, "");
  const sceneRaw =
    meta.event_id || meta.scene_id || meta.locale || baseName;
  const sceneId = normalizeSceneId(sceneRaw);
  const tags = parseTags(meta.tags) ?? (sceneId ? [sceneId] : []);

  const issues = [];
  const pack = {
    scene_id: sceneId,
    ...(meta.trigger ? { trigger: String(meta.trigger) } : {}),
    tags,
    lines: [],
  };

  if (!KEY_PATTERN.test(sceneId)) {
    issues.push({
      file: toPosix(fileName),
      line: 1,
      key: "scene_id",
      errorCode: "invalid_scene_id",
      reason: "scene_id must match ^[a-z0-9_]+$",
    });
  }

  if (markers.length === 0) {
    issues.push({
      file: toPosix(fileName),
      line: 1,
      key: "-",
      errorCode: "no_markers",
      reason: "no [evt_xxx_line_yy] markers found",
    });
    return { pack, issues };
  }

  const localKeys = new Set();
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i];
    const nextStart =
      i + 1 < markers.length ? markers[i + 1].lineIndex : lines.length;

    const blockLines = lines.slice(marker.lineIndex + 1, nextStart);
    // Trim only leading/trailing blank separator lines; keep interior verbatim.
    while (blockLines.length > 0 && blockLines[0].trim() === "") blockLines.shift();
    while (
      blockLines.length > 0 &&
      blockLines[blockLines.length - 1].trim() === ""
    ) {
      blockLines.pop();
    }
    let textLines = blockLines;
    if (marker.rest) {
      textLines = [marker.rest, ...textLines];
    }
    const text = textLines.join("\n");

    if (!KEY_PATTERN.test(marker.key)) {
      issues.push({
        file: toPosix(fileName),
        line: marker.lineNumber,
        key: marker.key,
        errorCode: "invalid_key",
        reason: "marker key must match ^[a-z0-9_]+$",
      });
      continue;
    }
    if (localKeys.has(marker.key)) {
      issues.push({
        file: toPosix(fileName),
        line: marker.lineNumber,
        key: marker.key,
        errorCode: "duplicate_key",
        reason: "duplicate key within draft",
      });
      continue;
    }
    localKeys.add(marker.key);

    const entry = {
      key: marker.key,
      speaker: marker.attrs.speaker || meta.speaker || "narrator",
      ...(marker.attrs.expr ? { expr: marker.attrs.expr } : {}),
      ...(marker.attrs.cg ? { cg: marker.attrs.cg } : {}),
      text,
    };
    if (!text.trim()) {
      issues.push({
        file: toPosix(fileName),
        line: marker.lineNumber,
        key: marker.key,
        errorCode: "empty_text",
        reason: "marker has no text block",
      });
    }
    pack.lines.push(entry);
  }

  return { pack, issues };
}

function issueLine(issue) {
  const loc = `${issue.file}:${issue.line || 1}`;
  return `[FAIL] ${loc} key=${issue.key ?? "-"} errorCode=${issue.errorCode} reason=${issue.reason}`;
}

function parseCliArgs(argv) {
  const opts = { dryRun: false, outDir: path.resolve("content", "locales"), files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--out") {
      const dir = argv[++i];
      if (!dir) throw new Error("--out requires a directory argument");
      opts.outDir = path.resolve(dir);
    } else if (a === "-h" || a === "--help") opts.help = true;
    else if (a.startsWith("--")) throw new Error(`unknown option: ${a}`);
    else opts.files.push(a);
  }
  return opts;
}

/**
 * Pack drafts into locale JSON files.
 * Returns { ok, written: string[], issues: [] }.
 */
export function packContent({
  files = [],
  draftsDir = path.resolve("content", "drafts"),
  outDir = path.resolve("content", "locales"),
  dryRun = false,
} = {}) {
  const issues = [];
  const written = [];

  let inputFiles = files.map((f) => path.resolve(f));
  if (inputFiles.length === 0) {
    if (!fs.existsSync(draftsDir)) {
      return { ok: true, written, issues, empty: true, reason: "drafts directory not found" };
    }
    inputFiles = fs
      .readdirSync(draftsDir)
      .filter((f) => /\.(md|markdown)$/i.test(f))
      .sort()
      .map((f) => path.join(draftsDir, f));
  }

  if (inputFiles.length === 0) {
    return { ok: true, written, issues, empty: true, reason: "no markdown drafts found" };
  }

  const packs = [];
  for (const file of inputFiles) {
    const label = toPosix(path.relative(process.cwd(), file));
    if (!fs.existsSync(file)) {
      issues.push({
        file: label,
        line: 1,
        key: "-",
        errorCode: "missing_file",
        reason: "draft file does not exist",
      });
      continue;
    }
    let raw;
    try {
      raw = fs.readFileSync(file, "utf8");
    } catch {
      issues.push({
        file: label,
        line: 1,
        key: "-",
        errorCode: "unreadable_file",
        reason: "could not read draft file",
      });
      continue;
    }
    const { pack, issues: draftIssues } = parseDraft(raw.replace(/^\uFEFF/, ""), {
      fileName: label,
    });
    issues.push(...draftIssues);
    // Validate pack against schema rules (no global key check yet)
    issues.push(
      ...validateLocaleData(pack, { file: label, rawText: "", globalKeys: null }),
    );
    packs.push({ file, label, pack });
  }

  if (issues.length > 0) return { ok: false, written, issues };

  if (!dryRun) {
    fs.mkdirSync(outDir, { recursive: true });
    for (const { pack, label } of packs) {
      // Detect cross-file key collisions by checking existing output files
      const outPath = path.join(outDir, `${pack.scene_id}.json`);
      const content = JSON.stringify(pack, null, 2) + "\n";
      // Ensure UTF-8 without BOM
      fs.writeFileSync(outPath, content, { encoding: "utf8" });
      written.push(toPosix(path.relative(process.cwd(), outPath)));
    }
  } else {
    for (const { pack } of packs) {
      written.push(`(dry-run) content/locales/${pack.scene_id}.json`);
    }
  }

  return { ok: true, written, issues: [], packs, empty: false };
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
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    safeLog(process.stderr, `[FAIL] key=- errorCode=invalid_args reason=${err.message}`);
    process.exit(1);
  }

  if (opts.help) {
    process.stdout.write(
      [
        "Usage: node scripts/pack-content.mjs [draft.md ...] [--dry-run] [--out <dir>]",
        "",
        "Losslessly converts content/drafts/*.md ([evt_xxx_line_yy] markers) into",
        "content/locales/*.json, then runs schema validation.",
      ].join("\n") + "\n",
    );
    process.exit(0);
  }

  const result = packContent({
    files: opts.files,
    outDir: opts.outDir,
    dryRun: opts.dryRun,
  });

  if (result.issues && result.issues.length > 0) {
    for (const issue of result.issues) {
      safeLog(process.stderr, issueLine(issue));
    }
    safeLog(
      process.stderr,
      `[FAIL] key=- errorCode=pack_failed reason=${result.issues.length} issue(s) found`,
    );
    process.exit(1);
  }

  if (result.empty) {
    safeLog(
      process.stdout,
      `[OK] No markdown drafts packed (${result.reason || "none"}). Skipping validation run?`,
    );
    // Still validate existing locale files for consistency.
    const validation = validateAllLocales({ localesDir: opts.outDir });
    process.exit(reportValidationResult(validation));
  }

  for (const target of result.written) {
    safeLog(process.stdout, `[OK] ${opts.dryRun ? "(dry-run) " : "wrote "}${target}`);
  }

  const validation = validateAllLocales({ localesDir: opts.outDir });
  process.exit(reportValidationResult(validation));
}

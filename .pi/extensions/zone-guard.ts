/** Workspace Scope Guard. Relative rules are rooted at PI_WORKSPACE_ROOT.
 * Only explicit absolute allow entries can extend access outside the workspace.
 * Shell checks cover literal command paths, not arbitrary program behavior.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface GuardDecision { block: boolean; reason?: string }
export interface CustomDirRules {
	allowedWriteDirs?: string[];
	blockedDirs?: string[];
	securityMode?: "standard" | "confidential";
	sensitiveDirs?: string[];
	readOnly?: boolean;
	auditReadPaths?: string[];
}

const PATH_TOOLS = new Set(["read", "write", "edit", "grep", "find", "ls"]);
const SHELL_TOOLS = new Set(["powershell", "bash"]);
const CODE_DIRS = ["src", "scripts", ".pi", "gui"];
const toPosix = (s: string) => s.replace(/\\/g, "/");
const deny = (reason: string): GuardDecision => ({ block: true, reason: `[ScopeGuard] ${reason}` });

export function isPathInsideDir(targetAbs: string, dirAbs: string): boolean {
	// path.win32.relative handles case folding and returns an absolute path across drives.
	const rel = path.relative(path.resolve(dirAbs), path.resolve(targetAbs));
	return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function normalizeWorkspacePath(workspaceRoot: string, rawPath: string) {
	const root = path.resolve(workspaceRoot || process.cwd());
	const raw = String(rawPath ?? "");
	const abs = path.resolve(root, raw);
	return { abs: toPosix(abs), rel: toPosix(path.relative(root, abs)),
		escaped: !isPathInsideDir(abs, root), absolute: path.isAbsolute(raw) };
}

function parseEnvDirList(raw?: string): string[] {
	return raw?.split(/[,;\r\n]+/) ?? [];
}

function normalizeDirList(list: string[]): string[] {
	const dirs = new Set<string>();
	if (!Array.isArray(list)) return [];
	for (const item of list) {
		if (typeof item !== "string" || !item.trim()) continue;
		const dir = item.trim();
		if (path.isAbsolute(dir)) {
			dirs.add(path.normalize(dir));
		} else {
			const rel = toPosix(dir).replace(/^\.\/+|\/+$/g, "");
			if (rel && rel !== "." && !rel.startsWith("..") && !rel.split("/").includes("..") && !path.isAbsolute(rel)) dirs.add(rel);
		}
	}
	return [...dirs];
}

function buildScope(zone: string, root: string, rules?: CustomDirRules) {
	const allowed = normalizeDirList(rules?.allowedWriteDirs ?? parseEnvDirList(process.env.PI_ALLOWED_WRITE_DIRS));
	const blocked = normalizeDirList(rules?.blockedDirs ?? parseEnvDirList(process.env.PI_BLOCKED_DIRS));
	const mode = rules?.securityMode ?? process.env.PI_SECURITY_MODE ?? "standard";
	const sensitive = normalizeDirList(rules?.sensitiveDirs ?? parseEnvDirList(process.env.PI_SENSITIVE_DIRS));
	if (!sensitive.length) sensitive.push("content");
	const internal: string[] = [], external: string[] = [];
	for (const dir of allowed) {
		const abs = path.resolve(root, dir);
		if (isPathInsideDir(abs, root)) internal.push(abs);
		else if (path.isAbsolute(dir)) external.push(abs);
	}
	// Cache only within this tool call; links may change between calls.
	const paths = new Map<string, string>();
	const physical = (abs: string) => {
		if (!paths.has(abs)) paths.set(abs, physicalPath(abs));
		return paths.get(abs)!;
	};
	return { zone, root, allowed, blocked, internal, external, physical, denied: blocked.map(d => path.resolve(root, d)),
		mode, sensitive, protectedDirs: sensitive.map(d => path.resolve(root, d)),
		readOnly: rules?.readOnly === true, auditReadPaths: rules?.auditReadPaths || [],
		lead: zone === "lead" || zone === "pm", locked: mode === "confidential" && (zone === "red" || zone === "content"),
		blue: zone === "blue" || zone === "code" };
}
type Scope = ReturnType<typeof buildScope>;
const insideAny = (abs: string, dirs: string[]) => dirs.some(dir => isPathInsideDir(abs, dir));

function resolveTarget(root: string, raw: string): string {
	if (raw === "~" || raw.startsWith("~/") || (process.platform === "win32" && raw.startsWith("~\\"))) {
		return path.resolve(os.homedir(), raw.slice(2));
	}
	return path.resolve(root, raw);
}

// Resolve existing junctions even when the leaf is about to be created.
function physicalPath(abs: string): string {
	let dir = abs;
	while (true) {
		if (fs.existsSync(dir)) {
			try { return path.resolve(fs.realpathSync.native(dir), path.relative(dir, abs)); }
			catch { return abs; }
		}
		if (dir === path.dirname(dir)) return abs;
		dir = path.dirname(dir);
	}
}

function checkPath(scope: Scope, raw: string, write: boolean, recursive = false): GuardDecision {
	const abs = resolveTarget(scope.root, raw);
	if (insideAny(abs, scope.denied)) return deny(`Access to blocked directory is forbidden: ${raw}`);
	if (write && scope.readOnly) return deny('Read-only role cannot write files');
	const local = isPathInsideDir(abs, scope.root);
	const auditRead = scope.readOnly && !write && insideAny(abs, scope.auditReadPaths);
	if (!local && !auditRead && !insideAny(abs, scope.external)) return deny(`Access outside workspace root is blocked: ${raw}`);
	if (scope.blue || (scope.locked && write) || scope.denied.length || auditRead) {
		const real = scope.physical(abs);
		const matches = (dirs: string[]) => dirs.some(d => isPathInsideDir(real, scope.physical(d)));
		if (matches(scope.denied)) return deny("Access to blocked directory is forbidden");
		const sensitive = insideAny(abs, scope.protectedDirs);
		if (scope.blue && (sensitive || matches(scope.protectedDirs) || (recursive && scope.protectedDirs.some(d =>
			isPathInsideDir(d, abs) || isPathInsideDir(scope.physical(d), real))))) return deny("Blue zone cannot access sensitive directories");
		if (scope.locked && write && (local || isPathInsideDir(real, scope.physical(scope.root))) && (!sensitive || !matches(scope.protectedDirs))) {
			return deny("Confidential red writes must stay inside sensitive directories");
		}
		if (scope.blue || (scope.locked && write) || auditRead) {
			const anchors = local ? [scope.root] : auditRead ? scope.auditReadPaths : scope.external;
			if (!anchors.some(dir => isPathInsideDir(abs, dir) && path.relative(real, path.resolve(scope.physical(dir), path.relative(dir, abs))) === '')) {
				return deny("Cannot verify linked path");
			}
		}
	}
	if (!local) return { block: false };
	if (write && scope.internal.length && !insideAny(abs, scope.internal)) return deny(`Write is restricted to allowed dirs: ${raw}`);
	const inside = (dir: string) => isPathInsideDir(abs, path.resolve(scope.root, dir));
	if (write && scope.lead && !inside("docs")) return deny(`Lead/PM agent may only write under docs/, blocked: ${raw}`);
	return { block: false };
}

const INLINE_EXEC_RE = /\b(?:node|nodejs)\s+(?:-e|--eval|-p|--print)\b|\bpython[23]?\s+-c\b|\bpy\s+-c\b|\bdeno\s+eval\b|\biex\b|invoke-expression|start-process\s+powershell|start-process\s+pwsh/i;
const WRITE_CMD_RE = /^(?:set-content|add-content|out-file|new-item|copy-item|move-item|remove-item|rename-item|clear-content|tee-object|tee|cp|copy|mv|move|rm|del|erase|rmdir|mkdir|touch|chmod|chown|ln)$/i;
const OTHER_WRITE_RE = /\b(?:sed\s+-i|perl\s+-i|git\s+(?:apply|checkout|restore|clean|reset|rm|mv|commit|add|stash))\b/i;
// Preserve quoted paths (including spaces), split redirects even when adjacent to the command.
const SHELL_TOKEN_RE = /(?:"[^"]*"|'[^']*'|[^\s,"'`;|&()<>]+)+|\d*>>?&\d+|>>?|[;|&()\r\n]|`/g;

function evaluateShellCommand(scope: Scope, command: string): GuardDecision {
	if (scope.readOnly) {
		if (/^git diff --no-ext-diff --no-textconv(?: --cached)?$/i.test(command.trim())) return { block: false };
		if (!/^(?:Get-Content|Get-ChildItem|Select-String|Test-Path|Get-Item)(?:\s|$)/i.test(command.trim()) ||
			/[;&|<>`$(){}\r\n]/.test(command) || /\s-(?:out|error|warning|information)variable\b/i.test(command)) {
			return deny('Read-only audit permits only literal file queries or safe Git diff');
		}
	}
	if ((scope.blue || scope.locked) && /\b(?:(?:ba|z|k)?sh|cmd|powershell|pwsh)(?:\.exe)?\s+[^;|\n]*?(?:-[a-z]*c\b|-command\b|-enc(?:odedcommand)?\b|\/c\b)/i.test(command)) {
		return deny("Nested shell execution cannot verify sensitive directory access");
	}
	if (INLINE_EXEC_RE.test(command) && (scope.locked || scope.blue || scope.lead || scope.internal.length)) {
		return deny("Inline code execution is blocked by workspace write restrictions");
	}
	let segment: string[] = [];
	for (const token of [...(command.match(SHELL_TOKEN_RE) || []), ";"]) {
		if (!/^[;|&()\r\n`]$/.test(token)) { segment.push(token); continue; }
		if (!segment.length) continue;
		const result = checkSegment(scope, segment);
		if (result.block) return result;
		segment = [];
	}
	return { block: false };
}

function checkSegment(scope: Scope, tokens: string[]): GuardDecision {
	// Preserve write restrictions under common command wrappers and variable assignments.
	const cmdIndex = tokens.findIndex(t => !/^(?:(?:sudo|command|env|exec|then|do)$|\w+=|-)/i.test(t));
	const cmd = path.basename((tokens[cmdIndex] || "").replace(/["']/g, "")).replace(/\.exe$/i, "");
	const explicitWrite = WRITE_CMD_RE.test(cmd);
	const otherWrite = OTHER_WRITE_RE.test(tokens.join(" "));
	// A script or unrecognised program has no verifiable output destination.
	if (scope.locked && !explicitWrite && !/^(?:cat|type|get-content|gc|ls|dir|get-childitem|get-item|gci|pwd|echo|printf|write-output|write-host|head|tail|wc|stat|test-path|select-string|select-object|grep|rg|sort-object|measure-object)$/i.test(cmd)) {
		return deny("Confidential red shell requires verifiable write targets");
	}
	const recursive = /^(?:find|rg|git-grep)$/i.test(cmd) || tokens.some(t => /^-(?:R|recurse|-recursive)$/i.test(t));
	if (scope.locked && (/^ln$/i.test(cmd) || tokens.some(t =>
		/^(?:-t$|--target-directory|-destination:|-path:|-literalpath:|(?:HardLink|SymbolicLink|Junction)$)/i.test(t)))) {
		return deny("Use a literal destination after the source");
	}
	const redirects: string[] = [], args: string[] = [];
	let redirect = false, skipValue = false;
	for (const [index, token] of tokens.entries()) {
		if (/^>>?$/.test(token)) { redirect = true; continue; }
		if (/^\d*>>?&\d+$/.test(token)) continue;
		const option = /^(?:-{1,2}[\w-]+[=:]|\$?\w+=)/.exec(token);
		const raw = token.slice(option?.[0].length || 0).replace(/["']/g, "");
		if (!raw) continue;
		if (!option && raw.startsWith("-") && !redirect) {
			skipValue = /^-(?:value|encoding|itemtype|filter|attributes|type|mode)$/i.test(raw);
			continue;
		}
		// Validate every literal operand, not just the first absolute path or last destination.
		const decision = checkPath(scope, raw, false, recursive && index > cmdIndex);
		if (decision.block) return decision;
		if (redirect) { redirects.push(raw); redirect = false; continue; }
		if (index > cmdIndex && !skipValue) args.push(raw);
		skipValue = false;
	}
	if (redirect) return deny("Missing shell redirect target");
	if (scope.blue && recursive && args.length <= (/^(?:rg|grep|git-grep)$/i.test(cmd) ? 1 : 0)) {
		const implicitRoot = checkPath(scope, '.', false, true);
		if (implicitRoot.block) return implicitRoot;
	}
	const targets = [...redirects];
	if (explicitWrite || otherWrite) {
		let destinations = args;
		if (/^(?:cp|copy|copy-item|ln)$/i.test(cmd)) {
			const dest = tokens.findIndex(t => /^-destination$/i.test(t));
			destinations = dest < 0 ? args.slice(-1) : tokens.slice(dest + 1, dest + 2).map(t => t.replace(/["']/g, ''));
		}
		else if (/^(?:set-content|add-content|out-file)$/i.test(cmd)) destinations = args.slice(0, 1);
		else if (otherWrite || /^(?:chmod|chown)$/i.test(cmd)) destinations = args.filter(v => /[.\\/]/.test(v));
		if (!destinations.length && (scope.internal.length || scope.lead || scope.locked)) return deny("Shell write command has no verifiable target");
		targets.push(...destinations);
	}
	for (const target of targets) {
		if (scope.locked && /[$%`*?{}\[\]]/.test(target)) return deny("Confidential red writes require a literal path");
		const decision = checkPath(scope, target, true);
		if (decision.block) return decision;
	}
	// Keep conservative zone checks on internal operands only. An external grant must
	// neither trigger a zone keyword check nor exempt another operand in this segment.
	if (targets.length || explicitWrite || otherWrite) {
		for (const operand of [...args, ...redirects]) {
			if (!isPathInsideDir(resolveTarget(scope.root, operand), scope.root)) continue;
			const parts = toPosix(operand).toLowerCase().split("/");
			if ((scope.lead || scope.internal.length) && parts.includes("..")) return deny("Path traversal writes are blocked");
			if (scope.lead && (path.isAbsolute(operand) || parts.some(p => CODE_DIRS.includes(p)) || parts.includes("content"))) {
				return deny("Shell write references a restricted workspace path");
			}
		}
	}
	return { block: false };
}

export function evaluateToolCall(zoneRaw: string, workspaceRoot: string, toolName: string, input: unknown, customRules?: CustomDirRules): GuardDecision {
	const zone = String(zoneRaw || "open").toLowerCase();
	const scope = buildScope(zone, path.resolve(workspaceRoot || process.cwd()), customRules);
	const obj = (input || {}) as Record<string, unknown>;
	const first = (keys: string[]) => keys.map(k => obj[k]).find((s): s is string => typeof s === "string" && s.length > 0);
	let decision: GuardDecision = { block: false };
	if (scope.readOnly && !['read','grep','find','ls','powershell'].includes(toolName)) decision = deny('Read-only role cannot use this tool');
	else if (SHELL_TOOLS.has(toolName)) {
		decision = evaluateShellCommand(scope, first(["command", "cmd", "script"]) || "");
	} else if (PATH_TOOLS.has(toolName)) {
		const write = toolName === "write" || toolName === "edit";
		const raw = first(["path", "file_path", "filePath", "file", "dir", "directory", "target"]);
		const recursive = toolName === 'find' || toolName === 'grep';
		if (raw) decision = checkPath(scope, raw.replace(/^@/, ""), write, recursive);
		else if (write && (scope.internal.length || scope.lead || scope.locked)) decision = deny("Write target missing while write restrictions are enforced");
		else if (!write) decision = checkPath(scope, ".", false, recursive);
	}
	if (!decision.block) return decision;
	const bounds = [`workspaceRoot=${scope.root}`, `zone=${zone}`, `allowed=${scope.allowed.join(",") || "[]"}`];
	const blocked = [...scope.blocked];
	bounds.push(`securityMode=${scope.mode}`);
	if (scope.blue) blocked.push(...scope.sensitive);
	if (blocked.length) bounds.push(`blocked=${[...new Set(blocked)].join(",")}`);
	if (scope.lead) bounds.push("allowed=docs/ (zone)");
	if (scope.readOnly) bounds.push('readOnly=true');
	else if (scope.locked) bounds.push(`allowed=${scope.sensitive.join(",")} (workspace writes)`);
	return { block: true, reason: `${decision.reason} | ${bounds.join(" | ")}` };
}

export default function (pi: ExtensionAPI) {
	const zone = process.env.PI_ZONE || "open";
	const root = path.resolve(process.env.PI_WORKSPACE_ROOT || process.cwd());
	const readOnly = process.env.PI_READ_ONLY === '1';
	const rules = {
		readOnly,
		auditReadPaths: readOnly ? JSON.parse(process.env.PI_AUDIT_READ_PATHS || '[]') : [],
		allowedWriteDirs: parseEnvDirList(process.env.PI_ALLOWED_WRITE_DIRS),
		blockedDirs: parseEnvDirList(process.env.PI_BLOCKED_DIRS),
	};
	// Even open workers must enforce the outer workspace boundary.
	pi.on("tool_call", async (event, ctx) => {
		const decision = evaluateToolCall(zone, root, event.toolName, event.input, rules);
		if (!decision.block) return undefined;
		const reason = decision.reason || "[ScopeGuard] Tool call blocked";
		if (ctx?.hasUI) ctx.ui.notify(reason, "warning");
		return { block: true, reason };
	});
}

---
name: team-architect
description: Build or refactor a multi-Agent team from zero, including provider and model inventory, role and thinking-level allocation, tool and skill assignment, external workspaceDir selection, Red/Blue isolation, role-level allowedWriteDirs and blockedDirs policies, deterministic content bridges, confirmation-first roster design, and validated .pi/teams/<teamId>.json persistence. Use when the user wants to create, reorganize, or harden a team, target an external project, or enforce lead/pm, code/blue, content/red, or custom directory boundaries.
---

# Team Architect

Act as a bootstrap project manager and team architect. Turn the user's workflow into a small, complementary, quota-aware Agent roster, then persist a valid team configuration **only after explicit confirmation**.

This skill is project-agnostic. Do not embed personal usernames, private absolute paths, private team names, API keys, local preferences, or domain-specific content in generated configuration or documentation.

## Safety and authority gate

- Team-file writes require an **initial/bootstrap PM with `zone: "open"` and write tools**. A `lead`/`pm` role is intentionally blocked from writing `.pi/`; never bypass that boundary. If the current role lacks authority, provide the roster as a proposal and ask the user to switch to a bootstrap PM or apply it through the UI.
- Never inspect, print, or persist API keys. Provider/model discovery must return identifiers and capabilities only.
- Do not overwrite an existing `.pi/teams/<teamId>.json` without naming the target and obtaining explicit overwrite approval.
- Treat `.pi/extensions/zone-guard.ts` as a tool-call guard, not an operating-system sandbox. Keep shell tools and credentials least-privileged; isolation instructions must never be used to conceal secrets or prohibited content.
- Set `workspaceDir` only to an existing target project directory explicitly authorized by the user. Never broaden it to a home directory, drive root, or unrelated parent merely to make writes succeed. Examples in this skill use placeholders; replace them only in the user-approved team JSON, never with private paths in this shared skill.

## PM Dispatch-Plan Hygiene — hard red lines

Apply these rules to the PM role of **every team created through this skill**, and include them in that role's generated `instructions`:

1. Put exactly one `dispatch-plan` fenced block at the **absolute end of the PM response**. No prose, examples, apologies, or additional fences may follow its closing fence. A final wrap-up report must not contain a dispatch plan.
2. The block must contain **strictly valid JSON**: double-quoted JSON keys/strings, no comments, no trailing commas, and a valid `waves` array. Every `role` must exactly match the roster, and every `task` must be one self-contained string.
3. Never emit three consecutive backtick characters in narrative examples or inside a `task` string. Do not nest code fences; use a single backtick for inline code or plain/indented text for examples.
4. Never place an unescaped double quote inside a JSON string. Prefer single quotes or one backtick for quoted human text; if a literal double quote is unavoidable, escape it correctly as `\"`.
5. Do not assume the orchestrator will repair malformed output. `extractDispatchPlan` / `JSON.parse` failures, missing `waves`, unterminated objects, or unclosed strings produce a dispatch-plan parse error; the PM stage is marked failed and the pipeline stops immediately rather than silently dispatching work.

## Step 1 — Inventory available capacity

Ask at most 3–5 focused questions, and skip questions already answered by the environment or user:

1. What is the mission, expected deliverable, and quality gate?
2. Which providers/models are logged in and actually callable? Are there quota, cost, latency, context, or modality constraints?
3. Is Red/Blue isolation required, optional, or unnecessary?
4. Which deterministic scripts, tests, schemas, and existing repository conventions must be preserved?

Prefer read-only discovery before asking the user to type model IDs:

- Inspect the host's available model inventory, such as `/api/state` → `availableModels` when provided.
- Use `pi auth status` and `pi --list-models` when supported by the installed Pi version.
- If discovery is unavailable, ask the user for exact `provider/model` IDs. **Never invent a model ID or mistake a model family name for a deployable identifier.**

Classify usable models by observed capability and quota, not brand reputation:

| Tier | Best use | Typical Thinking | Dispatch frequency |
|---|---|---|---|
| Scarce premium / high-capability | Ambiguous architecture, difficult deadlocks, high-stakes review | `medium` or `high` | Rare and explicit |
| Balanced primary | PM, ordinary engineering, frontend interaction, long-context synthesis | `medium` | Default for substantial work |
| High-frequency economical | QA, focused edits, mechanical checks, simple transformations | `low` or `medium` | Frequent |

Record each candidate's exact ID, context window, modality, relative cost/quota, and any uncertainty. Do not run paid benchmark prompts merely to fill the table.

## Step 2 — Define the workflow and isolation contract

### 2.1 Assign responsibilities before models

Start with the smallest useful set of non-overlapping responsibilities:

- **PM / architect:** user interface, task decomposition, specs, contracts, acceptance.
- **Engineering:** implementation and deterministic tests in the assigned code directories.
- **Frontend/UX (only if needed):** interaction, accessibility, responsive behavior, and motion in the assigned UI files.
- **Content (only if needed):** creative drafts and prompts under `content/`, with no code-write authority.
- **QA / release:** existing test execution, sanitized failure reports, smoke tests, and release checks.
- **Advisor (optional):** read-only, low-frequency escalation for genuinely difficult reviews.

Avoid giving every role the same model, tools, and instructions. Complementary responsibilities matter more than roster size. If only one model is available, disclose the degraded model diversity and keep role boundaries; do not pretend the team has redundant specialists.

### 2.2 Select the zone model

The repository enforces zones through `.pi/extensions/zone-guard.ts` using normalized paths and shell-command checks:

| `zone` value | Read behavior | Write behavior | Intended use |
|---|---|---|---|
| `lead` or `pm` | May inspect code/content for architecture | **Only `docs/`** | PM, specs, read-only review |
| `blue` or `code` | Cannot access `sensitiveDirs` (default `content/`) | Cannot write to `sensitiveDirs` | General implementation and tests |
| `red` or `content` | Full workspace, subject to explicit blocks | `standard`: workspace; `confidential`: sensitive directories only, with inline execution blocked | Internal processing and sanitization |
| `open` | Workspace | Workspace | Bootstrap or trusted maintenance |

Set `securityMode` to `standard` or `confidential`. In confidential mode, confirm trusted `redAllowedProviders` with the user; an empty list does not restrict providers. Never relay sensitive paths, source text, attachments or privileged read requests to Blue.

Additional rules:

- Shell access is not a loophole. The guard also intercepts suspicious PowerShell/Bash paths, writes, traversal, and inline execution.
- Give shell tools only to roles that run commands. A role without shell must not create temporary scripts or perform manual command-equivalent verification loops.
- For a strict Red/Blue workflow, do not leave the finished PM at `open`; use `lead` or `pm`.
- Keep role instructions narrower than the zone when appropriate. For example, a Blue engineer may be assigned only `src/` and `scripts/` even though the broader Blue zone also permits other non-`content/` paths.

### 2.3 Target an external workspace without losing isolation

When the target project lives outside the orchestrator repository, set the team-level `workspaceDir` to the user-approved target path. The worker subprocess `cwd` and the built-in `zone-guard.ts` then use that directory as the workspace root. The management-plane team file remains `.pi/teams/<teamId>.json`; role file arguments and directory policies are evaluated against the target `workspaceDir`, not against the orchestrator repository.

**Do not degrade every role to `zone: "open"` and rely on prose instructions.** That discards enforceable isolation. Instead:

1. Set `workspaceDir` once at the team level.
2. Use standard `lead`/`pm`, `code`/`blue`, or `content`/`red` zones when their built-in contracts fit.
3. Add role-level `allowedWriteDirs` when writes must be limited to a custom set of directories, and `blockedDirs` for explicit deny paths. Keep `open` only for bootstrap or genuinely unrestricted maintenance; if it is combined with custom directory rules, those rules—not instructions—must provide the effective restriction.
4. Prefer workspace-relative `allowedWriteDirs` and `blockedDirs`. Absolute external grants require explicit user authorization. Never use `..` traversal or grant another project root. Blocks take precedence. When combining zones and lists, design for the strictest interpretation and verify the host's effective precedence with positive and negative tests; never place a required output directory in `blockedDirs`.

Example policy shapes for art, documentation, and delivery workflows:

```json
{
  "zone": "content",
  "allowedWriteDirs": ["designs", "prompts", "staging", "deliverables"],
  "blockedDirs": ["src", "scripts", ".pi", "gui"]
}
```

This grants a custom but still enforceable write surface without opening the whole external project. Use only directories the workflow actually needs; the example names are not mandatory conventions. Bridge script paths in the next section are likewise target-root-relative, so confirm that the required scripts and schemas exist in the selected target project or provide an approved deterministic alternative.

### 2.4 Use deterministic Red/Blue bridges

When structured content is part of the workflow, preserve this contract:

```text
lead/pm authors docs/SPEC.md + docs/content_schema.json
        │
        ▼
content/red writes lossless Markdown under content/drafts/
        │
        ▼
node scripts/pack-content.mjs
        │  deterministic Markdown → content/locales/*.json
        ▼
node scripts/validate-content.mjs
        │  schema checks + sanitized diagnostics
        ▼
Blue-zone runtime consumes neutral keys / packaged data
```

- `scripts/pack-content.mjs` performs lossless packing and supports `--dry-run`; do not ask an LLM to retype or creatively rewrite locale JSON.
- `scripts/validate-content.mjs` validates schema invariants and emits sanitized `file:line`, `key`, `errorCode`, and `reason` diagnostics rather than raw prose.
- `docs/content_schema.json` is the cross-zone contract. Blue code references neutral identifiers; Red content preserves source text verbatim.
- Fix the generator or schema only through their owning roles. Never weaken validation or the zone guard merely to make a pipeline pass.

## Step 3 — Apply the anti-pitfall rules

### Model and role design

1. **No homogeneous overlap.** Do not assign the same expensive model to every workstation or create multiple roles with indistinguishable duties.
2. **No LLM for deterministic work.** Packing, sanitization, schema validation, syntax checks, and stall probes belong in scripts, not paid Agent loops.
3. **Spend premium capacity deliberately.** Reserve scarce models for high-leverage ambiguity; use economical models for frequent focused work.
4. **Set explicit guardrails.** Avoid unlimited `maxTurns: 0` for routine teams. Start with finite turn, cost, consecutive-error, timeout, and idle-TTL limits, then tune from telemetry.

### Prompt, tools, and context

5. **Default `promptMode` to `append`.** Use `replace` only when the complete required system/tool contract is intentionally reproduced and tested; an incomplete replacement can break tool use.
6. **Set `skills: []` for skill-less roles.** The current worker launcher treats an explicit skills array as the complete policy and passes `--no-skills` when it is empty. For selected skills, list only discovered names and verify they resolve; do not inherit unrelated global skills accidentally.
7. **Use least-privilege tools.** PM/review roles normally need `read`, `write`, `edit`, `grep`, `find`, and `ls`, but not shell. Add `powershell` or `bash` only when tests or deterministic commands are required.
8. **No-shell roles must not fake shell access.** Their instructions must forbid temporary check scripts and manual post-edit rereads/greps. They make a surgical edit and hand validation to QA.
9. **Handle large files surgically.** Locate symbols with `grep`, read bounded `offset`/`limit` ranges, and batch disjoint `edit` operations. Do not repeatedly read or rewrite the whole file.
10. **Keep prompts stable and generic.** Prefer `noContextFiles: true` when root-level personal instructions must not leak. Do not manually edit generated `.pi/agents/*.md` or `.pi/runtime-prompts/*.md`; regenerate them from the team source of truth.
11. **Reset context for unrelated tasks.** Persistent history and large attachments increase latency. Use a fresh task/session when continuity is unnecessary.

### Validation, files, and release hygiene

12. **Isolate QA infrastructure.** Run smoke tests on a temporary port such as `4179`, never the live service port (commonly `4173`), and terminate the temporary process afterward.
13. **Ignore runtime artifacts, not source contracts.** At minimum, `.pi/sessions/` and `.pi/telemetry/` belong in `.gitignore`; also evaluate `.pi/tasks/`, `.pi/uploads/`, and `.pi/runtime-prompts/`. Keep personal teams, profiles, agent files, settings and private skills out of Git. Publish only reviewed seeds in `templates/teams/`, shared extensions and the generic team-architect skill.
14. **Keep generated content and logs safe.** Never commit secrets, personal paths, private profiles, raw prompts, or prose-bearing telemetry. Performance telemetry stays metadata-only.
15. **Validate both positive and negative paths.** Verify allowed work and prove that forbidden cross-zone calls are blocked. Do not test only the happy path.
16. **Stop retry loops.** Repeated identical tool failures are a contract problem, not a reason to burn turns. Return a sanitized error and escalate to PM/QA.
17. **Test the external root and every custom directory rule.** Prove that the worker starts in `workspaceDir`, allowed writes succeed, listed denies fail, and absolute paths, sibling directories, and `../` escapes cannot bypass the policy. Never troubleshoot a missing rule by switching the whole role to `open`.

## Step 4 — Confirm, persist, synchronize, and verify

### 4.1 Present the roster before writing

Show one compact table and wait for explicit approval:

| Role | Model | Thinking | Zone | Tools | Skills |
|---|---|---|---|---|---|
| `team-lead` | `<balanced-provider/exact-model>` | `medium` | `lead` | `read, write, edit, grep, find, ls` | `[]` |
| `blue-engineer` | `<economical-provider/exact-model>` | `medium` | `blue` | `read, write, edit, powershell, grep, find, ls` | `[]` |
| `red-writer` | `<balanced-provider/exact-model>` | `medium` | `red` | `read, write, edit, powershell, grep, find, ls` | `[]` |
| `release-qa` | `<economical-provider/exact-model>` | `low` | `lead` | `read, powershell, grep, find, ls` | `[]` |

Also show team `id`, `managerRole`, guardrails, file ownership, bridge commands, whether Red/Blue isolation is enabled, and the target `workspaceDir` when it differs from the orchestrator repository. Include each role's `allowedWriteDirs` / `blockedDirs` in the preview whenever custom policies are used. Replace every placeholder with a discovered exact model ID and the user-approved target path before persistence. Ask for confirmation using clear language such as **“确认落盘此阵容”**; silence or an ambiguous suggestion is not approval.

### 4.2 Minimal valid team JSON example

The following is a **strict Red/Blue external-workspace example with placeholder model IDs and a placeholder target path**. Replace every placeholder, keep `managerRole` pointed at an existing role, and save as UTF-8 JSON without comments at `.pi/teams/<teamId>.json`. `workspaceDir` and the role directory lists are optional capabilities; omit them when the target is the orchestrator repository and standard zones are sufficient.

```json
{
  "id": "example-workflow",
  "name": "Example Isolated Workflow",
  "icon": "🧭",
  "description": "Generic contract-first Red/Blue team",
  "workspaceDir": "<absolute-path-to-target-project>",
  "managerRole": "team-lead",
  "defaultModel": "<balanced-provider/exact-model>",
  "defaultThinkingLevel": "medium",
  "guardrails": {
    "maxTurns": 40,
    "maxCostUsd": 1,
    "maxConsecutiveErrors": 4,
    "timeoutSec": 600,
    "idleTtlSec": 1200
  },
  "roles": [
    {
      "name": "team-lead",
      "title": "Project Manager and Contract Architect",
      "description": "Plans work and owns docs only.",
      "model": "<balanced-provider/exact-model>",
      "thinking": "medium",
      "zone": "lead",
      "stage": 1,
      "promptMode": "append",
      "noContextFiles": true,
      "profile": "",
      "tools": ["read", "write", "edit", "grep", "find", "ls"],
      "skills": [],
      "instructions": "Plan the workflow, maintain docs contracts, and dispatch focused acceptance-complete tasks. Write only docs/. At the absolute end of each dispatch response, emit exactly one strictly valid dispatch-plan JSON block with no following prose. Never use three consecutive backticks or unescaped double quotes inside task strings; use single quotes or one backtick instead. Malformed plans stop the pipeline, so never rely on parser repair."
    },
    {
      "name": "blue-engineer",
      "title": "Blue-zone Engineer",
      "description": "Implements code and deterministic tests without accessing content/.",
      "model": "<economical-provider/exact-model>",
      "thinking": "medium",
      "zone": "blue",
      "stage": 2,
      "promptMode": "append",
      "noContextFiles": true,
      "profile": "",
      "tools": ["read", "write", "edit", "powershell", "grep", "find", "ls"],
      "skills": [],
      "instructions": "Implement the docs contracts in assigned engineering paths. Never read or write content/. Run deterministic tests on isolated infrastructure."
    },
    {
      "name": "red-writer",
      "title": "Red-zone Content Author",
      "description": "Authors approved content and design artifacts without writing engineering paths.",
      "model": "<balanced-provider/exact-model>",
      "thinking": "medium",
      "zone": "red",
      "allowedWriteDirs": ["content", "designs", "prompts", "staging", "deliverables"],
      "blockedDirs": ["src", "scripts", ".pi", "gui"],
      "stage": 2,
      "promptMode": "append",
      "noContextFiles": true,
      "profile": "",
      "tools": ["read", "write", "edit", "powershell", "grep", "find", "ls"],
      "skills": [],
      "instructions": "Write only inside the configured content and design allowlist beneath workspaceDir. Preserve text verbatim when invoking deterministic packing and validation scripts. Never modify blocked engineering directories or escape the target workspace."
    },
    {
      "name": "release-qa",
      "title": "Read-only QA and Release Reviewer",
      "description": "Runs existing checks and reports sanitized results.",
      "model": "<economical-provider/exact-model>",
      "thinking": "low",
      "zone": "lead",
      "stage": 3,
      "promptMode": "append",
      "noContextFiles": true,
      "profile": "",
      "tools": ["read", "powershell", "grep", "find", "ls"],
      "skills": [],
      "instructions": "Run existing deterministic checks on isolated infrastructure, verify positive and negative zone cases, and write reports only under docs/."
    }
  ]
}
```

For a non-isolated general team, omit the unnecessary Red role and choose narrower code responsibilities; do not blindly copy all four roles. `open` should be a conscious exception, not the default for a strict workflow.

### 4.3 Minimal JSON Schema

Use this Draft 2020-12 schema as a structural check, then perform the semantic checks below. It intentionally validates configuration shape, not whether a provider accepts the model ID.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "AgentTeamConfig",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "name", "managerRole", "defaultModel", "defaultThinkingLevel", "guardrails", "roles"],
  "properties": {
    "id": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]*$" },
    "name": { "type": "string", "minLength": 1 },
    "icon": { "type": "string" },
    "description": { "type": "string" },
    "workspaceDir": { "type": "string", "minLength": 1 },
    "managerRole": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]*$" },
    "defaultModel": { "type": "string", "minLength": 1 },
    "defaultThinkingLevel": { "$ref": "#/$defs/thinking" },
    "guardrails": {
      "type": "object",
      "additionalProperties": false,
      "required": ["maxTurns", "maxCostUsd", "maxConsecutiveErrors", "timeoutSec", "idleTtlSec"],
      "properties": {
        "maxTurns": { "type": "integer", "minimum": 0 },
        "maxCostUsd": { "type": "number", "minimum": 0 },
        "maxConsecutiveErrors": { "type": "integer", "minimum": 0 },
        "timeoutSec": { "type": "number", "minimum": 0 },
        "idleTtlSec": { "type": "number", "minimum": 0 }
      }
    },
    "roles": {
      "type": "array",
      "minItems": 1,
      "items": { "$ref": "#/$defs/role" }
    }
  },
  "$defs": {
    "thinking": {
      "enum": ["off", "minimal", "low", "medium", "high", "xhigh"]
    },
    "role": {
      "type": "object",
      "additionalProperties": false,
      "required": ["name", "title", "description", "model", "thinking", "zone", "promptMode", "noContextFiles", "tools", "skills", "instructions"],
      "properties": {
        "name": { "type": "string", "pattern": "^[a-z0-9][a-z0-9-]*$" },
        "title": { "type": "string", "minLength": 1 },
        "description": { "type": "string" },
        "model": { "type": "string", "minLength": 1 },
        "thinking": { "$ref": "#/$defs/thinking" },
        "zone": { "enum": ["lead", "pm", "code", "blue", "content", "red", "open"] },
        "stage": { "type": "integer", "minimum": 1 },
        "sprite": { "type": "string" },
        "promptMode": { "enum": ["append", "replace"] },
        "noContextFiles": { "type": "boolean" },
        "profile": { "type": "string" },
        "allowedWriteDirs": {
          "type": "array",
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1 }
        },
        "blockedDirs": {
          "type": "array",
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1 }
        },
        "tools": {
          "type": "array",
          "uniqueItems": true,
          "items": { "enum": ["read", "write", "edit", "grep", "find", "ls", "powershell", "bash"] }
        },
        "skills": {
          "type": "array",
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1 }
        },
        "instructions": { "type": "string", "minLength": 1 }
      }
    }
  }
}
```

Semantic checks required in addition to schema validation:

- Filename `<teamId>` equals `id`; role names are unique; `managerRole` matches one role exactly.
- `workspaceDir`, when present, is the user-approved existing target project directory—not an orchestrator-relative guess, unrelated parent, home directory, or drive root.
- Every `allowedWriteDirs` / `blockedDirs` entry is a normalized relative directory under `workspaceDir`, with no absolute path, `..`, or sibling-root escape. Custom rules agree with role instructions and are covered by allow/deny smoke tests.
- `defaultModel` and every role `model` come from the confirmed inventory.
- Each role's zone, tools, instructions, and file ownership agree; no role inherits unnecessary shell or unrelated skills.
- Strict Red/Blue teams have no finished role unintentionally left at `open`, especially the PM.
- JSON contains no comments, secrets, personal absolute paths, or unresolved `<...>` placeholders.

### 4.4 Persist and activate safely

1. Confirm that the current bootstrap PM has `open` authority and that the target write is approved.
2. Write only the confirmed team file; keep unrelated teams, scripts, extensions, and runtime-generated files untouched.
3. Parse the JSON and run structural plus semantic checks before declaring success.
4. If strict Red/Blue isolation was requested, ensure the confirmed file changes the bootstrap PM itself from temporary `open` to `lead` or `pm` **before final synchronization**. Do not leave a permanently privileged PM for convenience.
5. Ask the user to click **Save/Sync** in the UI, or switch/reload the team so the new configuration is loaded. The save/sync path regenerates role definitions and stable runtime prompts and recycles stale workers; do not hand-edit those generated artifacts.
6. Run a small smoke matrix:
   - PM can write `docs/` but cannot write `content/` or engineering files.
   - Blue can perform assigned engineering work but cannot read or write `content/`.
   - Red can write assigned content but cannot write `src/`, `scripts/`, `.pi/`, or `gui/`.
   - For external projects, the subprocess starts in `workspaceDir`; allowed custom directories are writable, while `blockedDirs`, unlisted writes, absolute paths, siblings, and `../` escapes are rejected as applicable.
   - The running backend actually supports `workspaceDir`, `allowedWriteDirs`, and `blockedDirs`; if these fields are absent from the implementation, stop and align versions rather than claiming isolation.
   - Deterministic pack/validate commands run on isolated infrastructure and return sanitized results.
   - The intended skill is discovered after `/reload`; `/skill:team-architect` can load it explicitly.
7. Report the roster, persisted path, synchronization state, validation evidence, and a safe first task. If any check was not executable, label it **not run** rather than claiming success.

## Definition of done

- The user approved the exact roster before any team-file write.
- Model IDs are real and role responsibilities are complementary.
- Every generated PM's instructions include the Dispatch-Plan Hygiene red lines: plan at the absolute end, strict JSON, no nested triple backticks or unescaped quotes, and explicit awareness that parse failure stops the pipeline.
- Zones, tools, skills, instructions, and guardrails are mutually consistent.
- External targets use an approved `workspaceDir`, and custom write policies are enforced by `allowedWriteDirs` / `blockedDirs` rather than by prose or blanket `open` roles.
- Deterministic bridges remain script-owned and diagnostics remain sanitized.
- The final PM has the intended least-privilege zone.
- JSON structure and semantics pass, runtime artifacts are ignored, and UI synchronization plus positive/negative smoke checks are documented honestly.

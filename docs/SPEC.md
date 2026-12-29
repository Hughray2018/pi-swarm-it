# Project Technical Specification (MVP)

## 1. Architecture: Red / Blue Zone Separation
- **Blue Zone (`src/`, `scripts/`)**: Engine logic, state machine, UI scaffolding, data loaders, and deterministic validation/sanitization tools. Never hardcodes prose; references text exclusively by i18n key (e.g. `evt_demo_01`).
- **Red Zone (`content/`)**: Narrative drafts (`content/drafts/`), image prompts (`content/prompts/`), and packaged locale JSONs (`content/locales/`).
- **Contract Bridge (`docs/`)**: `SPEC.md`, `ROADMAP.md`, and `content_schema.json`.

## 2. Model Routing (MVP 2-Model Setup)
- **Gemini 4 Neon** (`gemini-4-neon`):
  - Main Pi session / `pm-neon`: Planning, architecture contracts, task orchestration.
  - `red-writer`: All creative narrative drafts, character cards, and image prompts.
- **DeepSeek API** (`deepseek/deepseek-flash`):
  - `blue-coder`: High-speed Blue-Zone implementation, scripts, configs, and tests.
  - `red-packer`: Zero-creativity lossless Markdown -> JSON packaging & schema validation.

## 3. Data Flow
1. `pm-neon` updates `docs/SPEC.md` & `docs/content_schema.json`.
2. `blue-coder` implements `src/` against keys & schema.
3. `red-writer` writes expressive Markdown drafts in `content/drafts/`.
4. `red-packer` converts drafts into `content/locales/*.json` and runs `node scripts/validate-content.mjs`.

## 4. Runtime Execution Architecture (v2.1 — Persistent RPC Worker Pool)
- **Transport**: `gui/server.mjs` manages a warm pool of long-lived `pi --approve --mode rpc --session-dir <dir> --session-id <sid>` subprocesses keyed by `(teamId, taskId, roleName)`.
- **Prompt Cache Stability**:
  - Compiled per-role system prompts are written to stable paths under `.pi/runtime-prompts/<teamId>__<roleName>.md` (gitignored) and only rewritten when content changes.
  - For the active Project Manager role (`findProjectManager(team)`), the team staff roster and `dispatch-plan` protocol are embedded in the PM's stable system prompt rather than repeated inside each user message.
- **Attachments**: Image uploads are transmitted via RPC `prompt.images` (`{ type: "image", data: "<base64>", mimeType }`); non-image attachments are referenced by local path in the prompt text (since `pi --mode rpc` rejects `@file` CLI arguments).
- **Lifecycle & Auto-Sleep**:
  - Each worker stores a SHA-256 `configHash` (model, thinking, zone, tools, skills, promptMode, noContextFiles, compiled system prompt). Config edits, session resets, task/team deletions, and server shutdown automatically recycle affected workers.
  - Idle workers automatically shut down cleanly (`stdin.end()`) after `guardrails.idleTtlSec` seconds (default `1200`s = 20 min; `0` disables) and seamlessly wake from their persisted `.pi/sessions/<teamId>/*.jsonl` file on the next turn.
  - Active warm worker status is exposed via `warmWorkers` in `/api/state`, `/api/events`, and `/api/runtime`; idle workers can also be slept on demand via `POST /api/workers/sleep`.

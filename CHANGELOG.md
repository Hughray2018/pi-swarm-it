# Changelog

All notable changes to SWARM IT are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

No changes yet.

## [0.3.0] - 2026-12-26

### Added
- **External Workspace Hard Isolation**: Added per-team `workspaceDir` so worker `cwd` and `zone-guard.ts` resolve against the selected target project, plus role-level `allowedWriteDirs` / `blockedDirs` for enforceable custom directory policies without blanket `open` access.
- **Guided Team Builder**: Added the project-level `team-architect` Skill and bootstrap-PM flow for provider/model inventory, confirmation-first roster design, Red/Blue isolation, external workspaces, valid team JSON/JSON Schema, PM dispatch-plan hygiene, and synchronized activation.
- **Unified Quota & Balance Monitoring**: Added a multi-channel quota and balance dashboard, grouped searchable Dsh-style model picker, and Gemini Helium preset with a 1M context-window fallback.
- **Next-Generation Three-Layer Circuit Breaker**: Added optional cash-cost limits with subscription exemption, same-tool loop and idle watchdogs, consecutive-error protection, and soft-pause checkpoints with one-click continuation.
- **Electron Desktop & Enterprise Minimalist Theme**: Added an independently ported Electron desktop application (`SWARM-IT.exe`), dedicated desktop port selection, multi-size icons, DOM reuse optimizations, and an enterprise minimalist UI theme.
- **Step 1 · PM Situational Awareness**: Added effective-workspace and role-policy truth injection, compact real-time briefings for workstation/queue/quota state, and structured worker-failure feedback to PM with preserved successful deliverables and minimal recovery guidance.

### Changed
- **PM Failure Feedback Loop**: Non-user worker failures now return sanitized diagnostic packages to PM instead of silently discarding the remaining report; automatic unbounded retry is explicitly prohibited.

### In Progress
- **Step 2 · Dynamic Wave Re-plan**: Track completed-wave review by PM so subsequent waves can be regenerated, narrowed, or closed from real delivery summaries rather than stale static plans. This remains an active implementation and validation item, not a claimed completed feature.
- **UI-1 · Enterprise Quota Modal Polish**: Track the remaining contrast and visual cleanup for provider titles, source badges, balance text shadows, light progress tracks, and dashed separators. Completion requires an enterprise-theme visual smoke check.

## [0.2.0] - 2026-12-16

### Added
- **P0/P1 Scope Guard & Lossless Sanitized Packing**: Hardened permission domains and path normalization in `.pi/extensions/zone-guard.ts`, and added deterministic lossless packing plus automatically sanitized validation through `scripts/pack-content.mjs`, `scripts/validate-content.mjs`, and `scripts/sanitize.mjs`.
- **Concurrent Multi-Pipeline & Per-Role FIFO Queues**: Added non-blocking pipeline submission, per-workstation FIFO scheduling, SSE snapshots, per-pipeline abort, and queue-depth visibility.
- **OpenCode Go & Multi-Provider Onboarding**: Added OpenCode Go onboarding, additional specialist/model integrations, dynamic persona sprite resolution, and provider authentication checks.
- **Explorer Reveal & Directory-Tree Jump**: Added reveal-in-folder for files and directories, file-tree navigation, chat-file-chip jump-to-tree, and linked preview behavior.
- **Realtime Usage, Context & Stall Telemetry**: Added live work timers, per-turn durations, pure output-token `tok/s`, cache/token usage, ring-style context indicators, and a zero-Token stall probe with sanitized `.pi/telemetry/perf.jsonl` records and a read-only perf API.
- **Native Windows Desktop Service Manager**: Added PowerShell/VBS service management for starting, stopping, and inspecting the local studio without requiring a manually maintained terminal.
- **Persistent RPC Worker Pool**: Added long-lived per-`(teamId, taskId, roleName)` RPC workers, stable runtime prompts, `WARM` workstation indicators, configurable idle sleep, seamless wake from persisted sessions, and manual worker-sleep controls.

### Changed
- **Stable Prompts & Multimodal RPC Transport**: Moved PM roster/dispatch protocol into stable system prompts and switched image attachments to RPC `prompt.images` payloads.
- **Graceful Abort**: RPC abort is attempted before process teardown so healthy warm workers can be preserved.

### Fixed
- **Scrolling, Disconnect & Single-Chat Control**: Added smart bottom-stick scrolling, timer freeze on disconnect, offline indication, and abort support for single-role chat as well as pipelines.

### Performance
- **S1/S2/S3 Optimization & `freshSession`**: Reduced inherited skill/context overhead, recycled stale workers and runtime prompts, added PM-controlled fresh worker sessions, corrected throughput to pure output tokens per second, and enriched lightweight performance telemetry.

## [0.1.0] - 2026-12-15

### Added
- Initial open-source release of Pi Studio, a zero-dependency, 16-bit pixel-styled multi-agent orchestration studio built on `@earendil-works/pi-coding-agent`.
- Visual workspace UI with per-role `idle` / `work` sprites, live quest monitor, and provider authentication status strip.
- Multi-team management (`/api/teams/*`) with hot switching and `.pi/teams/*.json` persistence.
- Multi-stage team pipeline and single-role dispatch with per-team, per-role persistent sessions (`/api/sessions/*`).
- Layered model-specific `agent.md` profiles, workspace scope isolation via `.pi/extensions/zone-guard.ts`, and a 4-layer circuit breaker (`maxTurns`, `maxCostUsd`, `maxConsecutiveErrors`, `timeoutSec`).
- Deterministic content validation and sanitization scripts under `scripts/`.
- Local Windows launchers (`start-studio.bat`, `stop-studio.bat`) and project documentation (`README.md`, `docs/SPEC.md`, `docs/content_schema.json`).

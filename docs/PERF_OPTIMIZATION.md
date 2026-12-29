# Performance Review & Stall Optimization (`docs/PERF_OPTIMIZATION.md`)

Owner: `deep-researcher` (Kimi 娘 · 兼任异步性能复盘与卡顿归因官)

## Data Source

- **Only** local sanitized telemetry log: `.pi/telemetry/perf.jsonl` (git-ignored), or the read-only API `GET /api/telemetry/perf?limit=50&role=<roleName>` (newest first).
- **Never page through raw `.pi/sessions/*.jsonl` for performance reviews.** Raw sessions contain prompts, code, prose, and large attachment payloads; they are not a lightweight telemetry source.
- Keep each review bounded to **8–10 investigation rounds**. If `perf.jsonl` is absent or lacks a field, record the observability gap and stop; do not reconstruct it from raw sessions.
- Probe constants: `STALL_WARN_SEC = 25` in `gui/server.mjs`.

Each telemetry record contains **only sanitized metadata**:
`ts, teamId, role, model, thinking, durationMs, queueWaitMs, ttftMs, turns, toolSteps, toolErrors, stallCount, maxGapSec, slowestTools, exitCode, trippedReason`.

Never write prompts, code snippets, or prose into telemetry or this document.

## Review Checklist

1. **Queue contention**: compare `queueWaitMs` against `durationMs` per workstation; flag roles with sustained wait times.
2. **Provider latency**: review `ttftMs` and `maxGapSec`; note models/providers with recurring stalls (`stallCount > 0`).
3. **Tool hotspots**: inspect `slowestTools` (`name`, `durationMs`, `ok`) and `toolErrors`; identify slow or failing tools.
4. **Loop/circuit-breaker signals**: correlate nonzero `trippedReason` / `exitCode` with breaker thresholds.
5. **Context pressure**: use `contextPct` only when it has been added to sanitized perf records. Do not open raw session JSONL to recover context or token data.

## Findings & Actionable Recommendations

_Append dated findings below after reviewing telemetry batches. Keep each item concrete: symptom → evidence (`role`, `model`, metrics) → recommended change → owner role._

## 2026-12-16 · `frontend-ux` / MiniMax M4 Frontend Latency Review

### Evidence boundary

- `.pi/telemetry/perf.jsonl` is currently absent, so there is **no valid perf-run baseline** for `queueWaitMs`, `ttftMs`, `stallCount`, `maxGapSec`, `slowestTools`, or breaker exits. Do not attribute this incident to queueing or provider outage without a later perf batch.
- The quantitative observations below are a **one-time, already-collected legacy metadata snapshot**, retained only to close this review. They contain timings and token counters only, not prompt/code/prose. They must not be expanded by rereading raw sessions; future reviews use perf telemetry only.
- Observed wall-clock samples: one small frontend fix took **270.5s / 30 assistant turns**, and one later focused UI change took **163.7s**. These are task-level observations, not a statistically representative model benchmark.

### What the existing metadata shows

1. **Model turns and generation dominate; local tools are not the hotspot.** In the 270.5s sample, assistant `durationMs` values sum to **256.4s (94.8%)**. Most observed filesystem/search/edit tool calls completed in roughly **2–69ms**. About **57.6%** of wall time elapsed before the first productive edit and **39.6%** after the last productive edit; the two productive edit calls were about 7.6s apart.
2. **Unbounded planning can create a very long single turn.** A separate complex frontend request contained one **128.7s** assistant turn with **12,433 output tokens**, of which **11,202 were reasoning tokens**. This is direct evidence of overlong internal design/output, not slow file I/O.
3. **Exploration and verification loops multiply provider calls.** Repeated targeted reads, backend-contract rediscovery, post-edit rereads/greps, and manual syntax checking consumed far more time than editing. In the small-fix sample, a temporary check script was created despite no shell tool being available, followed by additional reads and an unexecuted validation helper. Final reports of roughly **1,032–1,105 output tokens** each also cost about **13.2s / 12.4s** to generate.
4. **Persistent history makes later requests much heavier.** One independent follow-up began with **65,490 input + 184 cache-read tokens**, versus roughly 11.3k uncached input tokens at the first small task. A later request carried **198,216 cache-read + 946 input + 224 output tokens**. High cache hit rates reduce repeated-input cost but do not remove history-processing overhead, and they do not shorten long reasoning/final-response generation.
5. **Skill-less roles still inherit a large global skill catalog.** `frontend-ux` has `skills: []`, but `gui/server.mjs:getOrSpawnRpcWorker()` passes `--no-skills` only when at least one explicit skill path exists. Consequently, the worker can advertise every locally discovered skill. This fixed prompt overhead is unnecessary for a file-local frontend specialist.
6. **Reference images increase both context and turns.** Multiple image reads were used for visual reference/color selection. Image inspection should be limited to acceptance-critical visuals; it should not be a substitute for a supplied design contract.
7. **Current efficiency instructions are not consistently present in the compiled artifact.** `.pi/agents/frontend-ux.md` and `.pi/teams/studio-dev.json` contain `Efficiency & Quota Rules`, while `.pi/runtime-prompts/studio-dev__frontend-ux.md` did not contain that section when inspected. This is a prompt-compilation/worker-recycling drift to verify, not proof that every observed run used the stale prompt.

### Root-cause ranking

| Priority | Cause | Confidence | Why |
|---|---|---|---|
| P0 | Excessive reasoning, exploration turns, and verbose final reports | **Observed** | 94.8% of the small-task wall time was assistant time; one planning-heavy turn took 128.7s. |
| P0 | Session-history accumulation and cold-cache replay on later tasks | **Observed** | A later task started at 65.5k mostly uncached input; later context approached 199k total accounted tokens. |
| P0 | Missing enforcement of concise edit/handoff behavior | **Observed + config drift** | Repetitive verification occurred, and the compiled runtime prompt lacked the newer efficiency section. |
| P1 | Unnecessary global skill catalog for `skills: []` | **Observed code path** | Empty skill lists do not currently trigger `--no-skills`. |
| P1 | Oversized work orders and avoidable image inspection | **Observed** | Broad UI batches and multiple reference images increased discovery and output scope. |
| Unproven | Provider instability, queue contention, slow local tools | **No perf evidence** | Requires `ttftMs`, `queueWaitMs`, `maxGapSec`, and `slowestTools` from future perf runs. |

### Improvement policy

#### P0 · Change execution behavior before changing models

1. **Keep `thinking: medium` as the initial default.** Do not treat switching models or globally lowering thinking as the first fix. First remove unnecessary turns, history, and output. After a matched A/B batch, consider `low` only for small, reversible CSS/DOM edits; keep `medium` for cross-contract interaction work.
2. **Use a hard work-order budget.** Small fixes target **≤8 assistant turns**, medium tasks **≤15**; larger requests must be split by PM into independent vertical slices. Target the first productive edit by turn 4. These are operating targets, not reasons to abort a correct active edit.
3. **Bound discovery.** Use one `grep`/symbol-location batch plus at most two targeted-read batches before editing. Trust API/line-range contracts supplied by the prior wave; do not reread `gui/server.mjs` merely to reconfirm a backend summary when the assigned file is `gui/index.html`.
4. **Implement the thinnest acceptance-complete patch.** No speculative fallback systems, broad refactors, extra visual features, or full-file rewrites. PM work orders must separate `must ship` from `optional`; optional items are dropped when the turn budget is reached.
5. **No manual verification loop.** With no shell tool, do not create temporary check scripts, reread edited blocks for syntax, or repeatedly grep DOM IDs. Make the edit and hand off to `qa-release`. A reread is allowed only to recover from a failed/ambiguous edit match.
6. **Cap final reporting.** Return three bullets only: changed files/line ranges, validation status, and remaining risk. Target **≤200 output tokens** and no duplicated code or design narration.
7. **Reset context between independent tickets.** Use a new task/role session for unrelated frontend work instead of replaying prior implementation history. Initial target: small-task first request **≤20k input tokens**; reset/split when accumulated context exceeds **80k** unless continuity is essential. Do not merely increase worker idle TTL as a substitute for context hygiene.
8. **Limit visual inputs.** Include only acceptance-critical reference images (normally ≤2, preferably cropped or combined). Do not read sprites just to invent colors when PM can supply the accent values or manifest contract.

#### P1 · Backend/PM tickets

- **B1 — Disable unused skills** (`backend-dev`): in `gui/server.mjs:getOrSpawnRpcWorker()`, distinguish an explicitly empty `role.skills: []` from an unspecified skill policy, and pass `--no-skills` for the former while preserving explicit selected-skill behavior. Validate that unrelated global skill catalogs disappear from the worker prompt.
- **B2 — Recycle stale compiled prompts** (`backend-dev` + `studio-lead`): after role-instruction changes, rebuild/sleep affected warm workers and verify `.pi/runtime-prompts/studio-dev__frontend-ux.md` contains the current `Efficiency & Quota Rules`. Do not edit runtime prompt artifacts manually.
- **B3 — Add lightweight perf fields** (`backend-dev`): extend sanitized perf records with `outputTokens`, `reasoningTokens`, `contextPct`, `rpcReused`, and separate model/tool/queue timing where available. Add `outputTokPerSec`; the current `computeTokPerSec(totalTokens, durationMs)` includes input/cache tokens and must not be interpreted as provider generation speed.
- **B4 — Add soft-budget observability and role overrides** (`backend-dev` + `studio-lead`): surface `firstEditMs` and post-edit verification counts as sanitized counters, then add per-role guardrail overrides. Team `maxTurns: 0` currently means unlimited; after behavior stabilizes, use a frontend safety cap around 16 turns rather than allowing accidental loops to run until the 600s timeout.
- **B5 — Narrow dispatch ownership** (`studio-lead`): send one coherent frontend slice per wave, avoid repeated small follow-ups to the same FIFO workstation, and keep `ui-pixel-artist` focused on assets/manifest while `frontend-ux` owns interaction/CSS in `gui/index.html`. Include exact symbols, API fields, and acceptance checks in the initial work order to prevent rediscovery.

### Next measurement batch (perf-only)

Run at least five matched small frontend tasks and five medium tasks, then read only:

`GET /api/telemetry/perf?limit=20&role=frontend-ux`

- **Provider-bound signal:** high `ttftMs`/`maxGapSec` with few turns and modest output → investigate OpenCode Go/provider latency.
- **Queue-bound signal:** `queueWaitMs / durationMs` sustained above 10% → reduce duplicate dispatches or change scheduling.
- **Behavior-bound signal:** low queue wait but high turns/output/reasoning and long duration → tighten the P0 execution policy.
- **Tool-bound signal:** material `slowestTools` or `toolErrors` → inspect that specific tool, not the model.
- **Initial acceptance target:** small-task median ≤8 turns and ≥40% lower median `durationMs` than the legacy snapshot, with zero QA regression and no breaker trips. A >25s `maxGapSec` is not required for a task to be slow: continuous reasoning deltas can prevent stall warnings while total generation time remains excessive.

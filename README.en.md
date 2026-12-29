<p align="center">
  <img src="desktop/build/icon.png" alt="SWARM IT icon" width="115" />
</p>

<h1 align="center">SWARM IT</h1>

<p align="center"><b>Heterogeneous Multi-Model Agent Orchestration & Red/Blue Security Workbench · 60%–80% Subscription Savings with a Persistent Warm Pool · A Game Dev Story-Style Immersive Engineering Experience</b></p>

<p align="center">
  <a href="README.md">简体中文</a> | <a href="README.en.md">English</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/runtime%20deps-0-00C853" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/Electron-Portable-47848F?logo=electron&logoColor=white" alt="Electron Portable" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" />
</p>

SWARM IT is an open-source, local-first **heterogeneous multi-model agent orchestration workbench** built on top of [`@earendil-works/pi-coding-agent`](https://www.npmjs.com/package/@earendil-works/pi-coding-agent). It combines multi-provider models, parallel pipelines, physical Red/Blue isolation, native function-calling orchestration, cost-protecting circuit breakers, and compliance auditing inside a **zero-external-runtime-dependency** local server — while turning long AI coding waits into a Game Dev Story-style 16-bit studio management experience.

> It is both a practical tool for real engineering workflows and a complete AI engineering portfolio project spanning multi-agent orchestration, cost optimization, deterministic security, observability, UX design, and full-stack native ESM.

---

## Four Real-World Scenarios & Engineering Value

| Scenario | Core Engineering Value |
| --- | --- |
| **① High-Confidentiality / Regulated R&D (enterprise intranet · finance · public sector · SaaS sensitive projects)** | **Get top-tier external compute without letting confidential data leave the network**: Red-zone roles use user-configured trusted internal/local models for confidential work and sanitization; Blue-zone roles are physically blind to sensitive directories and can call external frontier models for general engineering. Confidential mode adds provider hard locks, anti-leakage checks, and a read-only compliance auditor inspecting audit logs and Git diffs |
| **② Reverse Engineering / Boundary Exploration / Refusal-Free R&D** | In standard mode Red keeps full visibility and permissions while Blue is physically blind to sensitive sample directories. Keep refusal-prone samples away from highly aligned external code models, so external models can code smoothly in a clean Blue zone — no more begging a model not to refuse, and complex pipelines keep moving |
| **③ Heterogeneous Multi-Model Cost Efficiency** | A Persistent RPC Warm Pool reuses prompt cache, stable system prompts, and tool context instead of re-priming cold starts. Tiered allocation lets flagships handle architecture and hard reviews while routine coding, scripts, and QA flow to fast economical models. Typical savings of **60%–80%** of premium subscription/API quota — up to **3× mileage** from one premium subscription |
| **④ Long-Running Async R&D × Immersive Emotional Value** | AI coding often means minutes of waiting. SWARM IT reframes multi-agent collaboration as a **Game Dev Story-style 16-bit studio**: idle/work sprites, live persona bubbles, phase and stall probes, queue badges, and live timers let you manage your AI team like a producer while agents deliver real code in parallel. Switch in one click to a clean minimal black/white/blue office theme for serious work or demos |

---

## System Architecture

```mermaid
flowchart LR
  U["User / Team Goal<br/>Objective · Attachments · Task Window"] --> PM

  subgraph PM["PM Orchestration Layer"]
    direction TB
    T["Native Pi Function-Calling<br/>swarm-tools.ts"]
    B["Live Situational Brief<br/>Workspace Truth · Queues · Quota"]
    R["Between-Wave Dynamic Re-plan<br/>Driven by Real Deliveries"]
    A["Three Approval Policies<br/>auto / guard_only / strict"]
    T --> B --> R --> A
  end

  PM --> S

  subgraph S["Scheduling & Warm-Pool Layer"]
    direction TB
    P["Concurrent Pipelines<br/>Pipeline Registry"]
    Q["Per-Role FIFO Queues<br/>Workstation Slots"]
    W["Persistent RPC Warm Pool<br/>Prompt Cache · Tool Context Reuse"]
    P --> Q --> W
  end

  S --> G

  subgraph G["Deterministic Security & Fault Tolerance"]
    direction TB
    Z["Unified Red/Blue ScopeGuard<br/>Zones · Custom Dirs · Path Normalization"]
    L["Confidential Provider Hard Lock<br/>Trusted Provider Allowlist · Sensitive Dir Blindness"]
    C["Three-Layer Circuit Breaker<br/>Idle Timeout · Loop Detection · Soft Pause Resume"]
    Z --> L --> C
  end

  G --> O

  subgraph O["Observability & Compliance Layer"]
    direction TB
    M["Live Telemetry & Quest Board<br/>Phase · Queues · Context · Usage"]
    F["Zero-LLM Performance Records<br/>perf.jsonl (Strictly Sanitized)"]
    D["Audit Trail<br/>audit.jsonl · Approve / Reject / Undo / Security Blocks"]
    M --> F --> D
  end
```

---

## Core Capabilities: Built for Real Work, Not Just Demos

### 🔥 1. Persistent RPC Warm Pool + Tiered Models = 3× Subscription Mileage
- Each `(team, task, role)` keeps a warm persistent process that reuses prompt cache, stable system prompts, and tool context instead of re-priming long prefixes on every run.
- Flagship models handle architecture, ambiguity, and critical review; fast economical models handle routine coding, scripts, and automated tests.
- Save **60%–80%** of high-frequency premium quota and stretch one premium subscription to roughly **3× mileage**.

### ⚡ 2. All-Star Heterogeneous Parallel Collaboration
- Connect Gemini, GPT, Claude, DeepSeek, MiniMax, Kimi, Ollama, and more in one studio, assigning different models and sprites per role.
- Multiple pipelines run concurrently, each workstation keeps its own FIFO queue, and waves execute in parallel while respecting dependencies.

### 🛡️ 3. Unified Red/Blue Physical Isolation: Refusal-Free Work + Confidential Hard Lock
- **Standard mode**: roles are separated into `lead` / `code` / `content` / `open` zones. Red keeps full visibility; Blue is physically blind to sensitive directories so external code models are not tripped by refusal-prone samples.
- **Confidential mode**: adds exactly one hard lock — Red is restricted to user-configured trusted local/internal providers, sensitive directories are invisible to Blue, unauthorized provider use and cross-zone leakage are blocked and audited, and a read-only `compliance-auditor` reviews logs and Git diffs.

### 🧠 4. PM Exoskeleton: Native Function-Calling + Dynamic Re-plan + Approval Policies
- Native tools `swarm_status`, `swarm_dispatch`, `swarm_propose_config`, and `swarm_abort_worker` let the PM inspect live state, dispatch in parallel, submit proposals, and stop individual workers.
- `replanAfterWave` / `replanAfterEachWave` replace or terminate remaining waves based on real delivery summaries.
- Three policies — `auto` Turbo / `guard_only` high-risk approval / `strict` full review — with approve, reject, and undo plus audit trails.

### 🧯 5. Next-Generation Three-Layer Circuit Breaker
- Idle-event timeout watchdogs (instead of rigid wall-clock limits), repeated-tool-loop interception, consecutive-error protection, and optional cost limits.
- Soft turn checkpoints pause and resume on demand (+25 turns). Failed waves flow back to the PM with successful deliverables preserved and sanitized root causes, so overnight API balances stay safe.

### 🎨 6. Dual-Theme UI + Zero-Dependency Web / Portable `SWARM-IT.exe`
- **16-bit Pixel Studio**: idle/work sprite switching, persona bubbles, live timers, phase and stall probes, queue badges, and smart sticky scrolling — emotional value while agents work.
- **Minimal Office Theme**: one-click clean white/black/blue theme with decorative sprites hidden and compact identity cards for serious work and demos.
- The core server `gui/server.mjs` uses only Node.js built-ins; Windows users can double-click the portable `SWARM-IT.exe`, which runs on its own desktop port without disturbing an existing web server.

---

## Hardcore Engineering Highlights

- **Zero external npm runtime dependencies**: backend, frontend, scripts, and tests rely only on Node.js built-ins; no build step required to run.
- **Deterministic security in code, not prompt promises**: `zone-guard.ts` normalizes paths with `path.resolve` / `path.relative` and enforces zone and directory allow/deny policies. The suite covers path traversal, prefix bypass, and symlink escape across **26 security unit tests**, plus shell-command checks for cross-zone reads and redirect writes.
- **End-to-end observability**: zero-LLM `perf.jsonl` performance records (strictly sanitized, no prompts or prose), `audit.jsonl` compliance trail, and live phase, queue, context, and usage telemetry.
- **Production-grade resilience**: persistent RPC worker pool, idle recycling, orphan worker cleanup, selective pipeline abort, failure-feedback loop to the PM, and configuration conflict protection.
- **Native ESM full-stack + portable Electron desktop shell**: the same zero-dependency server runs as a local web app or packages into a standalone Windows `SWARM-IT.exe` with automatic free desktop-port selection.

---

## Preview

| 16-bit Pixel Studio | Confidential Mode & Hard Lock |
| --- | --- |
| ![16-bit Pixel Studio](docs/images/01-pixel-studio.png) | ![Confidential Mode](docs/images/02-confidential-mode.png) |

| Minimal Office Theme | Grouped Searchable Model Picker |
| --- | --- |
| ![Minimal Office Theme](docs/images/03-enterprise-theme.png) | ![Model Picker](docs/images/04-model-picker.png) |

---

## Two Ready-to-Use Preset Teams

A fresh workspace initializes two official preset teams (existing user data is never overwritten):

1. **SWARM IT Dev & Maintenance Team** — a 7-role all-star team with PM, tech lead, frontend, backend, QA/debug, deep research, and a read-only architecture advisor, showcasing diverse models and sprites for customizing and debugging the studio itself.
2. **SaaS Compliance & Confidential Team** — a 5-role Red/Blue isolated team with `securityMode=confidential`, sensitive directory and trusted provider policies, Blue-zone SaaS developers, and a read-only `compliance-auditor` that inspects logs and Git diffs for leakage.

---

## Quick Start in 30 Seconds

### Option 0: One-Click Setup via Your Existing AI Agent (Recommended)

If you are already using an AI coding agent such as **Codex / Claude Code / Antigravity / Cursor / Dsh**, copy the prompt below and send it to your agent. It will install the environment, configure the CLI and model providers, and generate a tailored team from your existing subscriptions automatically:

```text
You are my SWARM IT setup and configuration assistant. Follow these five steps in order and report the access URL and tailored team roster when finished:

1. Environment check and CLI installation: Check `node -v` (must be >= 22). If `pi` is not installed, run `npm install -g @earendil-works/pi-coding-agent` and verify with `pi --version`.
2. Fetch the project: Clone `https://github.com/Hughray2018/pi-swarm-it.git` into a suitable directory and enter the project root.
3. Detect and configure model providers: Run `pi --list-models` and `pi auth check` for common providers. If no provider is ready, ask which subscriptions or APIs I have available (DeepSeek / OpenAI Codex / Gemini Antigravity / OpenCode / local Ollama models, etc.) and guide me through `pi auth login <provider>` or environment variable configuration. Never echo, print, or write any plaintext API key.
4. Create a tailored team: First ask me two questions — (a) primary use case: general full-stack development / refusal-free reverse engineering (standard mode) / high-confidentiality compliance mode; (b) which ready models should serve as the architecture PM and core execution roles. Then follow the format in `templates/teams/` to generate a team JSON under `.pi/teams/` where every role uses a verified available model, and write the team id into `.pi/active-team.json` to activate it.
5. Launch and verify: Run `node gui/server.mjs`, confirm `http://localhost:4173/api/state` returns 200, then report the access URL `http://localhost:4173` and the tailored team roster so I can start immediately.
```

### Option A — Windows Portable `SWARM-IT.exe`
1. Download `SWARM-IT.exe` from Releases (or build from source below).
2. Double-click to launch — it selects a dedicated desktop port and loads both preset teams automatically.

```bash
cd desktop
npm install
npm run dist:win
```

### Option B — Zero-Dependency Web Server

```bash
# 1) Install the Pi Coding Agent CLI and sign in to your providers
npm install -g @earendil-works/pi-coding-agent
pi auth login <provider>

# 2) Launch SWARM IT
node gui/server.mjs
```

Open `http://localhost:4173`, choose a team, configure models and zones, and dispatch your first goal.

---

## Project Structure

```text
.
├── templates/teams/            # Two official preset team templates
├── gui/
│   ├── assets/sprites/         # Character sprites and manifest
│   ├── index.html              # Dual-theme single-page studio UI
│   └── server.mjs              # Zero-dependency HTTP server, pipelines, queues, telemetry
├── .pi/
│   ├── extensions/
│   │   ├── zone-guard.ts       # Red/Blue scope guard + confidential hard lock
│   │   ├── swarm-tools.ts      # Native PM function-calling tools
│   │   └── subagent/           # Multi-process subagent runner
│   ├── skills/                 # team-architect and workflow skills
│   └── prompts/                # Reusable prompt templates
├── desktop/                    # Electron shell and portable build configuration
├── scripts/                    # Lossless packing, validation and sanitization helpers
├── tests/                      # Zero-dependency node:test unit tests (26 security cases)
├── docs/                       # Roadmap, specs, performance notes and screenshots
├── content/                    # Isolated content contract examples
├── src/                        # Engineering scope example
└── LICENSE                     # MIT License
```

---

## Development & Verification

```bash
node --check gui/server.mjs
node --check desktop/main.js
node tests/zone-guard.test.mjs
```

Everything runs on Node.js built-ins with no external test runner.

---

## License

Released under the [MIT License](LICENSE).

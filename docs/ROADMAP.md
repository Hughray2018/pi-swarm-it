# SWARM IT (`pi-swarm-it`) Development Roadmap

## Completed Milestones
- [x] **Repository & Open-Source Baseline**: Git initialization, `.gitignore`, `.gitattributes`, GitHub Actions CI, MIT `LICENSE`, and `CHANGELOG.md`.
- [x] **Zero-Dependency Local CDP Toolkit**: `scripts/cdp.mjs` and `start-cdp.bat`, with `.cdp-profile/` excluded from version control.
- [x] **P0 / P1 · Scope Guard & Deterministic Content Pipeline**: `.pi/extensions/zone-guard.ts`, `scripts/pack-content.mjs`, `scripts/validate-content.mjs`, and `scripts/sanitize.mjs`.
- [x] **Multi-Pipeline Concurrency + Per-Role FIFO Queue**: Concurrent pipelines, per-role FIFO scheduling, selective pipeline and single-chat abort, smart sticky scroll, offline banner, and disconnect timer freeze.
- [x] **Multi-Provider Roster & Telemetry**: OpenCode Go and additional provider integrations, Gemini Helium (`1M`), live `GET /api/quotas` and `GET /api/models`, grouped searchable Dsh-style model picker, pure `outputTokens/s`, and zero-LLM stall telemetry.
- [x] **H1 · Guided Team Builder & External Workspaces**: `.pi/skills/team-architect/SKILL.md`, bootstrap-PM creation, per-team `workspaceDir`, role-level `allowedWriteDirs` / `blockedDirs`, `freshSession` visibility, and strict task/session isolation.
- [x] **H2 · Next-Generation Three-Layer Circuit Breaker**: Optional `costLimitEnabled` and `costLimitApiOnly`, `sameToolLoopLimit` and `idleTimeoutSec`, plus `softTurnCheckpoint` with paused-state continuation.
- [x] **Optional Electron Desktop & Enterprise Minimalist Theme**: Dedicated desktop ports, multi-size icons, frameless menu-free window, DOM reuse, portable `SWARM-IT.exe`, Node runtime resolution fix, and enterprise theme.
- [x] **Step 1 · PM Situational Awareness + Workspace Truth + Failure Feedback**:
  - Injected `effectiveWorkspaceRoot` and effective role `zone` / `allowedWriteDirs` / `blockedDirs` into PM context, with actionable ScopeGuard diagnostics.
  - Added compact real-time briefings for workstation activity, queue depth, cached quota state, and provider readiness.
  - Added structured worker failure feedback to PM with successful-output preservation, sanitized failure details, and minimal recovery guidance; no automatic unbounded retry.

---

## Strategic Architecture Roadmap — 「壳子只是 PM 的外骨骼」

- [x] **Step 2 · Wave 间动态 Re-plan 检查点**: 支持 `replanAfterWave` / `replanAfterEachWave`（最多 4 轮），每个检查点波次完成后将交付摘要回传 PM 动态调整后续波次或提前收口。
- [x] **Step 3 · PM 配置变更引擎与三档自治策略**: 实现 `configProposals` + 三档自治策略（`auto` / `guard_only` / `strict`）、审批/撤销/审计日志（`.pi/telemetry/audit.jsonl`）及顶部/工作台双联动自治切换胶囊；同时落地外部绝对路径白名单与团队级 `extraSkillDirs` 挂载。
- [x] **Step 4 · Pi 原生 Extension Tool 化动态调度**: 新建 `.pi/extensions/swarm-tools.ts`（`swarm_status` / `swarm_dispatch` / `swarm_propose_config` / `swarm_abort_worker`）与 `/api/internal/pm/*` Token 保护内部路由，与既有 `dispatch-plan` 双轨 100% 向后兼容。
- [x] **Step 5 · 统一红蓝区权限模型（普通模式 vs 保密模式防外泄硬锁）**:
  - 统一红蓝区心智模型：红区拥有全视野与核心权限，蓝区物理盲视 `sensitiveDirs`。
  - 提供两档通用安全模式：**普通模式**（逆向 / 防拒答场景）与 **保密模式**（防外泄）——保密模式对比普通模式只叠加一把「防外泄硬锁」（用户自配置 `redAllowedProviders` 红区可信模型渠道锁 + 严禁红区信息无脱敏流向蓝区 + 审计留痕）。

---

## Stability, UI Polish & Backlog
- [x] **UI-1 · 极简模式额度弹窗 (`#quotaModal`) 对比度修复** (`gui/index.html`)。
- [ ] **P2-1 · RPC 握手超时放宽与跨团队同渠道并发排队** (`gui/server.mjs`):
  - 将 `sendRpcCommand()` 中 `prompt` 的 ACK 超时从 `30s` 放宽至 `90s`（兼容冷启动加载扩展与模型首响波动）。
  - 为对同账号并发敏感的订阅渠道（如 `openai-codex`）增加跨团队同渠道并发限流/排队机制，避免多个团队同时并发调用时互撞触发 `RPC command "prompt" response timeout`。
- [ ] **P2-2 · 同波次并行异常等待提示** (`gui/index.html`):
  - 当同一 Wave 中已有员工报错、而其余并行员工仍在收尾落盘时，实时在流水线状态栏提示「部分员工异常，正等待同波次其余员工收尾后回传 PM」，避免界面观感卡顿或误判。
- [ ] **P3-1 · Preview Mode Banner**: 预览工作态时增加明显顶部横幅，防止模拟状态被误认为真实运行。
- [ ] **P3-2 · Per-Role Guardrail Overrides**: 支持按角色覆写熔断参数。
- [ ] **P3-3 · Full Brand Alignment**: 统一 `README.md`、`CHANGELOG.md` 和启动器标题为 SWARM IT / `pi-swarm-it`。
- [ ] **P3-4 · `GET /api/teams` Dedicated Endpoint**: 补充独立团队列表只读路由。
- [ ] **P3-5 · Preserve `file:line` in `scripts/sanitize.mjs`**: 收窄正则，在严格脱敏的同时保留校验报错行号。

---

## Pre-Public Release Checklist
- [ ] **R1 · Remove Private and Personal Artifacts**: 清理个人 Profile、私有业务团队、用户标识、私有路径、凭据及历史敏感信息，确保公开文档与模板保持通用中性。
- [ ] **R2 · Ship Generic Workflow Templates**: 附带 100% 通用的全栈软件研发与合规脱敏示例模板，不包含个人偏好或私有业务配置。

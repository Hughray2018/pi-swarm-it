/** SWARM IT: PM-only local orchestration. Pi provides TypeBox; no project dependencies. */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default async function swarmTools(pi: ExtensionAPI) {
  const { SWARM_PM_TOOLS, SWARM_API_URL, SWARM_INTERNAL_TOKEN, SWARM_TEAM_ID, SWARM_WORKER_ID } = process.env;
  if (SWARM_PM_TOOLS !== "1" || !SWARM_API_URL || !SWARM_INTERNAL_TOKEN) return;

  // Keep the credential in this factory's closure, never in shell/subagent environments.
  delete process.env.SWARM_INTERNAL_TOKEN;
  delete process.env.SWARM_PM_TOOLS;
  delete process.env.SWARM_WORKER_ID;
  const base = new URL(SWARM_API_URL);
  if (base.protocol !== "http:" || base.hostname !== "127.0.0.1" || !base.port || base.username || base.password) {
    throw new Error("SWARM requires a loopback HTTP endpoint");
  }
  const { Type } = await import("typebox");
  const { request } = await import("node:http");
  const headers = {
    "X-Swarm-Token": SWARM_INTERNAL_TOKEN,
    "Content-Type": "application/json",
    ...(SWARM_TEAM_ID ? { "X-Swarm-Team": SWARM_TEAM_ID } : {}),
    ...(SWARM_WORKER_ID ? { "X-Swarm-Worker": SWARM_WORKER_ID } : {}),
  };

  // No redirects, proxy or fetch header timeout: a dispatch can wait behind a long FIFO job.
  async function call(route: string, params: object, signal?: AbortSignal) {
    const get = route === "status";
    const text = await new Promise<string>((resolve, reject) => {
      const req = request({
        host: "127.0.0.1", port: base.port, path: `/api/internal/pm/${route}`,
        method: get ? "GET" : "POST", headers, signal, agent: false,
      }, res => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", chunk => { body += chunk; });
        res.on("error", () => reject(new Error("SWARM response interrupted")));
        res.on("end", () => {
          if (res.statusCode !== 200) {
            let message = "";
            try { message = JSON.parse(body).error || ""; } catch {}
            reject(new Error(`SWARM ${route} HTTP ${res.statusCode}: ${message}`));
          } else resolve(body);
        });
      });
      req.on("error", () => reject(new Error(signal?.aborted ? "SWARM cancelled" : "SWARM server unavailable")));
      if (route !== "dispatch") req.setTimeout(15000, () => req.destroy());
      req.end(get ? undefined : JSON.stringify(params));
    });
    const details = JSON.parse(text);
    const output = Buffer.byteLength(text) <= 50 * 1024 ? text
      : `${Buffer.from(text).subarray(0, 50000).toString()}\n[Truncated at 50 KB; full response in tool details]`;
    return { content: [{ type: "text" as const, text: output }], details, structuredContent: details };
  }

  const role = Type.String({ minLength: 1, description: "Exact team role ID" });
  const outputSchema = Type.Object({ ok: Type.Boolean() }, { additionalProperties: true });
  const list = Type.Array(Type.String({ minLength: 1 }), { maxItems: 64 });
  const count = Type.Integer({ minimum: 0 });
  const patch = Type.Object({
    model: Type.Optional(Type.String()), thinking: Type.Optional(Type.String()), zone: Type.Optional(Type.String()),
    allowedWriteDirs: Type.Optional(list), blockedDirs: Type.Optional(list), skills: Type.Optional(list),
    costLimitEnabled: Type.Optional(Type.Boolean()), costLimitApiOnly: Type.Optional(Type.Boolean()),
    maxCostUsd: Type.Optional(Type.Number({ minimum: 0 })), idleTimeoutSec: Type.Optional(count),
    sameToolLoopLimit: Type.Optional(count), maxConsecutiveErrors: Type.Optional(count),
    softTurnCheckpoint: Type.Optional(count), pausedContinueTurns: Type.Optional(Type.Integer({ minimum: 1 })),
    idleTtlSec: Type.Optional(count), timeoutSec: Type.Optional(count), maxTurns: Type.Optional(count),
  }, { additionalProperties: false });

  pi.registerTool({
    name: "swarm_status", label: "Swarm status", outputSchema,
    description: "Inspect workspace, role boundaries, work queues, cached quotas and pending proposals (50 KB preview).",
    parameters: Type.Object({}, { additionalProperties: false }),
    execute: (_id, params, signal) => call("status", params, signal),
  });
  pi.registerTool({
    name: "swarm_dispatch", label: "Swarm dispatch", outputSchema,
    description: "Delegate one parallel batch to staff and wait for per-task results. Same role runs FIFO. Up to 8 batches per BOSS pipeline. Do not also emit a dispatch-plan.",
    parameters: Type.Object({
      tasks: Type.Array(Type.Object({ role, task: Type.String({ minLength: 1, maxLength: 16000 }) }, { additionalProperties: false }), { minItems: 1, maxItems: 16 }),
      freshSession: Type.Optional(Type.Boolean()), summary: Type.Optional(Type.String({ maxLength: 500 })),
    }, { additionalProperties: false }),
    async execute(_id, params, signal, onUpdate) {
      // Long FIFO waits are normal. Emit RPC progress without polling the server.
      const heartbeat = setInterval(() => onUpdate?.({
        content: [{ type: "text", text: "Waiting for staff results…" }], details: { waiting: true },
      }), 10000);
      try { return await call("dispatch", params, signal); }
      finally { clearInterval(heartbeat); }
    },
  });
  pi.registerTool({
    name: "swarm_propose_config", label: "Swarm configuration", outputSchema,
    description: "Submit role, workspace or guardrail changes under team approval policy. Pending changes are not applied.",
    parameters: Type.Object({
      proposals: Type.Array(Type.Object({
        action: Type.String({ enum: ["update_role", "update_workspace", "update_guardrails"] }),
        role: Type.Optional(role), patch: Type.Optional(patch), workspaceDir: Type.Optional(Type.String()),
        extraSkillDirs: Type.Optional(Type.Array(Type.String({ minLength: 1, maxLength: 4096 }), { maxItems: 64 })),
        securityMode: Type.Optional(Type.String({ enum: ["standard", "confidential"] })),
        sensitiveDirs: Type.Optional(list), redAllowedProviders: Type.Optional(list),
        reason: Type.String({ minLength: 1, maxLength: 500 }),
      }, { additionalProperties: false }), { minItems: 1, maxItems: 30 }),
    }, { additionalProperties: false }),
    execute: (_id, params, signal) => call("propose-config", params, signal),
  });
  pi.registerTool({
    name: "swarm_abort_worker", label: "Swarm abort worker", outputSchema,
    description: "Cancel a staff member's work in this pipeline without stopping other conversations.",
    parameters: Type.Object({ role }, { additionalProperties: false }),
    execute: (_id, params, signal) => call("abort-worker", params, signal),
  });
}

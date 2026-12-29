/**
 * Minimal Blue-Zone Scene Loader
 * Demonstrates key-only access to Red-Zone locale packs.
 */

import fs from "node:fs";
import path from "node:path";

export function loadScene(sceneId, localesDir = path.resolve("content", "locales")) {
  const filePath = path.join(localesDir, `${sceneId}.json`);
  const pack = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const lineMap = new Map(pack.lines.map((entry) => [entry.key, entry]));
  return {
    sceneId: pack.scene_id,
    tags: pack.tags,
    t(key, vars = {}) {
      const entry = lineMap.get(key);
      if (!entry) throw new Error(`Missing locale key: ${key}`);
      return entry.text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
    },
    getLine(key) {
      return lineMap.get(key) ?? null;
    },
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  const scene = loadScene("evt_demo");
  console.log(`[Loader OK] scene=${scene.sceneId}, sample=${scene.t("evt_demo_01", { player_name: "Tester" })}`);
}

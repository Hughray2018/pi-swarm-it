# Pi Studio 美术立绘交接单（移交自会话 `7a0cc587-716b-44ae-96a4-baacdd743092`）

本文件用于将 **PI STUDIO 角色立绘生产与迭代工作流** 完整移交给 Pi Studio 的美术工位（`ui-pixel-artist` / `red-writer`）。

---

## 1. 已绑定的美术 Skills（自动加载）
以下 Skills 已通过 `--skill` 精准挂载到美工会话中，执行立绘/人设/Prompt 任务前请优先读取对应 `SKILL.md`：
- `nai5-fast-gen`：**核心必读**，定义 `nai5_gen.py` 单次命令急速出图、`--from` 手术式微调、0-Anlas Opus 安全区与人类质检规范。
- `nai5-writing` / `nai5-costume-writing`：NovelAI Diffusion V5 提示词语法、多角色槽位与服装权重写法。
- `nai5-illustration-composition` / `nai5-art-direction` / `nai5-reverse-prompt`：构图、光影、画风与反推。
- `oc-character-design` / `oc-costume-design`：新角色外观与服饰设计。

---

## 2. 本机生图工具与目录约定
- **生图脚本**：`py -3 "<NAI_SCRIPT_PATH>"`（需本机安装 Python 3 并配置 NovelAI API Token）
- **临时出图目录**：`<NAI_TMP_DIR>`（例如 `nai5_agent_sprites/`）（每次出图自动更新 `latest_manifest.json`、`preview.html` 与 `nai5_preview_*.md`）
- **GUI 素材正式交付目录**：`gui/assets/sprites/`
  - 每次归档新角色后，同步更新该目录下的 `manifest.json` 和 `HANDOFF.md`
- **同步备份归档目录**：`<SPRITE_ARCHIVE_DIR>`（本地归档备份目录）

---

## 3. 统一画风与参数配方（已定稿，新增角色必须保持一致）
- **画风前缀（Base Prompt Prefix）**：
  ```text
  0.65::mochizuki kei::, 1.2::Aduare::, 0.85::birdman46049238 ::,year 2026, year 2025,pixel art, upper body,
  ```
- **固定生成参数**：
  - `effort`: `"high"`（`nai-diffusion-5-full`）
  - `steps`: `27`（27 步在 0-Anlas 安全区内细节显著优于 23 步）
  - `sampler`: `"k_euler_ancestral"`
  - `scale`: `6.0`
  - `width`: `1024`, `height`: `1024`
  - `uc_preset`: `"Human Focus"`
  - `quality_preset`: `"light"`
  - `transparent_bg`: `true`（原生透明底 PNG，0 Anlas）
  - `use_coords`: `false`

---

## 4. 已交付角色立绘清单（`manifest.json` v1.1）

| 角色 ID | 视觉设定 | 已归档文件 | 绑定状态 |
| :--- | :--- | :--- | :--- |
| **`gemini`** | 蓝紫猫娘 | `gemini_idle.png`, `gemini_work.png`, `gemini_work_alt.png` | 已接入 GUI |
| **`deepseek`** | 蓝鲸女仆 | `deepseek_idle.png`, `deepseek_work.png` | 已接入 GUI |
| **`claude`** | 橘发星芒大小姐（待机怀抱烫金典籍 / 工作执羽毛笔书写手账） | `claude_idle.png`, `claude_work.png` | 已接入 GUI |

> **后续扩充规范**：新增模型角色（如 OpenAI / GPT、Kimi、GLM 等）时，同样产出 `*_idle.png` 和 `*_work.png` 两张透明底差分，归档至 `gui/assets/sprites/` 与备份目录，更新 `manifest.json`，并在 `gui/index.html` 的 `resolveSpriteInfo()` 与皮肤下拉框注册即可。

---

## 5. 美术执行红线（必须严格遵守）
1. **单次命令 stdin 管道出图**：直接用 PowerShell `@' ... '@ | py -3 "<NAI_SCRIPT_PATH>" --spec - ...`，不要额外浪费一轮写临时 JSON。
2. **微调走 `--from` 手术修改**：修改局部细节（姿势/手持道具/表情）必须使用 `--from "<NAI_TMP_DIR>/latest_manifest.json" --index N --replace ... --char-replace ...`，锁死未改部分。
3. **默认人类视觉质检（禁止自动 `read_file` 看 PNG）**：除非 BOSS 明确要求你检查某张图，否则**绝不**对刚生成的 PNG 调 `read_file`（避免浪费 15 秒并击穿缓存），直接把生成的独立 `.png` 路径与 `preview.html` 路径汇报给 BOSS 即可。
4. **Anlas 预算纪律**：普通单图走 `--max-anlas 0`（0 Anlas Opus 免费区）；需要挂载 V5 Precise Reference（每图每参考 +5 Anlas）时，先报价总消耗并征得 BOSS 同意后再传 `--max-anlas N`。

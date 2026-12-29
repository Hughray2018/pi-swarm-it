# Pi Hybrid Team GUI 立绘素材交接单

## 素材目录
- **GUI 项目就位目录**：`gui/assets/sprites/`
- **结构化索引**：`gui/assets/sprites/manifest.json`

## 通用规格
- 尺寸：**`1024×1024`**（正方形半身立绘）
- 格式：**原生透明背景 PNG（含 Alpha 通道）**，可直接叠加在模拟经营 GUI 房间/工位/卡片背景上
- 统一像素风画风配方：`0.65::mochizuki kei::, 1.2::Aduare::, 0.85::birdman46049238 ::,year 2026, year 2025,pixel art, upper body,`（V5 Full · 27 steps · `k_euler_ancestral` · `Human Focus` · 透明底）

## 文件清单与角色绑定建议

| 角色 | 状态 | 文件名 | 适用 GUI 角色 | Seed |
|---|---|---|---|---|
| **Gemini**（蓝紫猫娘） | 待机 (`idle`) | `gemini_idle.png` | `studio-lead` / `pm-neon` / `red-writer` | `5605961540` |
| **Gemini**（蓝紫猫娘） | 工作中 (`work`) | `gemini_work.png` | `studio-lead` / `pm-neon` / `red-writer` | `2244124058` |
| **Gemini**（蓝紫猫娘） | 工作中备选 (`work_alt`) | `gemini_work_alt.png` | 备选工作差分 | `8904642069` |
| **DeepSeek**（蓝鲸女仆） | 待机 (`idle`) | `deepseek_idle.png` | `backend-dev` / `qa-release` / `blue-coder` / `red-packer` | `6667574840` |
| **DeepSeek**（蓝鲸女仆） | 工作中 (`work`) | `deepseek_work.png` | `backend-dev` / `qa-release` / `blue-coder` / `red-packer` | `7253828125` |
| **Claude**（橘发星芒大小姐） | 待机 (`idle`) | `claude_idle.png` | `ui-pixel-artist` / Claude 岗位 | `8845300052` |
| **Claude**（橘发星芒大小姐） | 工作中 (`work`) | `claude_work.png` | `ui-pixel-artist` / Claude 岗位 | `3059193181` |

## 接入 `gui/server.mjs` 提示
- 静态目录 `/assets/sprites/*` 映射到 `gui/assets/sprites/`，前端直接按角色立绘皮肤与 `idle` / `work` 状态切换对应 PNG（新增 `claude` 皮肤：`claude_idle.png` / `claude_work.png`）。

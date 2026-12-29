<p align="center">
  <img src="desktop/build/icon.png" alt="SWARM IT icon" width="115" />
</p>

<h1 align="center">SWARM IT</h1>

<p align="center"><b>多模型异构 Agent 编排与红蓝安全隔离工作台 · 持久保活省 60%–80% 订阅额度 · 《游戏发展国》式沉浸研发体验</b></p>

<p align="center">
  <a href="README.md">简体中文</a> | <a href="README.en.md">English</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/runtime%20deps-0-00C853" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/Electron-Portable-47848F?logo=electron&logoColor=white" alt="Electron Portable" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" />
</p>

SWARM IT 是一个开源、本地优先的**多模型异构 Agent 编排工作台**，基于 [`@earendil-works/pi-coding-agent`](https://www.npmjs.com/package/@earendil-works/pi-coding-agent) 构建。它把多家模型、并行流水线、红蓝物理隔离、原生 Function-Calling 调度、防烧钱熔断器和合规审计塞进一个**零外部运行时依赖**的本地服务里，同时把漫长等待的 AI 编程过程变成一场《游戏发展国》式的 16-bit 工作室经营体验。

> 这既是一个能直接投入真实研发的开源工具，也是一个覆盖「多 Agent 编排 × 成本优化 × 确定性安全 × 实时可观测 × 体验设计 × 全栈 ESM 工程」的完整 AI 工程作品。

---

## 4 大真实业务场景与工程价值

| 场景 | 核心工程价值 |
| --- | --- |
| **① 高保密 / 合规研发（企业内网 · 金融 · 政企 · SaaS 涉密项目）** | **既要顶级外部算力提效，又要机密数据零出网**：红区锁定用户自配置的内网/本地可信模型处理机密数据与脱敏，蓝区物理盲视敏感目录并调用外部强模型做通用工程开发；保密模式叠加渠道硬锁与防外泄拦截，专职只读合规审查员巡检审计日志与 Git Diff，越界行为自动留痕 |
| **② 逆向工程 / 边界探索 / 防拒答研发** | 普通模式下红区全视野全权限、蓝区物理盲视敏感样本目录，把容易触发高对齐外部代码模型误拒答的样本与素材隔离在红区；外部强模型在洁净蓝区流畅写代码，彻底消除“求 AI 别拒答”的摩擦，复杂项目流水线稳定推进 |
| **③ 多模型异构降本增效** | 持久 RPC 保活池（Persistent RPC Pool）复用 Prompt Cache、系统提示与工具上下文，避免反复冷启动灌前缀；两级异构分工让旗舰模型只做架构拍板与核心攻坚，常规编码、写脚本、自动化 QA 自动下沉给高速低价模型。综合实测可节省 **60%–80%** 顶级订阅/API 额度，一套反重力 / Codex 订阅跑出 **3 倍续航** |
| **④ 长程异步研发 × 沉浸式情绪价值** | AI 编程动辄数分钟异步等待，SWARM IT 把多智能体协作重构为 **《游戏发展国》式 16-bit 经营工作室**：工位立绘待机/工作切换、实时状态气泡、阶段探针、排队角标与工作计时，让你像制作人一样一边经营自己的 AI 团队，一边让全明星 Agent 团并行推进真实代码交付；面向正式办公或汇报演示时一键秒切极简黑白蓝专业主题 |

---

## 系统架构

```mermaid
flowchart LR
  U["用户 / 团队指令<br/>目标 · 附件 · 任务窗口"] --> PM

  subgraph PM["PM 外骨骼层"]
    direction TB
    T["Pi 原生 Function-Calling<br/>swarm-tools.ts"]
    B["实时态势简报<br/>工作区真值 · 队列 · 额度"]
    R["Wave 间动态 Re-plan<br/>真实交付驱动"]
    A["三档自治策略<br/>auto / guard_only / strict"]
    T --> B --> R --> A
  end

  PM --> S

  subgraph S["并发调度与保活层"]
    direction TB
    P["多流水线并发<br/>Pipeline Registry"]
    Q["角色级 FIFO 队列<br/>Per-Role Workstations"]
    W["Persistent RPC Warm Pool<br/>Prompt Cache · 工具上下文复用"]
    P --> Q --> W
  end

  S --> G

  subgraph G["确定性安全与容错层"]
    direction TB
    Z["Unified Red/Blue ScopeGuard<br/>区域边界 · 自定义目录 · 路径规范化"]
    L["保密模式渠道硬锁<br/>可信渠道白名单 · 敏感目录盲视"]
    C["三层熔断器<br/>空闲超时 · 死循环拦截 · 软暂停续跑"]
    Z --> L --> C
  end

  G --> O

  subgraph O["可观测与合规层"]
    direction TB
    M["实时遥测与任务看板<br/>阶段 · 队列 · 上下文 · 用量"]
    F["零 LLM 性能记录<br/>perf.jsonl（严格脱敏）"]
    D["审计日志<br/>audit.jsonl · 审批 / 拒绝 / 撤销 / 安全拦截"]
    M --> F --> D
  end
```

---

## 核心能力：从“能跑”到“敢用在生产”

### 🔥 1. 持久 RPC 保活池 + 异构梯队分工，把订阅额度榨出 3 倍续航
- 每个 `(团队, 任务, 角色)` 拥有常驻热进程，复用 Prompt Cache、稳定系统提示与工具上下文，告别每次冷启动重新灌入长前缀。
- 旗舰模型负责架构、难题和关键审查；高速低价模型负责常规编码、脚本与自动化测试。
- 一套顶级订阅覆盖原本需要多倍消耗的研发流程，节省 **60%–80%** 高频额度。

### ⚡ 2. 全明星异构并行协同 + 多流水线并发
- 同时接入 Gemini、GPT、Claude、DeepSeek、MiniMax、Kimi、Ollama 等多渠道模型，按角色分配不同模型与立绘。
- 多条流水线并发推进，每个工位独立 FIFO 排队，波次内并行、波次间串行；谁擅长什么就让谁干什么。

### 🛡️ 3. 统一红蓝物理隔离：逆向 / 防拒答省心，涉密场景一键硬锁
- **普通模式**：角色划分 `lead` / `code` / `content` / `open` 等权限域，红区全视野全权限，蓝区物理盲视敏感目录，外部代码模型不再被敏感样本触发拒答。
- **保密模式**：只叠加一把**防外泄硬锁**——红区限定用户自配置的可信本地/内网渠道，敏感目录对蓝区彻底不可见，未授权渠道与越界访问被拦截并写入脱敏审计；配备只读 `compliance-auditor` 巡检审计日志与 Git Diff。

### 🧠 4. PM 外骨骼：原生 Function-Calling + 动态 Re-plan + 三档自治
- `swarm_status` / `swarm_dispatch` / `swarm_propose_config` / `swarm_abort_worker` 原生工具，让 PM 实时查态势、并行派单、提交配置提案、精准中止工位。
- 支持 `replanAfterWave` / `replanAfterEachWave`，基于真实交付动态替换剩余波次或提前收口。
- `auto` 全自动 Turbo / `guard_only` 高危审批 / `strict` 全程严审三档策略，配置提案可审批、可拒绝、可撤销并全程审计。

### 🧯 5. 新一代三层防烧钱熔断器
- 空闲无事件超时（比死板总时长更贴合真实 RPC 行为）、同工具死循环拦截、连续错误保护、可选费用上限。
- 软轮次检查点暂停后可一键“继续 +25 轮”，失败任务自动把成功产出与脱敏根因回传 PM，不再半夜烧干 API 余额。

### 🎨 6. 双风格界面 + 零依赖 Web / 便携 `SWARM-IT.exe`
- **16-bit 像素工作室**：待机/工作立绘切换、人设气泡、实时计时、阶段与卡顿探针、工位排队角标、智能吸底滚动——把等待变成“边玩经营游戏边看 Agent 干活”的情绪价值。
- **极简办公主题**：一键切换清爽白底黑字蓝链风格，隐藏装饰立绘，使用紧凑身份卡与用量面板，适合正式办公和汇报演示。
- 核心服务 `gui/server.mjs` 只用 Node.js 内置模块；Windows 用户可直接双击便携版 `SWARM-IT.exe`，独立桌面端口运行，不干扰已有 Web 实例。

---

## 硬核工程深水区

- **零外部 npm 运行时依赖**：后端、前端、脚本与单测全部使用 Node.js 内置能力；无需打包构建即可直接运行。
- **代码级确定性安全，而非 Prompt 口头约束**：`zone-guard.ts` 对路径做 `path.resolve` / `path.relative` 规范化与区域、目录白黑名单检查，覆盖路径穿越、前缀绕过、软链逃逸等 26 项安全单测；同时在 shell 命令层拦截跨区读取与重定向写入。
- **全链路可观测**：零 LLM `perf.jsonl` 性能记录（严格脱敏，不写正文与提示词）+ `audit.jsonl` 审计日志 + 实时阶段、队列、上下文与用量遥测。
- **生产级容错**：持久 RPC 进程池、空闲回收、孤立 worker 清理、流水线选择性中止、异常回传闭环与配置冲突保护。
- **全栈原生 ESM + 免安装便携 Electron 桌面端**：同一套零依赖服务既可作为本地 Web 服务运行，也可打包为独立图标的 Windows `SWARM-IT.exe`，按独立桌面端口自动选择空闲端口启动。

---

## 实机预览

| 16-bit 像素工作室 | 保密模式与防外泄硬锁 |
| --- | --- |
| ![16-bit 像素工作室](docs/images/01-pixel-studio.png) | ![保密模式](docs/images/02-confidential-mode.png) |

| 极简办公主题 | 分组可搜索模型选择器 |
| --- | --- |
| ![极简办公主题](docs/images/03-enterprise-theme.png) | ![模型选择器](docs/images/04-model-picker.png) |

---

## 开箱即用的双预设团

首次启动自动初始化两个官方预设团，已有用户配置不会被覆盖：

1. **SWARM IT 研发与维护团队**：7 人全明星自举阵容——项目经理、技术负责人、前端、后端、QA Debug、深度调研、只读架构顾问，覆盖多模型与多立绘，可直接用于自定义功能和 Debug。
2. **SaaS 合规保密研发团队**：5 人红蓝隔离阵容，内置 `securityMode=confidential`、敏感目录与可信模型渠道白名单、蓝区开发，以及专职只读合规审查员 `compliance-auditor` 巡检日志与 Git Diff。

---

## 30 秒极速上手

### 方式零：AI 一键代装（推荐 · 复制粘贴即可开箱即用）

如果你正在使用 **Codex / Claude Code / Antigravity / Cursor / Dsh** 等任意 AI Coding Agent，直接点击下方代码块右上角复制发给它，即可全自动完成环境安装、CLI 与模型 API 配置，并按你手头现有订阅量身生成专属 Team：

```text
你是我的 SWARM IT 安装与配置助手。请严格按以下 5 步闭环执行，完成后向我汇报访问地址与专属团队花名册：

1. 环境检查与 CLI 安装：检查 `node -v`（必须 >= 22）。若尚未安装 `pi`，执行 `npm install -g @earendil-works/pi-coding-agent`，并用 `pi --version` 校验。
2. 拉取项目：将 `https://github.com/Hughray2018/pi-swarm-it.git` 克隆到合适目录并进入项目根目录。
3. 检测并配置模型渠道：运行 `pi --list-models` 与常见提供商的 `pi auth check`。若尚无可用渠道，询问我手头拥有的订阅或 API（DeepSeek / OpenAI Codex / Gemini Antigravity / OpenCode / Ollama 本地模型等），引导我完成 `pi auth login <provider>` 或环境变量配置。严禁回显、打印或写入任何明文 API Key。
4. 量身定制专属团队：先向我确认两个问题——① 主用场景：通用全栈研发 / 逆向防拒答（普通模式）/ 高保密合规模式；② 哪些已就绪模型担任架构 PM 与核心执行角色。然后参考 `templates/teams/` 的格式，在 `.pi/teams/` 生成一份全部角色模型均已真实可用的专属团队 JSON，并把团队 id 写入 `.pi/active-team.json` 激活。
5. 启动验收：运行 `node gui/server.mjs`，探测 `http://localhost:4173/api/state` 返回 200 后，将访问地址 `http://localhost:4173` 与专属团队花名册汇报给我，即可直接开干。
```

### 方式一：Windows 便携版 `SWARM-IT.exe`（双击即用）
1. 从 Releases 下载 `SWARM-IT.exe`（或从源码构建）。
2. 双击运行，自动选择独立桌面端口并载入双预设团。

```bash
cd desktop
npm install
npm run dist:win
```

### 方式二：零依赖 Web 服务

```bash
# 1) 安装 Pi Coding Agent CLI 并登录你的模型渠道
npm install -g @earendil-works/pi-coding-agent
pi auth login <provider>

# 2) 启动 SWARM IT
node gui/server.mjs
```

打开 `http://localhost:4173`，选团队、配模型与权限域，即可下达第一份委托。

---

## 目录结构

```text
.
├── templates/teams/            # 两个官方预设团队模板
├── gui/
│   ├── assets/sprites/         # 角色立绘与 sprite manifest
│   ├── index.html              # 双主题单页工作室界面
│   └── server.mjs              # 零依赖 HTTP 服务、流水线、队列与遥测
├── .pi/
│   ├── extensions/
│   │   ├── zone-guard.ts       # 红蓝权限守卫 + 保密模式硬锁
│   │   ├── swarm-tools.ts      # PM 原生 Function-Calling 工具
│   │   └── subagent/           # 多进程子 Agent 运行器
│   ├── skills/                 # team-architect 等工作流技能
│   └── prompts/                # 可复用提示模板
├── desktop/                    # Electron 桌面壳与便携版构建配置
├── scripts/                    # 无损打包、校验与脱敏脚本
├── tests/                      # 零依赖 node:test 单测（26 项安全用例）
├── docs/                       # 路线图、规格、性能文档与宣传图
├── content/                    # 隔离内容契约示例
├── src/                        # 工程代码示例目录
└── LICENSE                     # MIT 协议
```

---

## 开发与验证

```bash
node --check gui/server.mjs
node --check desktop/main.js
node tests/zone-guard.test.mjs
```

全部检查只依赖 Node.js 内置能力，无需外部测试框架。

---

## License

基于 [MIT License](LICENSE) 开源。

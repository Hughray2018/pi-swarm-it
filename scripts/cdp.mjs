#!/usr/bin/env node
/**
 * Pi Studio - 本地 CDP (Chrome DevTools Protocol) 工具
 *
 * 零外部依赖：仅使用 Node 22+ 内置模块与原生 fetch / WebSocket。
 * 用于拉起独立的浏览器配置目录（<repo>/.cdp-profile），供人工登录后复用登录态。
 *
 * 用法：
 *   node scripts/cdp.mjs launch [url]   拉起可见浏览器（默认 https://github.com/login）
 *   node scripts/cdp.mjs status         查询 CDP 端点与当前标签页
 *   node scripts/cdp.mjs open <url>     通过 CDP 打开新标签页
 *   node scripts/cdp.mjs eval <expr>    在当前页执行 JS 表达式并返回结果
 *
 * 环境变量：
 *   CDP_PORT     调试端口，默认 9222
 *   CHROME_PATH  指定浏览器可执行文件绝对路径（优先于自动探测）
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PROFILE_DIR = path.join(REPO_ROOT, '.cdp-profile');

const HOST = '127.0.0.1';
const PORT = resolvePort(process.env.CDP_PORT);
const BASE_URL = `http://${HOST}:${PORT}`;
const DEFAULT_URL = 'https://github.com/login';

function resolvePort(raw) {
  if (raw === undefined || raw === null || raw === '') return 9222;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Error(`无效的 CDP_PORT: ${raw}（应为 1-65535 的整数）`);
  }
  return n;
}

/* ------------------------------------------------------------------ */
/* 浏览器探测                                                          */
/* ------------------------------------------------------------------ */

function browserCandidates() {
  const env = process.env;
  const candidates = [];

  if (process.platform === 'win32') {
    const roots = [
      env.PROGRAMFILES,
      env['PROGRAMFILES(X86)'],
      env.PROGRAMW6432,
      env.LOCALAPPDATA,
    ].filter(Boolean);

    const rels = [
      path.join('Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join('Google', 'Chrome Beta', 'Application', 'chrome.exe'),
      path.join('Chromium', 'Application', 'chrome.exe'),
      path.join('Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join('BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    ];

    // 去重（PROGRAMFILES / PROGRAMW6432 在 64 位系统上通常相同）
    const seen = new Set();
    for (const root of roots) {
      for (const rel of rels) {
        const full = path.join(root, rel);
        const key = full.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push(full);
      }
    }
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge',
      '/usr/bin/brave-browser',
      '/snap/bin/chromium',
    );
  }

  return candidates;
}

function findBrowser() {
  const override = process.env.CHROME_PATH;
  if (override && existsSync(override)) return override;
  for (const candidate of browserCandidates()) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* HTTP / CDP 辅助                                                     */
/* ------------------------------------------------------------------ */

async function fetchJson(url, { timeoutMs = 2000, method = 'GET' } = {}) {
  const res = await fetch(url, {
    method,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`HTTP ${res.status}: 响应不是合法 JSON`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
  return data;
}

async function getVersion({ timeoutMs = 2000 } = {}) {
  return fetchJson(`${BASE_URL}/json/version`, { timeoutMs });
}

async function getTargets({ timeoutMs = 2000 } = {}) {
  return fetchJson(`${BASE_URL}/json/list`, { timeoutMs });
}

function connectWs(wsUrl, { timeoutMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      reject(new Error(`WebSocket 创建失败: ${err.message}`));
      return;
    }

    const timer = setTimeout(() => {
      clearTimeout(timer);
      try {
        ws.close();
      } catch {}
      reject(new Error(`WebSocket 连接超时 (${timeoutMs}ms): ${wsUrl}`));
    }, timeoutMs);

    ws.addEventListener(
      'open',
      () => {
        clearTimeout(timer);
        resolve(ws);
      },
      { once: true },
    );

    ws.addEventListener(
      'error',
      (ev) => {
        clearTimeout(timer);
        const detail = ev?.message || ev?.error?.message || '无法连接';
        reject(new Error(`WebSocket 连接失败: ${detail}`));
      },
      { once: true },
    );
  });
}

let rpcIdSeq = 1;

function cdpSend(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = rpcIdSeq++;
    const onMessage = (ev) => {
      let msg;
      try {
        const raw = typeof ev.data === 'string' ? ev.data : String(ev.data);
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || msg.id !== id) return;
      ws.removeEventListener('message', onMessage);
      if (msg.error) {
        reject(new Error(`${method} 失败: ${msg.error.message || JSON.stringify(msg.error)}`));
      } else {
        resolve(msg.result ?? {});
      }
    };
    ws.addEventListener('message', onMessage);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

function normalizeUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('缺少 URL 参数');
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) ? raw : `https://${raw}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error(`无效的 URL: ${input}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`仅支持 http/https URL，收到: ${parsed.protocol}`);
  }
  return parsed.href;
}

/* ------------------------------------------------------------------ */
/* 子命令                                                              */
/* ------------------------------------------------------------------ */

function printVersion(info) {
  console.log(`[CDP] 端点: ${BASE_URL}`);
  console.log(`  Browser:          ${info.Browser ?? '(未知)'}`);
  console.log(`  Protocol-Version: ${info['Protocol-Version'] ?? '(未知)'}`);
  console.log(`  WebSocket:        ${info.webSocketDebuggerUrl ?? '(无)'}`);
  if (info['User-Agent']) console.log(`  User-Agent:       ${info['User-Agent']}`);
}

async function printTargets() {
  const targets = await getTargets();
  const visible = Array.isArray(targets) ? targets : [];
  if (visible.length === 0) {
    console.log('[CDP] 当前没有标签页。');
    return;
  }
  console.log(`[CDP] 标签页 (${visible.length}):`);
  visible.forEach((t, i) => {
    const type = t.type || 'unknown';
    const title = t.title || '(无标题)';
    const url = t.url || '';
    console.log(`  ${i + 1}. [${type}] ${title}`);
    if (url) console.log(`     ${url}`);
    if (t.id) console.log(`     id: ${t.id}`);
  });
}

async function cmdLaunch(argv) {
  const targetUrl = normalizeUrl(argv[0] || DEFAULT_URL);
  mkdirSync(PROFILE_DIR, { recursive: true });

  // 已有实例在监听：直接复用并打开目标页
  try {
    const existing = await getVersion({ timeoutMs: 1000 });
    console.log(`[CDP] 检测到端口 ${PORT} 已有浏览器在运行，直接复用。`);
    printVersion(existing);
    if (argv[0]) await openTab(targetUrl);
    await printTargets();
    return 0;
  } catch {
    // 尚未运行，继续拉起
  }

  const browser = findBrowser();
  if (!browser) {
    console.error('[CDP] 未找到可用的 Chromium 系浏览器（Chrome / Edge / Brave / Chromium）。');
    console.error('      可通过环境变量 CHROME_PATH 指定浏览器可执行文件路径。');
    return 1;
  }

  const args = [
    `--remote-debugging-port=${PORT}`,
    `--remote-debugging-address=${HOST}`,
    `--user-data-dir=${PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    targetUrl,
  ];

  console.log(`[CDP] 浏览器: ${browser}`);
  console.log(`[CDP] 用户数据目录: ${PROFILE_DIR}`);
  console.log(`[CDP] 启动参数: --remote-debugging-port=${PORT} --user-data-dir=...`);
  console.log(`[CDP] 目标页面: ${targetUrl}`);

  const child = spawn(browser, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();

  // 轮询等待 CDP 就绪
  const deadline = Date.now() + 30000;
  let lastErr = null;
  let info = null;
  while (Date.now() < deadline) {
    try {
      info = await getVersion({ timeoutMs: 1500 });
      break;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  if (!info) {
    console.error(`[CDP] 等待 ${BASE_URL}/json/version 超时。`);
    if (lastErr) console.error(`      最后错误: ${lastErr.message}`);
    return 1;
  }

  console.log('[CDP] 浏览器已就绪，请在弹出的浏览器窗口中手动登录。');
  printVersion(info);
  try {
    await printTargets();
  } catch (err) {
    console.warn(`[CDP] 读取标签页失败: ${err.message}`);
  }
  return 0;
}

async function cmdStatus() {
  try {
    const info = await getVersion({ timeoutMs: 3000 });
    printVersion(info);
    await printTargets();
    return 0;
  } catch (err) {
    console.error(`[CDP] 无法连接 ${BASE_URL}/json/version：${err.message}`);
    console.error('[CDP] 请先运行: node scripts/cdp.mjs launch');
    return 1;
  }
}

async function openTab(url) {
  const info = await getVersion({ timeoutMs: 3000 });
  const wsUrl = info.webSocketDebuggerUrl;
  if (wsUrl) {
    const ws = await connectWs(wsUrl);
    try {
      const result = await cdpSend(ws, 'Target.createTarget', { url });
      return result.targetId;
    } finally {
      try {
        ws.close();
      } catch {}
    }
  }
  // 退化路径：旧版 HTTP 接口
  const created = await fetchJson(`${BASE_URL}/json/new?${encodeURIComponent(url)}`, {
    method: 'PUT',
    timeoutMs: 5000,
  });
  return created?.id;
}

async function cmdOpen(argv) {
  const url = normalizeUrl(argv[0]);
  let targetId;
  try {
    targetId = await openTab(url);
  } catch (err) {
    console.error(`[CDP] 打开页面失败: ${err.message}`);
    return 1;
  }
  console.log(`[CDP] 已打开: ${url}`);
  if (targetId) console.log(`[CDP] targetId: ${targetId}`);
  return 0;
}

async function pickPageTarget() {
  const targets = await getTargets({ timeoutMs: 3000 });
  const pages = (Array.isArray(targets) ? targets : []).filter(
    (t) => t.type === 'page' && t.webSocketDebuggerUrl,
  );
  if (pages.length === 0) throw new Error('没有可用的 page 标签页');
  const preferred = pages.find((p) => !String(p.url || '').startsWith('devtools://'));
  return preferred || pages[0];
}

async function cmdEval(argv) {
  const expression = argv.join(' ').trim();
  if (!expression) {
    console.error('用法: node scripts/cdp.mjs eval <expression>');
    return 1;
  }

  let target;
  let ws;
  try {
    target = await pickPageTarget();
    ws = await connectWs(target.webSocketDebuggerUrl);
  } catch (err) {
    console.error(`[CDP] 连接页面失败: ${err.message}`);
    return 1;
  }

  try {
    console.log(`[CDP] 目标页面: ${target.title || '(无标题)'} — ${target.url}`);
    const result = await cdpSend(ws, 'Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true,
    });

    if (result.exceptionDetails) {
      const ex = result.exceptionDetails;
      const desc =
        ex.exception?.description || ex.exception?.value || ex.text || '执行异常';
      console.error(`[CDP] 表达式抛出异常: ${desc}`);
      return 1;
    }

    const r = result.result ?? {};
    if (r.type === 'undefined') {
      console.log('undefined');
    } else if ('value' in r) {
      const v = r.value;
      if (v !== null && typeof v === 'object') {
        console.log(JSON.stringify(v, null, 2));
      } else {
        console.log(String(v));
      }
    } else if (r.unserializableValue !== undefined) {
      console.log(String(r.unserializableValue));
    } else if (r.description !== undefined) {
      console.log(String(r.description));
    } else {
      console.log('undefined');
    }
    return 0;
  } catch (err) {
    console.error(`[CDP] eval 失败: ${err.message}`);
    return 1;
  } finally {
    try {
      ws.close();
    } catch {}
  }
}

function printHelp() {
  console.log(
    [
      'Pi Studio CDP 工具（零依赖）',
      '',
      '用法:',
      '  node scripts/cdp.mjs launch [url]   拉起可见浏览器（默认 https://github.com/login）',
      '  node scripts/cdp.mjs status         查询 CDP 端点与当前标签页',
      '  node scripts/cdp.mjs open <url>     通过 CDP 打开新标签页',
      '  node scripts/cdp.mjs eval <expr>    在当前页执行 JS 表达式并返回结果',
      '',
      '环境变量:',
      '  CDP_PORT     调试端口（默认 9222）',
      '  CHROME_PATH  指定浏览器可执行文件路径',
    ].join('\n'),
  );
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const rest = argv.slice(1);

  switch (cmd) {
    case 'launch':
      return cmdLaunch(rest);
    case 'status':
      return cmdStatus();
    case 'open':
      return cmdOpen(rest);
    case 'eval':
      return cmdEval(rest);
    case undefined:
    case '-h':
    case '--help':
    case 'help':
      printHelp();
      return cmd ? 0 : 1;
    default:
      console.error(`[CDP] 未知子命令: ${cmd}`);
      printHelp();
      return 1;
  }
}

main()
  .then((code) => {
    process.exitCode = code ?? 0;
  })
  .catch((err) => {
    console.error(`[CDP] 错误: ${err?.message || err}`);
    process.exitCode = 1;
  });

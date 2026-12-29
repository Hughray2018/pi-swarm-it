#!/usr/bin/env node
/**
 * SWARM IT high-craft app icon generator (zero npm dependencies).
 *
 * Design: modern obsidian-blue squircle base + symmetric hexagonal swarm mark:
 * rounded hex core (white -> ice blue), 6 satellite nodes at exact 60° spacing,
 * connected by a glowing cyan -> cobalt -> indigo hexagonal star ring.
 *
 * Rendering: precise SVG rasterized via local Chrome/Edge headless (crisp anti-aliasing),
 * then area-downsampled in Node to 16/24/32/48/64/128/256 PNG frames packed into a
 * standard multi-size Windows ICO. Outputs desktop/build/icon.png (512x512) and icon.ico.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { deflateSync, inflateSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILD_DIR = path.resolve(__dirname, "..", "build");
fs.mkdirSync(BUILD_DIR, { recursive: true });
const ICON_PNG = path.join(BUILD_DIR, "icon.png");
const ICON_ICO = path.join(BUILD_DIR, "icon.ico");
const MASTER_SIZE = 512;
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function hexPoints(cx, cy, radius, startDeg = -90) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = ((startDeg + i * 60) * Math.PI) / 180;
    pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
  }
  return pts;
}
const fmt = (pts) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

function buildSvg() {
  const sat = hexPoints(256, 256, 158);
  const satHexes = sat.map(([x, y]) => `<polygon points="${fmt(hexPoints(x, y, 9.5, -90))}" fill="url(#ring)" stroke="url(#ring)" stroke-width="6" stroke-linejoin="round"/>`).join("\n      ");
  const spokes = sat.map(([x, y]) => `<line x1="256" y1="256" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}"/>`).join("\n      ");
  const corePts = fmt(hexPoints(256, 256, 60, -90));
  const ringPts = fmt(sat);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${MASTER_SIZE}" height="${MASTER_SIZE}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0A0F1E"/>
      <stop offset="1" stop-color="#16233E"/>
    </linearGradient>
    <radialGradient id="topGlow" cx="50%" cy="6%" r="74%">
      <stop offset="0" stop-color="#E0F2FE" stop-opacity="0.20"/>
      <stop offset="0.45" stop-color="#38BDF8" stop-opacity="0.07"/>
      <stop offset="1" stop-color="#0A0F1E" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="core" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="1" stop-color="#BAE6FD"/>
    </linearGradient>
    <linearGradient id="ring" x1="110" y1="96" x2="402" y2="416" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#38BDF8"/>
      <stop offset="0.5" stop-color="#2563EB"/>
      <stop offset="1" stop-color="#6366F1"/>
    </linearGradient>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="4.5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <clipPath id="squircle">
      <rect x="16" y="16" width="480" height="480" rx="118" ry="118"/>
    </clipPath>
  </defs>

  <!-- Obsidian squircle base with top radial atmosphere -->
  <g clip-path="url(#squircle)">
    <rect x="16" y="16" width="480" height="480" rx="118" fill="url(#bg)"/>
    <rect x="16" y="16" width="480" height="480" fill="url(#topGlow)"/>
  </g>
  <!-- Soft cool-white inner hairline -->
  <rect x="17.75" y="17.75" width="476.5" height="476.5" rx="116.25" fill="none" stroke="#E0F2FE" stroke-opacity="0.24" stroke-width="1.5"/>

  <!-- Subtle network spokes from core to satellites -->
  <g stroke="url(#ring)" stroke-width="2.2" stroke-opacity="0.26" stroke-linecap="round">
      ${spokes}
  </g>

  <!-- Hexagonal star ring connecting the 6 satellite nodes -->
  <polygon points="${ringPts}" fill="none" stroke="url(#ring)" stroke-width="4.5" stroke-linejoin="round" stroke-opacity="0.95" filter="url(#glow)"/>

  <!-- 6 symmetrical satellite nodes (exact 60° spacing) -->
  <g filter="url(#glow)">
      ${satHexes}
  </g>

  <!-- Central rounded hexagon core (white -> ice blue) -->
  <polygon points="${corePts}" fill="url(#core)" stroke="url(#core)" stroke-width="20" stroke-linejoin="round"/>
</svg>
`;
}

function findBrowser() {
  const env = process.env;
  const candidates = [];
  if (env.CHROME_PATH) candidates.push(env.CHROME_PATH);
  if (process.platform === "win32") {
    const roots = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA, env.PROGRAMW6432].filter(Boolean);
    const rels = [
      path.join("Google", "Chrome", "Application", "chrome.exe"),
      path.join("Microsoft", "Edge", "Application", "msedge.exe"),
      path.join("BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
      path.join("Chromium", "Application", "chrome.exe"),
    ];
    for (const root of roots) for (const rel of rels) candidates.push(path.join(root, rel));
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/microsoft-edge",
      "/usr/bin/brave-browser",
    );
  }
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch {}
  }
  return null;
}

function renderSvgToMasterPng(svg) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "swarm-icon-"));
  const svgPath = path.join(tmpDir, "icon.svg");
  const pngPath = path.join(tmpDir, "icon.png");
  fs.writeFileSync(svgPath, svg, "utf8");
  const browsers = [];
  const primary = findBrowser();
  if (primary) browsers.push(primary);
  if (process.platform === "win32") {
    const edge = path.join(process.env["PROGRAMFILES(X86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe");
    if (edge && fs.existsSync(edge) && !browsers.includes(edge)) browsers.push(edge);
  }
  let lastErr = "";
  for (const browser of browsers) {
    const userData = path.join(tmpDir, "profile");
    fs.mkdirSync(userData, { recursive: true });
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      `--user-data-dir=${userData}`,
      "--default-background-color=00000000",
      `--window-size=${MASTER_SIZE},${MASTER_SIZE}`,
      "--force-device-scale-factor=1",
      `--screenshot=${pngPath}`,
      pathToFileURL(svgPath).href,
    ];
    try {
      const res = spawnSync(browser, args, { timeout: 30000, windowsHide: true, encoding: "utf8" });
      if (fs.existsSync(pngPath)) {
        const buf = fs.readFileSync(pngPath);
        if (buf.length > 1000) {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          return buf;
        }
      }
      lastErr = `exit=${res.status} ${String(res.stderr || "").slice(0, 200)}`;
    } catch (err) {
      lastErr = String(err && err.message ? err.message : err);
    }
  }
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  throw new Error(`无法通过本机 Chrome/Edge headless 渲染图标（${lastErr || "未找到浏览器"}）`);
}

/* ---------------- PNG decode / encode / resample ---------------- */

const PNG_SIG = Buffer.from("89504e470d0a1a0a", "hex");
function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error("Invalid PNG signature");
  let pos = 8;
  let width = 0, height = 0, bitDepth = 8, colorType = 6;
  const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format depth=${bitDepth} colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const pixels = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  let rawPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rawPos++];
    const row = Buffer.from(raw.subarray(rawPos, rawPos + stride));
    rawPos += stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? row[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = row[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (v + pr) & 255;
      }
      row[x] = v;
    }
    for (let x = 0; x < width; x++) {
      const si = x * bpp;
      const di = (y * width + x) * 4;
      pixels[di] = row[si];
      pixels[di + 1] = row[si + 1];
      pixels[di + 2] = row[si + 2];
      pixels[di + 3] = bpp === 4 ? row[si + 3] : 255;
    }
    prev = row;
  }
  return { width, height, pixels };
}

function crc32(buf) {
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0, 0);
  return b;
};
function pngChunk(type, data) {
  const t = Buffer.from(type, "ascii");
  return Buffer.concat([u32(data.length), t, data, u32(crc32(Buffer.concat([t, data])))]);
}
function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.concat([u32(width), u32(height), Buffer.from([8, 6, 0, 0, 0])]);
  return Buffer.concat([
    PNG_SIG,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** High-quality area (box) resample with premultiplied alpha. */
function resample(src, dstW, dstH) {
  const { width, height, pixels } = src;
  const out = Buffer.alloc(dstW * dstH * 4);
  const scaleX = width / dstW;
  const scaleY = height / dstH;
  for (let dy = 0; dy < dstH; dy++) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(height, Math.ceil(sy1));
    for (let dx = 0; dx < dstW; dx++) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(width, Math.ceil(sx1));
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let sy = iy0; sy < iy1; sy++) {
        const wy = Math.min(sy1, sy + 1) - Math.max(sy0, sy);
        if (wy <= 0) continue;
        for (let sx = ix0; sx < ix1; sx++) {
          const wx = Math.min(sx1, sx + 1) - Math.max(sx0, sx);
          if (wx <= 0) continue;
          const w = wx * wy;
          const i = (sy * width + sx) * 4;
          const alpha = pixels[i + 3] / 255;
          r += pixels[i] * alpha * w;
          g += pixels[i + 1] * alpha * w;
          b += pixels[i + 2] * alpha * w;
          a += alpha * w;
          wsum += w;
        }
      }
      const di = (dy * dstW + dx) * 4;
      if (wsum > 0 && a > 0) {
        out[di] = Math.round(Math.min(255, r / a));
        out[di + 1] = Math.round(Math.min(255, g / a));
        out[di + 2] = Math.round(Math.min(255, b / a));
        out[di + 3] = Math.round(Math.min(255, (a / wsum) * 255));
      }
    }
  }
  return { width: dstW, height: dstH, pixels: out };
}

function buildIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  const entries = [];
  let offset = 6 + 16 * frames.length;
  for (const f of frames) {
    const e = Buffer.alloc(16);
    e[0] = f.size >= 256 ? 0 : f.size;
    e[1] = f.size >= 256 ? 0 : f.size;
    e[2] = 0;
    e[3] = 0;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(f.data.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += f.data.length;
  }
  return Buffer.concat([header, ...entries, ...frames.map((f) => f.data)]);
}

/* ---------------- Main ---------------- */

const svg = buildSvg();
const masterBuf = renderSvgToMasterPng(svg);
const master = decodePng(masterBuf);
if (master.width !== MASTER_SIZE || master.height !== MASTER_SIZE) {
  throw new Error(`Unexpected rendered size ${master.width}x${master.height}`);
}
fs.writeFileSync(ICON_PNG, masterBuf);

const frames = ICO_SIZES.map((size) => {
  const resized = size === MASTER_SIZE ? master : resample(master, size, size);
  return { size, data: size === MASTER_SIZE ? masterBuf : encodePng(size, size, resized.pixels) };
});
fs.writeFileSync(ICON_ICO, buildIco(frames));

console.log(JSON.stringify({
  ok: true,
  iconPng: ICON_PNG,
  iconPngSize: masterBuf.length,
  dimensions: `${master.width}x${master.height}`,
  iconIco: ICON_ICO,
  iconIcoSize: fs.statSync(ICON_ICO).size,
  icoFrames: ICO_SIZES,
}, null, 2));

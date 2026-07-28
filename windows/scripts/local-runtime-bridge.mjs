import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const scriptsRoot = path.dirname(fileURLToPath(import.meta.url));

const MAX_PROJECTS = 400;
const MAX_PROJECT_JSON_BYTES = 256 * 1024;
const MAX_USAGE_TAIL_BYTES = 1024 * 1024;
const MAX_USAGE_FILES = 160;
const usageRecordCache = new Map();
const MEDIA_TYPES = new Map([
  [".apng", "image/apng"],
  [".avif", "image/avif"],
  [".gif", "image/gif"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".m4v", "video/x-m4v"],
  [".mov", "video/quicktime"],
  [".mp4", "video/mp4"],
  [".png", "image/png"],
  [".webm", "video/webm"],
  [".webp", "image/webp"],
]);

const exists = async (candidate, kind = "file") => {
  try {
    const stat = await fs.stat(candidate);
    return kind === "directory" ? stat.isDirectory() : stat.isFile();
  } catch {
    return false;
  }
};

const readBoundedText = async (filePath, maxBytes) => {
  const handle = await fs.open(filePath, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > maxBytes) return null;
    const bytes = Buffer.allocUnsafe(stat.size);
    const { bytesRead } = await handle.read(bytes, 0, stat.size, 0);
    return bytes.subarray(0, bytesRead).toString("utf8");
  } finally {
    await handle.close();
  }
};

const resolveInside = (root, relativePath) => {
  if (!relativePath || path.isAbsolute(relativePath)) return null;
  const resolved = path.resolve(root, relativePath);
  const relative = path.relative(root, resolved);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? resolved : null;
};

const parseLibraryFolders = (source) => {
  const roots = [];
  const pattern = /"path"\s+"((?:\\.|[^"])*)"/gi;
  for (const match of source.matchAll(pattern)) {
    const decoded = match[1].replaceAll("\\\\", "\\");
    if (decoded) roots.push(decoded);
  }
  return roots;
};

const steamRoots = async () => {
  const registryRoots = [];
  if (process.platform === "win32") {
    for (const key of [
      "HKCU\\Software\\Valve\\Steam",
      "HKLM\\Software\\WOW6432Node\\Valve\\Steam",
      "HKLM\\Software\\Valve\\Steam",
    ]) {
      for (const valueName of ["SteamPath", "InstallPath"]) {
        try {
          const { stdout } = await execFileAsync(
            "reg.exe",
            ["query", key, "/v", valueName],
            { windowsHide: true, timeout: 2500, maxBuffer: 128 * 1024 },
          );
          const match = stdout.match(new RegExp(`${valueName}\\s+REG_\\w+\\s+(.+)$`, "im"));
          if (match?.[1]) registryRoots.push(match[1].trim().replaceAll("/", "\\"));
        } catch {}
      }
    }
  }
  const candidates = [
    process.env.STEAM_PATH,
    ...registryRoots,
    process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "Steam"),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, "Steam"),
    path.join(os.homedir(), "AppData", "Local", "Steam"),
    ...["D", "E", "F", "G", "H"].flatMap((drive) => [
      `${drive}:\\Steam`,
      `${drive}:\\SteamLibrary`,
      `${drive}:\\Program Files (x86)\\Steam`,
    ]),
  ].filter(Boolean);
  const roots = [];
  for (const candidate of candidates) {
    if (await exists(candidate, "directory")) roots.push(path.resolve(candidate));
  }
  for (const root of [...roots]) {
    const libraryFile = path.join(root, "steamapps", "libraryfolders.vdf");
    const source = await readBoundedText(libraryFile, 2 * 1024 * 1024).catch(() => null);
    if (!source) continue;
    for (const library of parseLibraryFolders(source)) {
      if (await exists(library, "directory")) roots.push(path.resolve(library));
    }
  }
  return [...new Set(roots.map((root) => root.toLowerCase()))]
    .map((lower) => roots.find((root) => root.toLowerCase() === lower));
};

const firstExistingInside = async (root, candidates) => {
  for (const relative of candidates.filter(Boolean)) {
    const resolved = resolveInside(root, relative);
    if (resolved && await exists(resolved)) return resolved;
  }
  return null;
};

const toCodexFileUrl = (filePath) => {
  if (!filePath) return null;
  const segments = path.resolve(filePath).replaceAll("\\", "/").split("/");
  const encoded = segments.map((segment, index) => {
    const value = encodeURIComponent(segment);
    return index === 0 ? value.replace(/%3A$/i, ":") : value;
  }).join("/");
  return `app://fs/@fs/${encoded}`;
};

export async function discoverWallpaperEngineCatalog() {
  const catalog = [];
  for (const steamRoot of await steamRoots()) {
    const workshopRoot = path.join(steamRoot, "steamapps", "workshop", "content", "431960");
    if (!await exists(workshopRoot, "directory")) continue;
    const entries = await fs.readdir(workshopRoot, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (catalog.length >= MAX_PROJECTS || !entry.isDirectory() || !/^\d{3,20}$/.test(entry.name)) continue;
      const projectRoot = path.join(workshopRoot, entry.name);
      const projectPath = path.join(projectRoot, "project.json");
      const source = await readBoundedText(projectPath, MAX_PROJECT_JSON_BYTES).catch(() => null);
      if (!source) continue;
      let project;
      try { project = JSON.parse(source); } catch { continue; }
      if (!project || typeof project !== "object" || Array.isArray(project)) continue;
      const rawType = String(project.type || "").toLowerCase();
      const contentPath = await firstExistingInside(projectRoot, [
        project.file,
        project.general?.properties?.schemecolor?.value,
      ]);
      const previewPath = await firstExistingInside(projectRoot, [
        project.preview,
        "preview.jpg",
        "preview.png",
        "preview.gif",
        "preview.webp",
      ]);
      const contentExt = contentPath ? path.extname(contentPath).toLowerCase() : "";
      const playable = Boolean(contentPath && MEDIA_TYPES.has(contentExt));
      catalog.push({
        id: entry.name,
        title: String(project.title || project.name || `Wallpaper ${entry.name}`).slice(0, 160),
        type: rawType || (contentExt ? contentExt.slice(1) : "unknown"),
        playable,
        contentPath: playable ? contentPath : null,
        previewPath,
        workshopRoot: projectRoot,
      });
    }
  }
  return catalog;
}

const usageFiles = async (codexHome) => {
  const files = [];
  const collect = async (root, depth) => {
    if (depth < 0 || !await exists(root, "directory")) return;
    const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const fullPath = path.join(root, entry.name);
      if (entry.isDirectory() && depth > 0) await collect(fullPath, depth - 1);
      else if (entry.isFile() && entry.name.endsWith(".jsonl")) {
        const stat = await fs.stat(fullPath).catch(() => null);
        if (stat?.isFile()) files.push({ path: fullPath, mtimeMs: stat.mtimeMs, size: stat.size });
      }
    }
  };
  await collect(path.join(codexHome, "sessions"), 4);
  await collect(path.join(codexHome, "archived_sessions"), 1);
  const sorted = files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const today = localDayKey(new Date());
  const todayPath = `/${today.replaceAll("-", "/")}/`;
  const selected = [
    ...sorted.filter((entry) =>
      localDayKey(entry.mtimeMs) === today ||
      entry.path.replaceAll("\\", "/").includes(todayPath)),
    ...sorted.slice(0, MAX_USAGE_FILES),
  ];
  return [...new Map(selected.map((entry) => [entry.path, entry])).values()]
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
};

const readTail = async (entry) => {
  const length = Math.min(entry.size, MAX_USAGE_TAIL_BYTES);
  if (length < 1) return "";
  const handle = await fs.open(entry.path, "r");
  try {
    const bytes = Buffer.allocUnsafe(length);
    const { bytesRead } = await handle.read(bytes, 0, length, Math.max(0, entry.size - length));
    return bytes.subarray(0, bytesRead).toString("utf8");
  } finally {
    await handle.close();
  }
};

const durationLabel = (minutes, fallback) => {
  if (!Number.isFinite(minutes) || minutes <= 0) return fallback;
  if (Math.abs(minutes - 300) <= 15) return "5h";
  if (Math.abs(minutes - 1440) <= 30) return "24h";
  if (Math.abs(minutes - 10080) <= 120) return "7d";
  if (minutes % 1440 === 0) return `${Math.round(minutes / 1440)}d`;
  if (minutes % 60 === 0) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes)}m`;
};

const normalizeWindow = (window, fallback) => {
  if (!window || typeof window !== "object") return null;
  const usedPercent = Number(window.used_percent);
  const windowMinutes = Number(window.window_minutes);
  const resetsAt = Number(window.resets_at);
  if (!Number.isFinite(usedPercent)) return null;
  return {
    label: durationLabel(windowMinutes, fallback),
    usedPercent: Math.max(0, Math.min(100, usedPercent)),
    remainingPercent: Math.max(0, Math.min(100, 100 - usedPercent)),
    windowMinutes: Number.isFinite(windowMinutes) ? windowMinutes : null,
    resetsAt: Number.isFinite(resetsAt) ? resetsAt : null,
  };
};

const localDayKey = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const tokenTotals = (usage) => {
  const source = usage && typeof usage === "object" ? usage : {};
  return {
    input: Number(source.input_tokens) || 0,
    cachedInput: Number(source.cached_input_tokens) || 0,
    output: Number(source.output_tokens) || 0,
    reasoning: Number(source.reasoning_output_tokens) || 0,
    total: Number(source.total_tokens) || 0,
  };
};

const addTokenTotals = (target, source) => {
  for (const key of ["input", "cachedInput", "output", "reasoning", "total"]) {
    target[key] += Math.max(0, Number(source?.[key]) || 0);
  }
};

const subtractTokenTotals = (latest, baseline) => {
  const result = {};
  for (const key of ["input", "cachedInput", "output", "reasoning", "total"]) {
    result[key] = Math.max(0, (Number(latest?.[key]) || 0) - (Number(baseline?.[key]) || 0));
  }
  return result;
};

const readUsageRecords = async (entry) => {
  const cacheKey = `${entry.mtimeMs}:${entry.size}`;
  const cached = usageRecordCache.get(entry.path);
  if (cached?.key === cacheKey) return cached.records;
  const records = [];
  for (const line of (await readTail(entry)).split(/\r?\n/)) {
    if (!line.includes("token_count")) continue;
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    if (record?.payload?.type !== "token_count") continue;
    const timestampMs = Date.parse(record.timestamp);
    records.push({
      record,
      timestampMs: Number.isFinite(timestampMs) ? timestampMs : entry.mtimeMs,
    });
  }
  usageRecordCache.set(entry.path, { key: cacheKey, records });
  return records;
};

export async function readLatestCodexUsage(codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex")) {
  const today = localDayKey(new Date());
  const aggregate = { input: 0, cachedInput: 0, output: 0, reasoning: 0, total: 0 };
  const seenDeltas = new Set();
  let latest = null;
  let latestLimits = null;
  let contextWindow = null;

  for (const entry of await usageFiles(codexHome)) {
    const records = await readUsageRecords(entry);
    if (!records.length) continue;
    const sorted = [...records].sort((a, b) => a.timestampMs - b.timestampMs);
    for (const item of sorted) {
      const payload = item.record.payload;
      if (!latest || item.timestampMs > latest.timestampMs) latest = item;
      if (payload?.rate_limits && (!latestLimits || item.timestampMs > latestLimits.timestampMs)) {
        latestLimits = item;
      }
      const candidateContext = Number(payload?.info?.model_context_window);
      if (Number.isFinite(candidateContext) && item.timestampMs >= (latest?.timestampMs ?? 0)) {
        contextWindow = candidateContext;
      }
    }

    const todayRecords = sorted.filter((item) => localDayKey(item.timestampMs) === today);
    if (!todayRecords.length) continue;
    let addedDelta = false;
    for (const item of todayRecords) {
      const usage = item.record.payload?.info?.last_token_usage;
      if (!usage || typeof usage !== "object") continue;
      const delta = tokenTotals(usage);
      const fingerprint = `${item.timestampMs}\0${Object.values(delta).join(":")}`;
      if (seenDeltas.has(fingerprint)) continue;
      seenDeltas.add(fingerprint);
      addTokenTotals(aggregate, delta);
      addedDelta = true;
    }
    if (addedDelta) continue;

    const latestToday = tokenTotals(todayRecords.at(-1)?.record.payload?.info?.total_token_usage);
    const beforeToday = sorted.filter((item) => localDayKey(item.timestampMs) !== today).at(-1);
    const baseline = beforeToday
      ? tokenTotals(beforeToday.record.payload?.info?.total_token_usage)
      : null;
    const sessionPathIsToday = entry.path.replaceAll("\\", "/").includes(`/${today.replaceAll("-", "/")}/`);
    addTokenTotals(aggregate, baseline
      ? subtractTokenTotals(latestToday, baseline)
      : (sessionPathIsToday ? latestToday : subtractTokenTotals(latestToday,
        tokenTotals(todayRecords[0]?.record.payload?.info?.total_token_usage))));
  }

  const limits = latestLimits?.record?.payload?.rate_limits;
  const windows = limits ? [
    normalizeWindow(limits.secondary, "Secondary"),
    normalizeWindow(limits.primary, "Primary"),
  ].filter(Boolean).sort((a, b) => (a.windowMinutes ?? Infinity) - (b.windowMinutes ?? Infinity)) : [];
  return {
    capturedAt: latest ? String(latest.record.timestamp || new Date(latest.timestampMs).toISOString()) : null,
    planType: typeof limits?.plan_type === "string" ? limits.plan_type : null,
    windows,
    tokens: {
      ...aggregate,
      contextWindow,
      period: "today",
      day: today,
    },
  };
}

const sendError = (response, code, message) => {
  response.writeHead(code, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(message);
};

const serveFile = async (request, response, filePath) => {
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat?.isFile()) return sendError(response, 404, "Not found");
  const mime = MEDIA_TYPES.get(path.extname(filePath).toLowerCase()) || "application/octet-stream";
  const headers = {
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=300",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  };
  const range = /^bytes=(\d*)-(\d*)$/i.exec(String(request.headers.range || ""));
  if (!range) {
    response.writeHead(200, { ...headers, "Content-Length": stat.size });
    const handle = await fs.open(filePath, "r");
    const stream = handle.createReadStream();
    stream.on("close", () => handle.close().catch(() => {}));
    stream.on("error", () => response.destroy());
    stream.pipe(response);
    return;
  }
  const start = range[1] ? Number(range[1]) : 0;
  const end = range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || end >= stat.size) {
    response.writeHead(416, { ...headers, "Content-Range": `bytes */${stat.size}` });
    response.end();
    return;
  }
  response.writeHead(206, {
    ...headers,
    "Content-Length": end - start + 1,
    "Content-Range": `bytes ${start}-${end}/${stat.size}`,
  });
  const handle = await fs.open(filePath, "r");
  const stream = handle.createReadStream({ start, end });
  stream.on("close", () => handle.close().catch(() => {}));
  stream.on("error", () => response.destroy());
  stream.pipe(response);
};

export async function createLocalRuntimeBridge(options = {}) {
  const catalog = await discoverWallpaperEngineCatalog();
  const token = randomBytes(24).toString("base64url");
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url || "/", "http://127.0.0.1");
      const match = /^\/([A-Za-z0-9_-]{32})\/wallpaper\/(\d{3,20})\/(content|preview)$/.exec(url.pathname);
      if (!match || match[1] !== token) return sendError(response, 404, "Not found");
      const item = byId.get(match[2]);
      const filePath = match[3] === "content" ? item?.contentPath : item?.previewPath;
      if (!item || !filePath) return sendError(response, 404, "Not found");
      await serveFile(request, response, filePath);
    } catch {
      if (!response.headersSent) sendError(response, 500, "Media bridge error");
      else response.destroy();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/${token}`;
  const publicCatalog = catalog.map(({ contentPath: _contentPath, previewPath: _previewPath, workshopRoot: _root, ...item }) => ({
    ...item,
    contentUrl: item.playable ? `${baseUrl}/wallpaper/${item.id}/content` : null,
    previewUrl: _previewPath ? `${baseUrl}/wallpaper/${item.id}/preview` : null,
    appContentUrl: item.playable ? toCodexFileUrl(_contentPath) : null,
    appPreviewUrl: _previewPath ? toCodexFileUrl(_previewPath) : null,
  }));
  return {
    config: {
      dreamSkinIconUrl: toCodexFileUrl(
        path.resolve(scriptsRoot, "../assets/nahida-dream-skin.png"),
      ),
      wallpaperEngine: {
        detected: publicCatalog.length,
        catalog: publicCatalog,
      },
      usage: await readLatestCodexUsage(options.codexHome),
    },
    refreshUsage: () => readLatestCodexUsage(options.codexHome),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

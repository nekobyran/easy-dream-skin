import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const scriptsRoot = path.dirname(fileURLToPath(import.meta.url));

const MAX_PROJECTS = 400;
const MAX_PROJECT_JSON_BYTES = 256 * 1024;
const MAX_IMAGE_HEADER_BYTES = 256 * 1024;
const MAX_STATIC_CANDIDATE_BYTES = 128 * 1024 * 1024;
const MAX_STATIC_CANDIDATE_FILES = 256;
const MAX_STATIC_CANDIDATE_DIRECTORIES = 64;
const MAX_STATIC_CANDIDATE_DEPTH = 4;
const MAX_STATIC_DIRECTORY_ENTRIES = 2048;
const MAX_USAGE_TAIL_BYTES = 1024 * 1024;
const MAX_USAGE_FILES = 160;
const usageRecordCache = new Map();
const analyticsCache = new Map();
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
const STATIC_IMAGE_EXTENSIONS = new Set([
  ".apng", ".avif", ".gif", ".jpeg", ".jpg", ".png", ".webp",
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
  if (typeof relativePath !== "string" || !relativePath || relativePath.length > 1024 ||
      relativePath.includes("\0") || path.isAbsolute(relativePath)) return null;
  const resolved = path.resolve(root, relativePath);
  const relative = path.relative(root, resolved);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? resolved : null;
};

const isInside = (root, candidate) => {
  const relative = path.relative(root, candidate);
  return Boolean(relative && !relative.startsWith("..") && !path.isAbsolute(relative));
};

const existingFileInside = async (root, relativePath) => {
  const resolved = resolveInside(root, relativePath);
  if (!resolved) return null;
  try {
    const [realRoot, realCandidate] = await Promise.all([fs.realpath(root), fs.realpath(resolved)]);
    if (!isInside(realRoot, realCandidate)) return null;
    const stat = await fs.stat(realCandidate);
    return stat.isFile() ? realCandidate : null;
  } catch {
    return null;
  }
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
    const resolved = await existingFileInside(root, relative);
    if (resolved) return resolved;
  }
  return null;
};

const jpegResolution = (bytes) => {
  let offset = 2;
  while (offset + 8 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) break;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker) &&
        length >= 7) {
      return { width: bytes.readUInt16BE(offset + 5), height: bytes.readUInt16BE(offset + 3) };
    }
    offset += length;
  }
  return null;
};

const imageResolution = async (filePath) => {
  const handle = await fs.open(filePath, "r").catch(() => null);
  if (!handle) return null;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 10 || stat.size > MAX_STATIC_CANDIDATE_BYTES) return null;
    const bytes = Buffer.alloc(Math.min(stat.size, MAX_IMAGE_HEADER_BYTES));
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    const data = bytes.subarray(0, bytesRead);
    let resolution = null;
    if (data.length >= 24 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      resolution = { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
    } else if (data.length >= 10 && /^(?:GIF87a|GIF89a)$/.test(data.subarray(0, 6).toString("ascii"))) {
      resolution = { width: data.readUInt16LE(6), height: data.readUInt16LE(8) };
    } else if (data.length >= 4 && data[0] === 0xff && data[1] === 0xd8) {
      resolution = jpegResolution(data);
    } else if (data.length >= 30 && data.subarray(0, 4).toString("ascii") === "RIFF" &&
               data.subarray(8, 12).toString("ascii") === "WEBP") {
      const kind = data.subarray(12, 16).toString("ascii");
      if (kind === "VP8X") {
        resolution = {
          width: 1 + data.readUIntLE(24, 3),
          height: 1 + data.readUIntLE(27, 3),
        };
      } else if (kind === "VP8L" && data[20] === 0x2f) {
        const bits = data.readUInt32LE(21);
        resolution = {
          width: 1 + (bits & 0x3fff),
          height: 1 + ((bits >>> 14) & 0x3fff),
        };
      } else if (kind === "VP8 " && data.length >= 30 &&
                 data[23] === 0x9d && data[24] === 0x01 && data[25] === 0x2a) {
        resolution = {
          width: data.readUInt16LE(26) & 0x3fff,
          height: data.readUInt16LE(28) & 0x3fff,
        };
      }
    }
    return resolution?.width > 0 && resolution?.height > 0 ? resolution : null;
  } finally {
    await handle.close();
  }
};

const qualityForResolution = (resolution) => {
  if (!resolution) return "unknown";
  const pixels = resolution.width * resolution.height;
  if (Math.min(resolution.width, resolution.height) < 720 || pixels < 900 * 1024) return "low";
  if (Math.min(resolution.width, resolution.height) >= 1080 && pixels >= 1920 * 1080) return "high";
  return "standard";
};

const collectMetadataMedia = (project) => {
  const values = [];
  const visit = (value, depth = 0) => {
    if (values.length >= 64 || depth > 8 || value == null) return;
    if (typeof value === "string") {
      if (MEDIA_TYPES.has(path.extname(value).toLowerCase())) values.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
    } else if (typeof value === "object") {
      for (const item of Object.values(value)) visit(item, depth + 1);
    }
  };
  visit(project);
  return [...new Set(values)];
};

const scanStaticCandidates = async (root) => {
  const candidates = [];
  const queue = [{ directory: root, depth: 0 }];
  let directoryCount = 0;
  let fileCount = 0;
  while (queue.length && directoryCount < MAX_STATIC_CANDIDATE_DIRECTORIES &&
         fileCount < MAX_STATIC_CANDIDATE_FILES) {
    const { directory, depth } = queue.shift();
    directoryCount += 1;
    const handle = await fs.opendir(directory).catch(() => null);
    if (!handle) continue;
    let entryCount = 0;
    for await (const entry of handle) {
      entryCount += 1;
      if (entryCount > MAX_STATIC_DIRECTORY_ENTRIES) break;
      if (entry.isDirectory() && depth < MAX_STATIC_CANDIDATE_DEPTH &&
          directoryCount + queue.length < MAX_STATIC_CANDIDATE_DIRECTORIES) {
        queue.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
      } else if (entry.isFile() && STATIC_IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        fileCount += 1;
        if (fileCount > MAX_STATIC_CANDIDATE_FILES) break;
        const relative = path.relative(root, path.join(directory, entry.name));
        const filePath = await existingFileInside(root, relative);
        if (!filePath) continue;
        const resolution = await imageResolution(filePath);
        if (resolution) candidates.push({ filePath, resolution, source: "scan" });
      }
    }
  }
  return candidates;
};

const chooseStaticCandidate = (candidates) => candidates
  .filter((candidate) => qualityForResolution(candidate.resolution) !== "low")
  .sort((a, b) =>
    (b.resolution.width * b.resolution.height) - (a.resolution.width * a.resolution.height) ||
    Number(b.source === "metadata") - Number(a.source === "metadata"))[0] || null;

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
      const previewPath = await firstExistingInside(projectRoot, [
        project.preview,
        "preview.jpg",
        "preview.png",
        "preview.gif",
        "preview.webp",
      ]);
      const directContentPath = await firstExistingInside(projectRoot, [project.file]);
      const directExt = directContentPath ? path.extname(directContentPath).toLowerCase() : "";
      const previewResolution = previewPath ? await imageResolution(previewPath) : null;
      const directResolution = directContentPath && STATIC_IMAGE_EXTENSIONS.has(directExt)
        ? await imageResolution(directContentPath) : null;
      const directUsable = Boolean(
        directContentPath && MEDIA_TYPES.has(directExt) &&
        (!STATIC_IMAGE_EXTENSIONS.has(directExt) || qualityForResolution(directResolution) !== "low"),
      );
      let staticCandidate = null;
      if (!directUsable) {
        const staticCandidates = [];
        for (const relative of collectMetadataMedia(project)) {
          const filePath = await existingFileInside(projectRoot, relative);
          if (!filePath || filePath === previewPath ||
              !STATIC_IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase())) continue;
          const resolution = await imageResolution(filePath);
          if (resolution) staticCandidates.push({ filePath, resolution, source: "metadata" });
        }
        for (const candidate of await scanStaticCandidates(projectRoot)) {
          if (candidate.filePath !== previewPath) staticCandidates.push(candidate);
        }
        staticCandidate = chooseStaticCandidate(staticCandidates);
      }
      const contentPath = directUsable ? directContentPath : staticCandidate?.filePath || null;
      const contentResolution = directUsable ? directResolution : staticCandidate?.resolution || null;
      const playable = Boolean(contentPath);
      const resolution = contentResolution || previewResolution;
      const quality = qualityForResolution(resolution);
      const qualitySource = directUsable ? "project-file"
        : staticCandidate ? staticCandidate.source
          : previewPath ? "preview" : "none";
      const usable = playable || (Boolean(previewPath) && quality !== "low" && quality !== "unknown");
      catalog.push({
        id: entry.name,
        title: String(project.title || project.name || `Wallpaper ${entry.name}`).slice(0, 160),
        type: rawType || (contentPath ? path.extname(contentPath).slice(1).toLowerCase() : "unknown"),
        playable,
        usable,
        resolution,
        quality,
        qualitySource,
        contentPath: playable ? contentPath : null,
        previewPath,
        workshopRoot: projectRoot,
      });
    }
  }
  return catalog;
}

// A resumed conversation may have several rollout-<date>-<thread>_<segment> files.
const rolloutThread = file => /([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?:_[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})?\.jsonl$/i.exec(file)?.[1].toLowerCase();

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
    .sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, MAX_USAGE_FILES);
};

const readTail = async (entry, limit = MAX_USAGE_TAIL_BYTES) => {
  const length = Math.min(entry.size, limit);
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

// Standard USD per million tokens (input, cache hit, output).
// https://developers.openai.com/api/docs/pricing — 2026-12-12
const standardRates = new Map([
  // OpenCode list price before temporary discounts, https://opencode.ai/console/models
  ["opencode-go/deepseek-v4.1-flash", [0.30, 0.006, 1.20]],
  ["gpt-6.3-astra", [8, 0.4, 40]], ["gpt-6.2-astra", [8, 0.4, 40]],
  ["gpt-6.2-sol", [2, 0.1, 10]], ["gpt-6.1-sol", [2, 0.1, 10]],
  ["gpt-6.1-terra", [1, 0.05, 5]], ["gpt-6-luna", [0.1, 0.01, 0.5]],
  ["gpt-6-astra", [10, 1, 50]], ["gpt-6-sol", [2, 0.2, 10]],
  ["gpt-5.6-sol", [5, 0.5, 30]], ["gpt-5.6-terra", [2, 0.2, 12]],
  ["gpt-5.6-luna", [0.2, 0.02, 1.2]], ["gpt-5.5", [5, 0.5, 30]],
  ["gpt-5.4", [2.5, 0.25, 15]], ["gpt-5.4-mini", [0.75, 0.075, 4.5]],
]);

function requestCostParts(model, usage) {
  const name = typeof model === "string" && model.startsWith("codex/") ? model.slice(6) : model;
  const rate = standardRates.get(name);
  if (!rate) return null;
  const [input, hit, output] = rate;
  const long = !name.startsWith("opencode-go/") && usage.input_tokens > 272000;
  const cached = usage.cached_input_tokens ?? 0;
  const written = usage.cache_write_input_tokens ?? 0;
  const normal = usage.input_tokens - cached - written;
  if (![normal, cached, written, usage.output_tokens].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const inputUsd = normal * input * (long ? 2 : 1) / 1e6;
  const cachedUsd = cached * hit * (long ? 2 : 1) / 1e6;
  const writeUsd = written * input * 1.25 * (long ? 2 : 1) / 1e6;
  const outputUsd = usage.output_tokens * output * (long ? 1.5 : 1) / 1e6;
  return { inputUsd, cachedUsd, writeUsd, outputUsd, usd: inputUsd + cachedUsd + writeUsd + outputUsd };
}

function requestCost(model, usage) {
  return requestCostParts(model, usage)?.usd ?? null;
}

// A backend fingerprint may serve several models. Only reuse an unambiguous
// pairing observed in this thread, never a model selected in the composer.
function responseIdentity(data, threadId, turnId, fingerprints) {
  if (!threadId || !turnId || data.thread_id !== threadId || data.turn_id !== turnId ||
      typeof data.response_id !== "string" || !data.response_id) return null;
  const model = typeof data.model === "string" && /^[\w./:@-]{1,200}$/.test(data.model) ? data.model : null;
  const value = data.model_fingerprint ?? data.system_fingerprint;
  const fingerprint = typeof value === "string" && /^[\w.:/-]{1,128}$/.test(value) ? value : null;
  if (fingerprint && model) {
    const known = fingerprints.get(fingerprint);
    fingerprints.set(fingerprint, known === undefined || known === model ? model : null);
  }
  return { responseModel:model || fingerprints.get(fingerprint) || null,
    fingerprint, inferred:!model && !!fingerprints.get(fingerprint) };
}

export function matchMagpieRoute(text, threadId, responseId, requested, effort) {
  const name = value => typeof value === "string" && /^[\w./:@-]{1,200}$/.test(value) ? value : null;
  const levels = ["none","minimal","low","medium","high","xhigh","max","ultra"];
  let result;
  for (const line of text.split("\n")) {
    if (!line.includes(responseId)) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    if (row?.agent !== "codex" || row.status !== 200 || row.response_id !== responseId ||
        (row.native_session || row.session) !== threadId || !name(row.served)) continue;
    const provider = name(row.provider);
    const canonical = value => provider && value?.startsWith(provider + "/") ? value.slice(provider.length + 1) : value;
    const expected = name(requested) || name(row.req);
    const route = { provider, served:row.served, effort:name(row.effort),
      requestTps:Number.isSafeInteger(row.out) && row.out > 0 && Number.isFinite(row.ms) && row.ms > 0
        ? row.out * 1000 / row.ms : null,
      changed:!!expected && canonical(expected) !== canonical(row.served),
      lower:levels.includes(row.effort) && levels.indexOf(row.effort) < levels.indexOf(effort) };
    if (result && (route.served !== result.served || route.effort !== result.effort ||
        route.provider !== result.provider)) return null;
    result = route;
  }
  return result || null;
}

function magpieRouteReader(file) {
  let last;
  return async (threadId, state) => {
    const id = state?.turn?.responseId || (!state?.turn && state?.tailResponseId);
    if (!id || id.length > 256) return null;
    const key = [threadId,id,state.requestedModel,state.requestedEffort].join("\n");
    if (last?.key === key && (last.route || Date.now() - last.at < 1500)) return last.route;
    let route = null;
    try {
      const stat = await fs.lstat(file);
      if (stat.isFile()) {
        const text = await readTail({path:file,size:stat.size},256 * 1024);
        route = matchMagpieRoute(text,threadId,id,state.requestedModel,state.requestedEffort);
      }
    } catch (error) {
      if (error.code !== "ENOENT") console.warn("[dream-skin] Magpie usage unavailable");
    }
    last = { key, route, at:Date.now() };
    return route;
  };
}

function applyTurnRecords(state, text) {
  for (const line of text.split("\n")) {
    if (!/"(?:task_started|task_complete|turn_aborted|turn_context|token_count|token_usage_record)"/.test(line)) continue;
    let record;
    try { record = JSON.parse(line); } catch { continue; }
    const data = record.payload;
    const time = Date.parse(record.timestamp);
    if (!data || !Number.isFinite(time)) continue;
    if (record.type === "token_usage_record") {
      if (!state.turn && data.thread_id === state.threadId && typeof data.response_id === "string") {
        state.tailResponseId = data.response_id;
      }
      const identity = responseIdentity(data,state.threadId,state.turn?.id,state.fingerprints);
      if (identity) Object.assign(state.turn,identity,{responseId:data.response_id});
      continue;
    }
    if (record.type === "turn_context") {
      state.model = data.model;
      state.requestedModel = data.model;
      state.requestedEffort = data.effort;
      continue;
    }
    if (record.type !== "event_msg") continue;
    if (data.type === "task_started") {
      state.turn = { id:data.turn_id, start: time, baseline: state.limits, output: 0, tokens: 0, usd: 0 };
      state.model = null;
      state.requestedModel = null;
      state.requestedEffort = null;
    } else if (state.turn && ["task_complete", "turn_aborted"].includes(data.type)) {
      state.turn.end = time;
    } else if (data.type === "token_count") {
      const total = data.info?.total_token_usage?.total_tokens;
      const usage = data.info?.last_token_usage;
      if (data.rate_limits) state.limits = data.rate_limits;
      if (!state.turn || state.turn.end) {
        if (Number.isFinite(total)) state.previous = total;
        continue;
      }
      if (state.limits) {
        state.turn.baseline ??= state.limits;
        state.turn.limits = state.limits;
      }
      if (!usage || (Number.isFinite(total) && total === state.previous)) continue;
      state.previous = total;
      state.turn.contextUsed = usage.total_tokens ?? (usage.input_tokens + usage.output_tokens);
      state.turn.contextWindow = data.info.model_context_window;
      const cost = requestCost(state.model, usage);
      state.turn.usd = cost === null || state.turn.usd === null ? null : state.turn.usd + cost;
      state.turn.output += usage.output_tokens || 0;
      state.turn.tokens += usage.total_tokens ?? (usage.input_tokens + usage.output_tokens);
      state.turn.sample = time;
    }
  }
}

function turnResult(state, live = false) {
  const turn = state.turn;
  if (!turn || (!turn.sample && !live)) return null;
  const seconds = ((turn.end ?? turn.sample) - turn.start) / 1000;
  const quota = [];
  for (const key of ["primary", "secondary"]) {
    const first = normalizeWindow(turn.baseline?.[key], key);
    const last = normalizeWindow(turn.limits?.[key], key);
    if (!first || !last || first.resetsAt !== last.resetsAt || first.windowMinutes !== last.windowMinutes ||
        turn.baseline.limit_id !== turn.limits.limit_id || last.usedPercent < first.usedPercent) continue;
    quota.push({ label: last.label, percent: +(last.usedPercent - first.usedPercent).toFixed(2) });
  }
  const result = { tps: turn.sample && seconds > 0 ? turn.output / seconds : null,
    tokens: turn.tokens, usd: turn.sample ? turn.usd : null, quota };
  return live ? { ...result, startedAt: turn.start, output: turn.output, ended: Boolean(turn.end),
    contextUsed: turn.contextUsed, contextWindow: turn.contextWindow,
    responseModel:turn.responseModel, fingerprint:turn.fingerprint, inferred:turn.inferred,
    model: typeof state.requestedModel === "string" ? state.requestedModel : null,
    effort: typeof state.requestedEffort === "string" ? state.requestedEffort : null } : result;
}

export function summarizeTurn(text) {
  const state = {};
  applyTurnRecords(state, text);
  return turnResult(state);
}

// Selected sessions are tailed independently of the account-wide scan. Cache only
// counters and a bounded unfinished line. No conversation text leaves the bridge.
async function readSelectedTurn(entry, cache, threadId) {
  const stat = await fs.stat(entry.path);
  if (!stat.isFile()) return null;
  let item = cache.get(entry.path);
  if (item && (stat.size < item.size || (stat.size === item.size && stat.mtimeMs !== item.mtimeMs))) item = null;
  if (!item || stat.size - item.size > MAX_USAGE_TAIL_BYTES) {
    let length = Math.min(stat.size, 16 * MAX_USAGE_TAIL_BYTES);
    let text = await readTail({ ...entry, size: stat.size }, length);
    if (!/"task_started"/.test(text) && length < stat.size) {
      length = Math.min(stat.size, 64 * MAX_USAGE_TAIL_BYTES);
      text = await readTail({ ...entry, size: stat.size }, length);
    }
    if (length < stat.size) text = text.slice(text.indexOf("\n") + 1);
    const lastNewline = text.lastIndexOf("\n");
    const complete = lastNewline < 0 ? "" : text.slice(0, lastNewline + 1);
    const remainder = text.slice(lastNewline + 1);
    const state = { threadId, fingerprints:new Map() };
    applyTurnRecords(state, complete);
    item = { state, size: stat.size, mtimeMs: stat.mtimeMs,
      remainder: remainder.length <= MAX_USAGE_TAIL_BYTES ? remainder : "" };
  } else if (stat.size > item.size) {
    const handle = await fs.open(entry.path, "r");
    try {
      const bytes = Buffer.alloc(stat.size - item.size);
      const { bytesRead } = await handle.read(bytes, 0, bytes.length, item.size);
      const text = item.remainder + bytes.subarray(0, bytesRead).toString("utf8");
      const lastNewline = text.lastIndexOf("\n");
      if (lastNewline >= 0) applyTurnRecords(item.state, text.slice(0, lastNewline + 1));
      const remainder = text.slice(lastNewline + 1);
      item = { ...item, size: item.size + bytesRead, mtimeMs: stat.mtimeMs,
        remainder: remainder.length <= MAX_USAGE_TAIL_BYTES ? remainder : "" };
    } finally { await handle.close(); }
  }
  cache.delete(entry.path);
  cache.set(entry.path, item);
  if (cache.size > 64) cache.delete(cache.keys().next().value);
  return { ...turnResult(item.state, true), sessionBytes: stat.size };
}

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

// Only derived counters and model identifiers leave this process. A truncated tail
// cannot establish that its first task is still running or cover a whole week.
async function analyticsRecords(entry, longTail = false) {
  const cached = analyticsCache.get(entry.path);
  const limit = longTail ? 16 * MAX_USAGE_TAIL_BYTES : MAX_USAGE_TAIL_BYTES;
  if (cached && cached.size === entry.size && cached.mtimeMs === entry.mtimeMs &&
      (!longTail || cached.limit >= limit || entry.size <= cached.limit)) return cached.value;
  const append = cached && entry.size > cached.size && entry.size - cached.size <= MAX_USAGE_TAIL_BYTES &&
    (!longTail || cached.limit >= limit || cached.size <= cached.limit);
  const handle = await fs.open(entry.path, "r");
  let source = cached?.value.source ?? null;
  let text;
  try {
    if (!cached) {
      const bytes = Buffer.alloc(Math.min(entry.size, 65536));
      const result = await handle.read(bytes, 0, bytes.length, 0);
      try { source = JSON.parse(bytes.subarray(0, result.bytesRead).toString("utf8").split("\n")[0])?.payload?.source; } catch { source = null; }
    }
    const offset = append ? Math.max(0, cached.size - 65536) : Math.max(0, entry.size - limit);
    const bytes = Buffer.alloc(entry.size - offset);
    const result = await handle.read(bytes, 0, bytes.length, offset);
    text = bytes.subarray(0, result.bytesRead).toString("utf8");
    if (offset > 0) text = text.slice(text.indexOf("\n") + 1);
  } finally { await handle.close(); }
  const events = append ? [...cached.value.events] : [];
  // Appended bytes overlap the previous tail so an unfinished JSON line can complete.
  // The prefix before the overlap is discarded and cached events are deduplicated below.
  for (const line of text.split(/\r?\n/)) {
    if (!/"(?:task_started|task_complete|turn_aborted|turn_context|token_count|token_usage_record)"/.test(line)) continue;
    try {
      const record = JSON.parse(line);
      const time = Date.parse(record.timestamp);
      if (Number.isFinite(time)) events.push({ time, type: record.type, data: record.payload });
    } catch { /* Partial boundary line. */ }
  }
  const unique = new Map(events.map(event => [JSON.stringify(event), event]));
  const parsedEvents = [...unique.values()];
  let initialEffort = append ? cached.value.initialEffort : null;
  let initialModel = append ? cached.value.initialModel : null;
  const offset = Math.max(0, entry.size - limit);
  if (!append && offset > 0 && parsedEvents.find(event => event.type === "turn_context" || event.data?.type === "token_count")?.type !== "turn_context") {
    const handle = await fs.open(entry.path, "r");
    try {
      let end = offset;
      const lower = Math.max(0, offset - 16 * MAX_USAGE_TAIL_BYTES);
      while (end > lower && !initialModel) {
        const begin = Math.max(lower, end - MAX_USAGE_TAIL_BYTES);
        const bytes = Buffer.alloc(end - begin);
        const result = await handle.read(bytes, 0, bytes.length, begin);
        const lines = bytes.subarray(0, result.bytesRead).toString("utf8").split(/\r?\n/);
        lines.shift(); lines.pop();
        let boundary = false;
        for (const line of lines.reverse()) {
          if (!/"(?:turn_context|task_started)"/.test(line)) continue;
          try {
            const record = JSON.parse(line);
            if (record.type === "turn_context" && typeof record.payload?.model === "string") {
              initialModel = record.payload.model;
              initialEffort = record.payload.effort;
            }
            if (record.type === "turn_context" || record.payload?.type === "task_started") { boundary = true; break; }
          } catch { /* Ignore partial records. */ }
        }
        if (boundary) break;
        end = begin + (begin > lower ? Math.min(65536, end - begin - 1) : 0);
      }
    } finally { await handle.close(); }
  }
  const clipped = parsedEvents.length > 20000;
  const value = { source, initialModel, initialEffort, events: clipped ? parsedEvents.slice(-20000) : parsedEvents,
    truncated: clipped || (append ? cached.value.truncated : entry.size > limit) };
  analyticsCache.set(entry.path, { size: entry.size, mtimeMs: entry.mtimeMs, limit: append ? cached.limit : limit, value });
  return value;
}

const weeklyGptModel = model => /^(?:codex\/)?gpt-.+$/i.test(model)
  ? model.toLowerCase().replace(/^codex\//, "") : null;

export function summarizeAnalytics(files, weeklyWindow, now = Date.now(), filesCapped = false) {
  const duration = weeklyWindow?.windowMinutes * 60000;
  const reset = weeklyWindow?.resetsAt * 1000;
  const start = Number.isFinite(reset) && duration > 0 ? reset - duration : null;
  const byModel = new Map();
  const threads = [];
  const completed = [];
  const quota = [];
  const childParents = new Map();
  const activeChildren = [];
  const samples = [];
  let complete = !filesCapped && start !== null && reset > now;

  for (const file of files) {
    const parentId = file.source?.subagent?.thread_spawn?.parent_thread_id;
    if (parentId && file.id) childParents.set(file.id, parentId);
    if (file.truncated && file.mtimeMs >= start && (!file.events.length || file.events[0].time > start)) complete = false;
    let active = file.visibleActive && file.truncated ? { id: file.id, model: null, input: 0, cachedInput: 0, output: 0, reasoning: 0, total: 0, usd: 0, partial: true } : null;
    let model = file.initialModel ?? null, previous = null, finishedAt = null;
    if (active) Object.assign(active, { model, effort: file.initialEffort });
    let turnId;
    const fingerprints = new Map();
    for (const event of file.events) {
      const data = event.data;
      if (!data) continue;
      if (event.type === "token_usage_record") {
        const identity = responseIdentity(data,file.id,turnId,fingerprints);
        if (active && identity) Object.assign(active,identity);
        continue;
      }
      if (event.type === "turn_context") {
        model = typeof data.model === "string" ? data.model : null;
        if (active) Object.assign(active, { model, effort: data.effort });
        continue;
      }
      if (event.type !== "event_msg") continue;
      if (data.type === "task_started") {
        turnId = data.turn_id;
        finishedAt = null;
        active = { id: file.id, model: null, input: 0, cachedInput: 0, output: 0, reasoning: 0, total: 0, usd: 0 };
        model = null;
      } else if (data.type === "task_complete" || data.type === "turn_aborted") {
        finishedAt = data.type === "task_complete" ? event.time : null;
        active = null;
      } else if (data.type === "token_count") {
        const current = data.info?.total_token_usage?.total_tokens;
        const usage = data.info?.last_token_usage;
        const gpt = weeklyGptModel(model);
        const window = gpt && [data.rate_limits?.primary, data.rate_limits?.secondary]
          .map(item => normalizeWindow(item, ""))
          .find(item => item && weeklyWindow && item.windowMinutes === weeklyWindow.windowMinutes && item.resetsAt === weeklyWindow.resetsAt && data.rate_limits?.limit_id === weeklyWindow.limitId);
        if (window && event.time >= now - 6 * 3600000 && event.time <= now) quota.push({ time: event.time, used: window.usedPercent });
        if (!usage || (Number.isFinite(current) && current === previous)) continue;
        if (Number.isFinite(current)) previous = current;
        const totals = tokenTotals(usage);
        const cost = requestCost(gpt || model, usage);
        if (gpt) samples.push({ time: event.time, model: gpt, total: totals.total, usd: cost });
        if (active) {
          active.model = model;
          addTokenTotals(active, totals);
          active.usd = active.usd === null || cost === null ? null : active.usd + cost;
        }
        if (gpt && start !== null && event.time >= start && event.time < reset) {
          const key = gpt;
          const item = byModel.get(key) || { model: key, total: 0, usd: 0 };
          item.total += totals.total;
          item.usd = item.usd === null || cost === null ? null : item.usd + cost;
          byModel.set(key, item);
        }
      }
    }
    if (parentId) {
      if (active && file.mtimeMs >= now - 1800000) activeChildren.push(active);
      continue;
    }
    if (file.id && file.source === "vscode" && !file.visibleActive && finishedAt && finishedAt >= now - 86400000) {
      completed.push({ id: file.id, finishedAt });
    }
    if (active && file.id && (file.visibleActive || (typeof file.source === "string" && file.mtimeMs >= now - 1800000))) {
      if (!/^(minimal|low|medium|high|xhigh|max|ultra|persistent)$/.test(active.effort)) active.effort = null;
      threads.push(active);
    }
  }
  const parents = new Map(threads.map(thread => [thread.id, thread]));
  for (const child of activeChildren) {
    let id = child.id;
    const visited = new Set();
    while (childParents.has(id) && !visited.has(id)) {
      visited.add(id);
      id = childParents.get(id);
    }
    const parent = parents.get(id);
    if (parent) parent.agentCount = (parent.agentCount || 0) + 1;
  }
  const total = threads.reduce((sum, item) => sum + item.total, 0);
  for (const item of threads) item.sharePercent = total > 0 ? 100 * item.total / total : null;
  quota.sort((a, b) => a.time - b.time);
  let etaSeconds = null;
  const first = quota[0], last = quota.at(-1);
  if (first && last && now - last.time <= 300000 && last.time - first.time >= 60000 && last.used > first.used &&
      weeklyWindow.remainingPercent > 0) {
    etaSeconds = weeklyWindow.remainingPercent * ((last.time - first.time) / 1000) / (last.used - first.used);
  }
  const used = weeklyWindow?.usedPercent;
  const delta = first && last && last.time - first.time >= 60000 ? last.used - first.used : 0;
  const sampleModels = new Map();
  if (delta > 0) for (const sample of samples) {
    if (sample.time <= first.time || sample.time > last.time) continue;
    const item = sampleModels.get(sample.model) || { total: 0, usd: 0 };
    item.total += sample.total;
    item.usd = item.usd === null || sample.usd === null ? null : item.usd + sample.usd;
    sampleModels.set(sample.model, item);
  }
  const models = [...byModel.values()].map(item => {
    const sample = sampleModels.get(item.model);
    return { ...item,
      estimatedTokens: complete && used > 0 ? item.total * 100 / used : sample ? sample.total * 100 / delta : null,
      estimatedUsd: complete && used > 0 ? (item.usd === null ? null : item.usd * 100 / used) :
        (sample?.usd != null ? sample.usd * 100 / delta : null),
    };
  });
  return { threads, completed: completed.sort((a, b) => b.finishedAt - a.finishedAt).slice(0, 20),
    childIds: [...childParents.keys()], etaSeconds, models, complete, weekStart: start, weekReset: reset,
    sample: delta > 0 ? { start: first.time, end: last.time, quotaPercent: delta, complete: false } : null,
    basis: "Local token_count snapshots. Incomplete weekly estimates extrapolate attributable model usage in the observed quota interval; omitted files or truncated logs can reduce the sample. ETA uses quota change over up to six hours." };

}

const MAX_HISTORY_FILES = 16000;
const MAX_HISTORY_BUCKETS = 64000;
const MAX_HISTORY_LINE_BYTES = 1024 * 1024;
const HISTORY_CHUNK_BYTES = 64 * 1024;
const HISTORY_RESCAN_MS = 10000;
const historyFields = ["input", "cachedInput", "cacheWrite", "output", "reasoning", "total",
  "usd", "inputUsd", "cachedUsd", "writeUsd", "outputUsd"];
const historyPriceFields = ["usd", "inputUsd", "cachedUsd", "writeUsd", "outputUsd"];

// Separate rolling seven-day windows by the reported reset, not calendar weeks.
// Concurrent sessions can report the same deadline several minutes apart.
const RESET_SKEW = 3600;
function quotaPeriod(periods, reset) {
  let row = periods.find(item => Math.abs(item.reset - reset) <= RESET_SKEW);
  if (!row) {
    row = { reset, used: 0, usd: 0, unknown: false };
    periods.push(row);
  }
  return row;
}

function weeklyTrend(files) {
  const periods = [];
  const entries = Array.from(files.values()).flatMap(item => item.weeks).sort((a,b) => b.reset - a.reset);
  for (const entry of entries) {
    if (periods.length >= 12 && entry.reset < periods.at(-1).reset - RESET_SKEW) break;
    const row = quotaPeriod(periods, entry.reset);
    row.used = Math.max(row.used, entry.used);
    row.usd += entry.usd;
    row.unknown ||= entry.unknown;
  }
  return periods.map(({ reset, used, usd, unknown }) => ({
    reset, used, usd: unknown || !usd ? null : usd,
    estimatedUsd: !unknown && usd > 0 && used > 0 ? usd * 100 / used : null,
  }));
}

// Scan all session dates outside the refresh path. Keep only counters and the
// read position for each file, so a growing rollout is never counted twice.
function createUsageHistory(codexHome) {
  const files = new Map();
  let latestFiles = new Map();
  const totals = new Map();
  let buckets = 0, revision = 0, snapshotRevision = -1, days = [], weeks = [];
  let loading = false, partial = false, scanPartial = false, scanDirectoryError = false;
  let nextScan = 0, stopped = false;
  const empty = (day, model) => Object.fromEntries([
    ["day", day], ["model", model], ["unknownPrice", 0], ...historyFields.map(key => [key, 0]),
  ]);
  const removeFile = item => {
    for (const [key, row] of item.buckets) {
      const total = totals.get(key);
      for (const field of historyFields) total[field] -= row[field];
      total.unknownPrice -= row.unknownPrice;
      if (--total.references === 0) totals.delete(key);
      buckets--;
    }
    revision++;
  };
  const markFilePartial = item => { item.partial = true; scanPartial = true; };
  const consume = (item, text) => {
    if (!/"(?:turn_context|task_started|token_count|UserMessage|AgentMessage)"/.test(text)) return true;
    let record;
    try { record = JSON.parse(text); } catch { return false; }
    const data = record?.payload;
    if (record.type === "event_msg" && data?.type === "item_completed") {
      const message = data.item;
      if (message?.type === "UserMessage" || message?.type === "AgentMessage") item.messageCount++;
      return true;
    }
    if (record.type === "turn_context") {
      if (typeof data?.model === "string" && data.model.length <= 256) item.model = data.model;
      else item.model = null;
      return true;
    }
    if ((record.type !== "event_msg" && record.type != null) || !data) return true;
    if (data.type === "task_started") {
      item.model = null;
      return true;
    }
    if (data.type !== "token_count") return true;
    const limits = data.rate_limits;
    const gpt = weeklyGptModel(item.model);
    const week = gpt && limits?.limit_id === "codex" && [limits.primary, limits.secondary].find(w =>
      w?.window_minutes === 10080 && Number.isSafeInteger(w.resets_at) &&
      Number.isFinite(w.used_percent) && w.used_percent >= 0 && w.used_percent <= 100);
    let period;
    if (week) {
      const remaining = week.resets_at - Date.parse(record.timestamp) / 1000;
      if (remaining >= -5 && remaining <= 604805) {
        if (item.weeks.length >= 64 && !item.weeks.some(row => Math.abs(row.reset - week.resets_at) <= RESET_SKEW)) {
          markFilePartial(item);
        } else {
          period = quotaPeriod(item.weeks, week.resets_at);
          if (week.used_percent > period.used) {
            period.used = week.used_percent;
            revision++;
          }
        }
      }
    }
    const usage = data.info?.last_token_usage;
    if (!usage || typeof usage !== "object") return true;
    const number = key => usage[key] == null ? 0 : usage[key];
    const input = number("input_tokens"), cachedInput = number("cached_input_tokens");
    const cacheWrite = number("cache_write_input_tokens"), output = number("output_tokens");
    const reasoning = number("reasoning_output_tokens");
    const sum = usage.total_tokens == null ? input + output : usage.total_tokens;
    if (![input, cachedInput, cacheWrite, output, reasoning, sum].every(n => Number.isSafeInteger(n) && n >= 0) ||
        cachedInput + cacheWrite > input || reasoning > output) {
      markFilePartial(item);
      return true;
    }
    const cumulative = data.info?.total_token_usage?.total_tokens;
    if (Number.isSafeInteger(cumulative) && cumulative >= 0) {
      if (cumulative === item.previous) return true;
      item.previous = cumulative;
      item.lastUsage = null;
    } else {
      // Without a cumulative total equal consecutive samples are ambiguous.
      const signature = [input, cachedInput, cacheWrite, output, reasoning, sum].join(":");
      markFilePartial(item);
      if (signature === item.lastUsage) return true;
      item.lastUsage = signature;
    }
    const day = typeof record.timestamp === "string" && record.timestamp
      ? localDayKey(record.timestamp) : null;
    if (!day) {
      markFilePartial(item);
      return true;
    }
    if (!input && !output && !sum) return true;
    const model = item.model || "unknown", key = day + "\0" + model;
    let row = item.buckets.get(key), aggregate = totals.get(key);
    if (!row) {
      if (buckets >= MAX_HISTORY_BUCKETS) {
        markFilePartial(item);
        return true;
      }
      row = empty(day, model);
      item.buckets.set(key, row);
      buckets++;
      if (!aggregate) {
        aggregate = { ...empty(day, model), references: 0 };
        totals.set(key, aggregate);
      }
      aggregate.references++;
    }
    const cost = requestCostParts(gpt || model, {
      input_tokens: input, cached_input_tokens: cachedInput, cache_write_input_tokens: cacheWrite,
      output_tokens: output,
    });
    const values = { input, cachedInput, cacheWrite, output, reasoning, total: sum, ...cost };
    if (period) {
      if (cost) period.usd += cost.usd;
      else period.unknown = true;
    }
    for (const target of [row, aggregate]) {
      for (const field of historyFields) target[field] += values[field] ?? 0;
      if (!cost) target.unknownPrice++;
    }
    revision++;
    return true;
  };
  const readFile = async (item, stat) => {
    const handle = await fs.open(item.path, "r");
    let position = item.offset, pending = Buffer.alloc(0), dropping = item.dropping;
    try {
      while (!stopped && position < stat.size) {
        const chunk = Buffer.allocUnsafe(Math.min(HISTORY_CHUNK_BYTES, stat.size - position));
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
        if (!bytesRead) break;
        const start = position;
        position += bytesRead;
        let data = chunk.subarray(0, bytesRead);
        if (dropping) {
          const newline = data.indexOf(10);
          if (newline < 0) {
            item.offset = position;
            continue;
          }
          item.offset = start + newline + 1;
          data = data.subarray(newline + 1);
          dropping = false;
        }
        pending = pending.length ? Buffer.concat([pending, data]) : data;
        let newline;
        while ((newline = pending.indexOf(10)) >= 0) {
          const line = pending.subarray(0, newline);
          if (line.length > MAX_HISTORY_LINE_BYTES) markFilePartial(item);
          else if (!consume(item, line.toString("utf8"))) markFilePartial(item);
          item.offset += newline + 1;
          pending = pending.subarray(newline + 1);
        }
        if (pending.length > MAX_HISTORY_LINE_BYTES) {
          markFilePartial(item);
          item.offset = position;
          pending = Buffer.alloc(0);
          dropping = true;
        }
      }
      if (!stopped && pending.length) {
        // A complete final JSON record need not end with a newline. Otherwise
        // reread only this unfinished line after the next append.
        const tail = pending.toString("utf8");
        try {
          JSON.parse(tail);
          if (!consume(item, tail)) markFilePartial(item);
          item.offset = position;
        } catch { /* An incomplete last line can be completed by the writer. */ }
      }
      item.dropping = dropping;
      item.size = stat.size;
      item.mtimeMs = stat.mtimeMs;
    } finally {
      await handle.close();
    }
  };
  async function* walk(root, depth) {
    let directory;
    try { directory = await fs.opendir(root); }
    catch (error) {
      if (error?.code !== "ENOENT") scanPartial = scanDirectoryError = true;
      return;
    }
    try {
      for await (const entry of directory) {
        if (stopped) return;
        const fullPath = path.join(root, entry.name);
        if (entry.isDirectory() && depth > 0) yield* walk(fullPath, depth - 1);
        else if (entry.isFile() && entry.name.endsWith(".jsonl")) yield fullPath;
      }
    } catch {
      scanPartial = scanDirectoryError = true;
    }
  }
  const scan = async () => {
    const seen = new Set();
    scanPartial = false;
    scanDirectoryError = false;
    for (const [root, depth] of [[path.join(codexHome, "sessions"), 4], [path.join(codexHome, "archived_sessions"), 1]]) {
      for await (const filePath of walk(root, depth)) {
        if (stopped) return;
        const id = /([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\.jsonl$/i.exec(filePath)?.[1]?.toLowerCase();
        const key = id || filePath;
        if (seen.has(key)) continue;
        let item = files.get(key);
        if (!item && files.size >= MAX_HISTORY_FILES) {
          scanPartial = true;
          continue;
        }
        seen.add(key);
        try {
          const stat = await fs.stat(filePath);
          if (!stat.isFile()) continue;
          if (item && (item.path !== filePath || stat.size < item.size ||
              (stat.size === item.size && stat.mtimeMs !== item.mtimeMs))) {
            removeFile(item);
            files.delete(key);
            item = null;
          }
          if (!item) {
            item = { path: filePath, offset: 0, size: -1, mtimeMs: -1, model: null,
              previous: null, lastUsage: null, dropping: false, partial: false, buckets: new Map(), weeks: [], messageCount: 0 };
            files.set(key, item);
          }
          if (stat.size !== item.size || stat.mtimeMs !== item.mtimeMs) await readFile(item, stat);
        } catch {
          scanPartial = true;
        }
      }
    }
    if (!scanDirectoryError) {
      for (const [key, item] of files) {
        if (seen.has(key)) continue;
        removeFile(item);
        files.delete(key);
      }
    }
    const latest = new Map();
    for (const item of files.values()) {
      const id = rolloutThread(item.path);
      if (id && (!latest.has(id) || latest.get(id).mtimeMs < item.mtimeMs)) latest.set(id,item);
    }
    latestFiles = latest;
    partial = scanPartial || [...files.values()].some(item => item.partial);
  };
  return {
    session(id) { return latestFiles.get(id) || files.get(id); },
    snapshot() {
      if (!stopped && !loading && Date.now() >= nextScan) {
        loading = true;
        void scan().catch(() => { partial = true; console.warn("[dream-skin] incomplete usage history"); }).finally(() => {
          loading = false;
          nextScan = Date.now() + HISTORY_RESCAN_MS;
        });
      }
      if (snapshotRevision !== revision) {
        const byDay = new Map();
        for (const row of totals.values()) {
          const model = { model: row.model };
          for (const field of historyFields) {
            model[field] = historyPriceFields.includes(field) && row.unknownPrice ? null : row[field];
          }
          if (!byDay.has(row.day)) byDay.set(row.day, []);
          byDay.get(row.day).push(model);
        }
        days = [...byDay].sort(([a], [b]) => b.localeCompare(a)).map(([day, models]) => ({
          day, models: models.sort((a, b) => b.total - a.total || a.model.localeCompare(b.model)),
        }));
        weeks = weeklyTrend(files);
        snapshotRevision = revision;
      }
      return { days, weeks, loading, partial: partial || scanPartial };
    },
    stop() { stopped = true; },
  };
}

export async function readLatestCodexUsage(codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), sessions, activeIds = new Set(), liveWindows) {
  const today = localDayKey(new Date());
  const aggregate = { input: 0, cachedInput: 0, output: 0, reasoning: 0, total: 0 };
  const seenDeltas = new Set();
  let latest = null;
  let latestLimits = null;
  let contextWindow = null;

  const entries = await usageFiles(codexHome);
  const analyticsFiles = [];
  for (const entry of entries) {
    const id = rolloutThread(entry.path);
    // usageFiles is newest first. Earlier segments still contribute history.
    if (sessions && id && !sessions.has(id)) sessions.set(id, entry);
    const records = await readUsageRecords(entry);
    const visibleActive = activeIds.has(id) && (!sessions || sessions.get(id) === entry);
    analyticsFiles.push({ id:id ?? null, mtimeMs:entry.mtimeMs, visibleActive, ...await analyticsRecords(entry,visibleActive) });
    if (!records.length) continue;
    const sorted = [...records].sort((a, b) => a.timestampMs - b.timestampMs);
    for (const item of sorted) {
      const payload = item.record.payload;
      if (!latest || item.timestampMs > latest.timestampMs) latest = item;
      const limits = payload?.rate_limits;
      if (limits && (!limits.limit_id || limits.limit_id === "codex") &&
          [limits.primary, limits.secondary].some(w => Number.isFinite(w?.used_percent)) &&
          (!latestLimits || item.timestampMs > latestLimits.timestampMs)) {
        latestLimits = item;
      }
      const candidateContext = Number(payload?.info?.model_context_window);
      if (Number.isFinite(candidateContext) && item.timestampMs >= (latest?.timestampMs ?? 0)) {
        contextWindow = candidateContext;
      }
    }

    let previousTotal = null;
    const todayRecords = sorted.filter((item) => {
      const current = item.record.payload?.info?.total_token_usage?.total_tokens;
      const duplicate = Number.isFinite(current) && current === previousTotal;
      if (Number.isFinite(current)) previousTotal = current;
      return localDayKey(item.timestampMs) === today && !duplicate;
    });
    if (!todayRecords.length) continue;
    let addedDelta = false;
    for (const item of todayRecords) {
      const usage = item.record.payload?.info?.last_token_usage;
      if (!usage || typeof usage !== "object") continue;
      const delta = tokenTotals(usage);
      const fingerprint = `${id?.toLowerCase() || entry.path}\0${item.timestampMs}\0${Object.values(delta).join(":")}`;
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
  const windows = liveWindows ?? (limits ? [
    normalizeWindow(limits.secondary, "Secondary"),
    normalizeWindow(limits.primary, "Primary"),
  ].filter(Boolean).sort((a, b) => (a.windowMinutes ?? Infinity) - (b.windowMinutes ?? Infinity)) : []);
  const weeklyWindow = windows.find(window => window.label === "7d");
  if (weeklyWindow) weeklyWindow.limitId = liveWindows?.length ? "codex" : limits?.limit_id;
  const analytics = summarizeAnalytics(analyticsFiles, weeklyWindow, Date.now(), entries.length >= MAX_USAGE_FILES);
  const selectedPaths = new Set(entries.map(entry => entry.path));
  for (const key of usageRecordCache.keys()) if (!selectedPaths.has(key)) usageRecordCache.delete(key);
  for (const key of analyticsCache.keys()) if (!selectedPaths.has(key)) analyticsCache.delete(key);
  return {
    capturedAt: latest ? String(latest.record.timestamp || new Date(latest.timestampMs).toISOString()) : null,
    planType: typeof limits?.plan_type === "string" ? limits.plan_type : null,
    analytics,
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

// Keys never enter the renderer or Node process. The native manager returns
// only bounded, numeric quota windows from the fixed OpenCode Go endpoint.
async function openCodeAllowances() {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA ||
      !await exists(path.join(process.env.LOCALAPPDATA, "CodexDreamSkin", "opencode-go.dat"))) return [];
  const manager = path.resolve(scriptsRoot, "../assets/theme-manager/DreamSkin.ThemeManager.exe");
  if ((await fs.realpath(manager)).toLowerCase() !== manager.toLowerCase()) throw new Error("Invalid manager path");
  const { stdout } = await execFileAsync(manager, ["--opencode-quota"],
    { windowsHide: true, timeout: 20000, maxBuffer: 16384 });
  const rows = JSON.parse(stdout);
  if (!Array.isArray(rows) || rows.length > 8) throw new Error("Invalid account list");
  return rows.map(windows => {
    if (!Array.isArray(windows) || windows.length > 3) throw new Error("Invalid quota windows");
    return { windows: windows.map(({ label, remaining, resetsAt }) => {
      if (!["5h", "7d", "月"].includes(label) || !Number.isFinite(remaining) || remaining < 0 || remaining > 100 ||
          !(resetsAt === null || Number.isSafeInteger(resetsAt))) throw new Error("Invalid quota data");
      return { label, remaining, resetsAt };
    }) };
  });
}

// Aggregate the monthly allowance across every configured account. Each
// account contributes equal monthly capacity, so the combined remaining
// percentage is total remaining points divided by total capacity. Failed
// accounts are reported as missing rather than silently counted as zero.
export function summarizeOpenCodeMonthly(rows) {
  if (!Array.isArray(rows)) return null;
  const monthly = [];
  for (const row of rows) {
    const windows = Array.isArray(row?.windows) ? row.windows : [];
    const month = windows.find((item) => item?.label === "月");
    if (month && Number.isFinite(Number(month.remaining))) {
      monthly.push(Math.max(0, Math.min(100, Number(month.remaining))));
    }
  }
  const sumRemainingPercent = Math.round(monthly.reduce((sum, value) => sum + value, 0) * 10) / 10;
  const capacityPercent = monthly.length * 100;
  const remainingPercent = monthly.length ? Math.round((sumRemainingPercent / monthly.length) * 10) / 10 : null;
  return {
    configured: rows.length,
    reporting: monthly.length,
    sumRemainingPercent,
    capacityPercent,
    remainingPercent,
    usedPercent: remainingPercent == null ? null : Math.round((100 - remainingPercent) * 10) / 10,
  };
}

// Only persist IDs of desktop turns that were running at the last heartbeat.
// A generic turn_aborted/interrupted event is also used by the Stop button,
// so it must never authorize an automatic send on its own.
const recoveryId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function unfinishedDesktopTurn(text, id) {
  let turn = null, waiting = false;
  for (const line of text.split("\n")) {
    if (!line.includes('"event_msg"') && !line.includes('"response_item"')) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    const d = r.payload;
    if (!d) continue;
    if (r.type === "response_item") {
      if (d.type === "function_call" && /request_user_input|request_permission/.test(d.name)) waiting = true;
      if (d.type === "message" && d.phase === "final_answer") turn = null;
      continue;
    }
    if (r.type !== "event_msg") continue;
    if (d.type === "task_started") {
      turn = d.turn_id;
      waiting = false;
    } else if (["task_complete", "turn_aborted", "error", "shutdown_complete"].includes(d.type)) {
      turn = null;
      waiting = true;
    } else if (d.type === "item_completed" && d.thread_id === id) {
      if (d.item?.type === "UserMessage") waiting = false;
      if (d.item?.phase === "final_answer") { turn = null; waiting = true; }
      else if (!waiting) turn = d.turn_id;
    } else if (/request_user_input|approval_request/.test(d.type)) waiting = true;
  }
  return !waiting && recoveryId.test(turn) ? turn : null;
}

async function recoveryTurn(entry, id) {
  if (!entry || !recoveryId.test(id) || !entry.path.toLowerCase().endsWith(id + ".jsonl")) return null;
  const stat = await fs.lstat(entry.path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 2) return null;
  const head = await fs.open(entry.path, "r");
  let meta;
  try {
    const buffer = Buffer.alloc(Math.min(stat.size, 256 * 1024));
    const { bytesRead } = await head.read(buffer, 0, buffer.length, 0);
    try { meta = JSON.parse(buffer.subarray(0, bytesRead).toString().split("\n")[0]).payload; }
    catch { return null; }
  } finally { await head.close(); }
  if (meta?.originator !== "Codex Desktop" || meta.source !== "vscode" || meta.id !== id || meta.parent_thread_id) return null;
  const text = await readTail({ ...entry, size: stat.size }, MAX_USAGE_TAIL_BYTES);
  if (!text.endsWith("\n")) return null;
  return unfinishedDesktopTurn(text, id);
}

export async function captureDesktopTurns(ids, codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), since = 0, cache = new Map()) {
  const result = [];
  for (const entry of await usageFiles(codexHome)) {
    if (entry.path.includes("archived_sessions")) continue;
    const id = entry.path.slice(-42, -6).toLowerCase();
    if (ids && !ids.has(id)) continue;
    if (!recoveryId.test(id)) continue;
    let sample = cache.get(id);
    if (!sample || sample.size !== entry.size || sample.mtime !== entry.mtimeMs) {
      // A Windows writer can hold mtime unchanged. Require actual activity
      // during this desktop's lifetime, not just a recent file timestamp.
      const tail = await readTail(entry, 65536);
      const last = tail.trimEnd().split("\n").at(-1);
      let time;
      try { time = Date.parse(JSON.parse(last).timestamp); } catch { continue; }
      const turn = Number.isFinite(time) && time >= since && time <= Date.now()
        ? await recoveryTurn(entry, id) : null;
      sample = { size: entry.size, mtime: entry.mtimeMs, turn };
      cache.set(id, sample);
    }
    if (sample.turn) result.push({ id, turn: sample.turn });
  }
  return result;
}

// The tray starts this reader only for a verified, non-CDP Store desktop.
// Never connect to the UI or send a prompt from the ordinary desktop.
async function observePlainDesktop(pid, startedAt, trayPid) {
  const state = path.join(process.env.LOCALAPPDATA, "CodexDreamSkin");
  const file = path.join(state, "desktop-turns.json.plain");
  const cache = new Map();
  let signature, savedAt = 0;
  const alive = () => {
    try { process.kill(pid, 0); process.kill(trayPid, 0); return true; }
    catch (error) { if (error.code === "ESRCH") return false; throw error; }
  };
  while (alive()) {
    const rows = await captureDesktopTurns(null, undefined, startedAt, cache);
    const at = Date.now();
    const current = JSON.stringify(rows);
    if (!alive()) break;
    if (signature !== current || at - savedAt >= 60000) {
      const temp = file + "." + randomBytes(12).toString("hex") + ".tmp";
      await fs.writeFile(temp, JSON.stringify({ version: 2, browserId: "plain", at, rows, pending: [] }),
        { flag: "wx", mode: 0o600 });
      await fs.rename(temp, file);
      signature = current;
      savedAt = at;
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === "--observe-plain") {
  const args = process.argv.slice(3).map(Number);
  if (args.length !== 3 || args.some(v => !Number.isSafeInteger(v) || v <= 0)) throw new Error("Invalid desktop identity");
  await observePlainDesktop(...args);
}

// Never infer a quota increase from a missing window, a plan switch or a
// different account. Only the official client's live 7-day meter can trigger.
export function weeklyReading(result) {
  const limits = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  const window = [limits?.primary, limits?.secondary].find(w => w?.windowDurationMins === 10080);
  if (limits?.limitId !== "codex" || !window || !Number.isFinite(window.usedPercent) ||
      window.usedPercent < 0 || window.usedPercent > 100 || !Number.isSafeInteger(window.resetsAt) ||
      typeof result.accountId !== "string" || !result.accountId) return null;
  const account = createHash("sha256").update(JSON.stringify([result.accountId, limits.planType])).digest("hex");
  const windows = [limits.primary, limits.secondary].filter(w =>
    [300,10080].includes(w?.windowDurationMins) && Number.isFinite(w.usedPercent) &&
    w.usedPercent >= 0 && w.usedPercent <= 100 && Number.isSafeInteger(w.resetsAt))
    .map(w => normalizeWindow({ used_percent:w.usedPercent, window_minutes:w.windowDurationMins,
      resets_at:w.resetsAt })).sort((a,b) => a.windowMinutes - b.windowMinutes);
  return { account, remaining: 100 - window.usedPercent, reset: window.resetsAt, windows };
}

export function weeklyRise(previous, current) {
  return !!current && previous?.account === current.account &&
    Number.isFinite(previous.remaining) && previous.remaining >= 0 &&
    Number.isSafeInteger(previous.reset) && current.reset >= previous.reset - 5 &&
    ((current.remaining === 100 && (previous.remaining < 100 || current.reset - previous.reset > 86400)) ||
      current.remaining - previous.remaining >= 1);
}

export async function withQuotaClient(executable, root, run) {
  const child = spawn(executable, ["app-server", "--listen", "stdio://"], {
    cwd: root, windowsHide: true, stdio: ["pipe", "pipe", "ignore"],
  });
  const pending = new Map();
  let seq = 0, buffer = "", finished, activeId, replied = false, timedOut = false, failureKind;
  const fail = () => {
    for (const p of pending.values()) p.reject(new Error("Quota client unavailable"));
    pending.clear();
    finished?.("unconfirmed");
  };
  const timeout = setTimeout(() => { timedOut = true; fail(); child.kill(); }, 120000);
  child.once("error", fail);
  child.once("exit", () => { clearTimeout(timeout); fail(); });
  child.stdin.on("error", fail);
  const send = message => child.stdin.write(JSON.stringify(message) + "\n");
  const ask = (method, params) => new Promise((resolve, reject) => {
    if (child.exitCode !== null || !child.stdin.writable) return reject(new Error("Quota client stopped"));
    const id = ++seq;
    pending.set(id, { resolve, reject });
    send({ id, method, params });
  });
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    buffer += chunk;
    if (buffer.length > 1024 * 1024) { fail(); child.kill(); return; }
    let end;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      let msg;
      try { msg = JSON.parse(line); } catch { fail(); child.kill(); return; }
      if (msg?.method === "item/completed" && msg.params?.threadId === activeId &&
          msg.params.item?.type === "agentMessage") {
        replied = /^OK[.!]?$/i.test(msg.params.item.text?.trim());
      } else if (msg?.method === "turn/completed" && msg.params?.threadId === activeId) {
        const turn = msg.params.turn;
        const code = turn?.error?.codexErrorInfo;
        failureKind = typeof code === "string" && /^[a-zA-Z]{1,48}$/.test(code) ? code : "unknown";
        finished?.(turn?.status === "completed" ? "completed" :
          turn?.status === "failed" && !replied ? "turn_failed" : "unconfirmed");
      } else if (msg?.method && msg.id != null) {
        send({ id: msg.id, error: { code: -32601, message: "Unsupported request" } });
      } else if (pending.has(msg?.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(Object.assign(new Error("Quota request failed"), {rpcCode:msg.error.code}));
        else p.resolve(msg.result);
      }
    }
  });
  try {
    await ask("initialize", { clientInfo: { name:"dream_skin", version:"1.6.1" }, capabilities:{ experimentalApi:true } });
    send({ method:"initialized" });
    const read = async () => weeklyReading(await ask("account/rateLimits/read", {}));
    const probe = async (account, enabled = () => true) => {
      // The desktop provider may be "openai" even for a third-party model.
      const model = "gpt-6.3-astra";
      let stage = "thread_start";
      replied = false;
      activeId = null;
      try {
        const start = await ask("thread/start", {
          modelProvider:"openai", model, ephemeral:true, approvalPolicy:"never", sandbox:"read-only",
          config:{ project_doc_max_bytes:0 }, baseInstructions:"Reply with OK only. Do not use tools or access files.",
        });
        activeId = start?.thread?.id;
        stage = "thread_check";
        if (!recoveryId.test(activeId) || start.thread.ephemeral !== true || start.thread.path ||
            start.modelProvider !== "openai" || start.model !== model) throw new Error("Unexpected quota thread");
        stage = "account_check";
        if ((await read())?.account !== account || !await enabled()) throw new Error("Quota probe no longer authorized");
        const complete = new Promise(resolve => { finished = resolve; });
        stage = "turn_start";
        await ask("turn/start", { threadId:activeId, input:[{ type:"text", text:"Reply OK.", text_elements:[] }], effort:"low" });
        stage = await complete;
        if (stage !== "completed") throw new Error("Quota turn not confirmed");
      } catch (error) {
        error.stage = stage;
        if (stage === "turn_failed") error.failureKind = failureKind;
        error.timedOut = timedOut;
        throw error;
      } finally {
        finished = null;
        if (recoveryId.test(activeId)) {
          try { await ask("thread/unsubscribe", { threadId:activeId }); }
          catch { console.warn("[dream-skin] quota thread release unconfirmed"); }
        }
      }
      let after;
      try { after = await read(); }
      catch { console.warn("[dream-skin] quota refresh after completion unavailable"); }
      return { ...after, replied, model };
    };
    return await run(read, probe, ask);
  } finally {
    child.stdin.end();
  }
}

export async function copyHandoffGoal(ask, sourceId, targetId, original) {
  const get = async threadId => (await ask("thread/goal/get", { threadId })).goal;
  const source = await get(sourceId);
  if (!source || source.threadId !== sourceId || source.objective !== original.objective ||
      source.tokenBudget !== original.tokenBudget || (source.status !== original.status &&
      !(original.status === "active" && source.status === "paused"))) return false;
  const tokenBudget = source.tokenBudget == null ? null : source.tokenBudget - source.tokensUsed;
  if (tokenBudget !== null && (!Number.isSafeInteger(tokenBudget) || tokenBudget <= 0)) return false;
  const matches = goal => goal?.threadId === targetId && goal.objective === original.objective &&
    goal.status === original.status && (goal.tokenBudget ?? null) === tokenBudget;
  // The desktop can acknowledge the first message before the new thread
  // becomes readable by another app-server process. Retry reads only.
  let existing;
  for (let attempt = 0; attempt < 6; attempt++) {
    try { existing = await get(targetId); break; }
    catch (error) {
      if (error.rpcCode !== -32600 || attempt === 5) throw error;
      await new Promise(resolve => setTimeout(resolve,250));
    }
  }
  if (existing !== null) return matches(existing);
  await ask("thread/goal/set", { threadId:targetId, objective:original.objective,
    status:original.status, tokenBudget, origin:"automatic" });
  return matches(await get(targetId));
}

function goalHandoffClient(executable, root) {
  let pending;
  return async (sourceId, targetId) => {
    if (!executable || !recoveryId.test(sourceId) ||
        (targetId && (!recoveryId.test(targetId) || sourceId === targetId))) return "failed";
    const saved = pending;
    pending = null;
    return withQuotaClient(executable,root,async (_read,_probe,ask) => {
      if (!targetId) {
        const { goal } = await ask("thread/goal/get",{threadId:sourceId});
        if (goal === null) return "none";
        if (goal?.threadId !== sourceId || !goal.objective?.trim()) return "failed";
        pending = goal;
        return "ready";
      }
      if (saved?.threadId !== sourceId) return "failed";
      return await copyHandoffGoal(ask,sourceId,targetId,saved) ? "copied" : "failed";
    });
  };
}

export const PROMPT_OPTIMIZER_INSTRUCTIONS = [
  "你是专业的提示词编辑。只输出最终提示词正文，不执行任务，不写前言、标题、总结，不得出现“主人”“猫猫酱”等称呼。",
  "逐项编号，从 1. 开始连续递增，每项单独一行，即使只有一项也编号。每条只写一项独立要求，合并同义内容，不分栏目重复目标。",
  "保留原意、强制性表述、禁止项、条件、数字、术语及示例。补全省略的对象和可观察的验收结果，直接写入对应条目。每项用简短祈使句，不堆砌实现细节。",
  "区分两种模糊需求。意图清楚时具体化，如“切换快点”写成“切换后立即刷新内容，不残留上一项数据”。不得编造数值、技术栈、权限或新功能。",
  "缺少会改变方案的关键信息、存在冲突或引用未提供的上文时，必须在末尾编号写“待确认”并给出具体问题，最多两条。禁止猜测或设默认值。例如“范围按之前说的”应写“待确认：范围是当前项目还是全部项目？”信息充分则不提问。",
].join("\n");

export function numberOptimizerItems(text) {
  let index = 0, fence = "";
  const lines = [];
  for (const line of text.split("\n")) {
    const marker = line.trimStart().match(/^`{3,}|^~{3,}/)?.[0];
    if (fence || marker) {
      if (!fence) fence = marker;
      else if (marker?.startsWith(fence)) fence = "";
      lines.push(line);
      continue;
    }
    if (!line.trim()) continue;
    if (index && /^(?:\s{2,}|\t|[>|])/.test(line)) {
      lines.push(line);
      continue;
    }
    const item = line.trim().replace(/^(?:[-*•]\s+|[（(]\d+[）)]\s*|\d+(?:[、）)]|[.．](?![\dA-Za-z]))\s*)/u,"");
    if (item) lines.push(++index + ". " + item);
  }
  return lines.join("\n");
}

const OPTIMIZER_SALUTATION_PREFIX = /^(?:(?:好的|收到|明白|当然|可以|没问题)[\s,，。.!！:：~～]*(?:主人|猫猫酱)[\s,，。.!！:：~～♥❤💚✨\uFE0F]*|(?:主人|猫猫酱)[\s,，。.!！:：~～♥❤💚✨\uFE0F]*)/u;
const OPTIMIZER_META_PREFIX_FINAL = /^(?:(?:好的|收到|明白|当然|没问题)[\s,，。.!！:：~～]*)?(?:(?:以下是|下面是|这是|这里(?:是|为))(?:(?:为你|给你|帮您|帮你|为您))?(?:整理|优化|改写|润色)(?:后|好)?的?(?:提示词|文本|内容|结果|版本)?(?:正文)?(?:如下)?|(?:优化|改写|整理|润色)(?:后|好)?的?(?:提示词|文本|内容|结果|版本)(?:正文)?(?:如下)?)\s*(?:[:：\n]|$)/u;
const OPTIMIZER_META_PREFIX_PARTIAL = /^(?:(?:好的|收到|明白|当然|没问题)[\s,，。.!！:：~～]*)?(?:(?:以下是|下面是|这是|这里(?:是|为))(?:(?:为你|给你|帮您|帮你|为您))?(?:整理|优化|改写|润色)(?:后|好)?的?(?:提示词|文本|内容|结果|版本)?(?:正文)?(?:如下)?|(?:优化|改写|整理|润色)(?:后|好)?的?(?:提示词|文本|内容|结果|版本)(?:正文)?(?:如下)?)\s*[:：\n]/u;
const OPTIMIZER_ACK_ONLY = /^(?:好的|收到|明白|当然|没问题)[\s,，。.!！:：~～]*$/u;
const OPTIMIZER_HOLD_PREFIXES = [
  "主人", "猫猫酱", "好的", "收到", "明白", "当然", "可以", "没问题",
  "以下是", "下面是", "这是", "这里", "优化", "改写", "整理", "润色",
];

export function cleanOptimizerOutput(value, options = {}) {
  const partial = Boolean(options?.partial);
  let text = String(value ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trimStart();
  if (!text) return "";
  if (!partial) text = text.trimEnd();

  let lines = text.split("\n");
  if (/^```[A-Za-z0-9_+.-]*\s*$/u.test(lines[0])) {
    if (partial) {
      lines.shift();
    } else if (lines.length > 1 && /^```\s*$/u.test(lines[lines.length - 1].trim())) {
      lines.shift();
      lines.pop();
    }
  }
  text = lines.join("\n").trimStart();

  for (let pass = 0; pass < 4; pass += 1) {
    const salutation = text.match(OPTIMIZER_SALUTATION_PREFIX);
    if (salutation) {
      text = text.slice(salutation[0].length).trimStart();
      continue;
    }
    const meta = text.match(partial ? OPTIMIZER_META_PREFIX_PARTIAL : OPTIMIZER_META_PREFIX_FINAL);
    if (meta) {
      text = text.slice(meta[0].length).trimStart();
      continue;
    }
    if (partial && (OPTIMIZER_ACK_ONLY.test(text) || OPTIMIZER_HOLD_PREFIXES.some(prefix => prefix.startsWith(text)))) {
      return "";
    }
    break;
  }
  lines = text.split("\n");
  if (/^```[A-Za-z0-9_+.-]*\s*$/u.test(lines[0] || "")) {
    if (partial) {
      lines.shift();
    } else if (lines.length > 1 && /^```\s*$/u.test(lines[lines.length - 1].trim())) {
      lines.shift();
      lines.pop();
    }
  }
  text = lines.join("\n").trimStart();
  return partial ? text : numberOptimizerItems(text.trim());
}

export function weeklyMonitor(root, client, active, connect = withQuotaClient) {
  const optIn = path.join(root, "weekly-probe.enabled");
  const file = path.join(root, "weekly-probe.json");
  let busy = false, next = 0, lastHint, status = null, windows = [], wasEnabled = false;
  const enabled = async () => {
    if (!active() || !await exists(optIn)) return false;
    const stat = await fs.lstat(optIn);
    return stat.isFile() && stat.size === 1 && (await readBoundedText(optIn, 1)) === "\x01";
  };
  const save = async value => {
    const tmp = file + "." + randomBytes(8).toString("hex") + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(value), { flag:"wx", mode:0o600 });
    await fs.rename(tmp, file);
  };
  return {
    get status() { return status; },
    get windows() { return windows.filter(w => w.resetsAt * 1000 > Date.now()); },
    async tick(hint) {
      if (busy || !client || !active()) return;
      busy = true;
      try {
        const optedIn = await enabled();
        if (optedIn !== wasEnabled) { next = 0; wasEnabled = optedIn; }
        if (!optedIn) status = null;
        const changed = Number.isFinite(hint) && hint !== lastHint;
        if (Number.isFinite(hint)) lastHint = hint;
        if (!changed && Date.now() < next) return;
        next = Date.now() + 60000;
        const saved = optedIn && await exists(file) ? JSON.parse(await readBoundedText(file, 2048)) : null;
        await connect(client, root, async (read, probe) => {
          const current = await read();
          if (!current) throw new Error("Missing Codex week");
          windows = current.windows;
          if (!optedIn) return;
          const same = saved?.account === current.account;
          const sent = same && Number.isFinite(saved.sent) ? saved.sent : 0;
          const retry = same && saved.result === "failed" && Number.isSafeInteger(saved.sent) &&
            ["turn_failed", "thread_start"].includes(saved.probeInfo?.stage) &&
            !saved.probeInfo.timedOut && current.remaining > 0 &&
            Math.abs(saved.reset - current.reset) < 60 && (saved.probeInfo.attempt || 1) < 3 &&
            Date.now() - sent >= (saved.probeInfo.attempt === 2 ? 900000 : 120000);
          const trigger = retry || (weeklyRise(saved, current) && Date.now() - sent >= 60000);
          status = { remaining:current.remaining, result:same ? saved.result : "baseline", sent,
            probeInfo:same ? saved.probeInfo : undefined };
          if (trigger && await enabled()) {
            // Commit the observed rise before sending. Never retry a possibly billed turn.
            status.sent = Date.now();
            status.result = "sending";
            status.probeInfo = { before:current.remaining, attempt:retry ? (saved.probeInfo.attempt || 1) + 1 : 1 };
            await save({ ...current, ...status });
            let after;
            try {
              try { after = await probe(current.account, enabled); }
              catch (error) {
                if (error.stage !== "thread_start" || error.timedOut || !await enabled()) throw error;
                status.probeInfo.retried = true;
                after = await probe(current.account, enabled);
              }
              status.probeInfo.replied = after?.replied;
              if (after?.account === current.account) status.probeInfo.after = after.remaining;
              status.result = after?.account === current.account && after.remaining < current.remaining ? "decreased" : "completed";
            } catch (error) {
              status.result = "failed";
              status.probeInfo.stage = error.stage || "unknown";
              if (error.failureKind) status.probeInfo.failureKind = error.failureKind;
              if (Number.isInteger(error.rpcCode)) status.probeInfo.rpcCode = error.rpcCode;
              if (error.timedOut) status.probeInfo.timedOut = true;
              if (!error.timedOut && ["turn_failed","thread_start"].includes(error.stage) &&
                  status.probeInfo.attempt < 3) {
                status.probeInfo.retryAt = status.sent + (status.probeInfo.attempt === 2 ? 900000 : 120000);
              }
              console.warn("[dream-skin] weekly quota probe failed at", status.probeInfo.stage);
            }
            const final = after?.account === current.account ? after : current;
            windows = final.windows;
            status.remaining = final.remaining;
            await save({ ...final, ...status });
          } else if (!same || current.remaining !== saved.remaining || current.reset !== saved.reset) {
            await save({ ...current, ...status });
          }
        });
      } catch {
        windows = [];
        status = wasEnabled ? { result:"unavailable" } : null;
        console.warn("[dream-skin] weekly quota check unavailable");
      } finally { busy = false; }
    },
  };
}

async function subscriptionSettings() {
  if (!process.env.LOCALAPPDATA) return null;
  const file = path.join(process.env.LOCALAPPDATA, "CodexDreamSkin", "subscription.json");
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Invalid subscription settings");
    const { go, goTokens, chat, units, day, astra } = JSON.parse(await readBoundedText(file, 1024));
    if (![go, chat, units].every(n => Number.isFinite(n) && n > 0 && n <= 1000000) ||
        typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Invalid subscription settings");
    if (goTokens !== undefined && (!Number.isSafeInteger(goTokens) || goTokens <= 0)) throw new Error("Invalid Go reference");
    if (astra === undefined) return { go, goTokens, chat, units, day };
    if (!Number.isFinite(astra?.cost) || astra.cost <= 0 || !Number.isSafeInteger(astra.tokens) ||
        astra.tokens <= 0 || typeof astra.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(astra.day)) {
      throw new Error("Invalid Astra reference");
    }
    return { go, goTokens, chat, units, day, astra: { day:astra.day, cost:astra.cost, tokens:astra.tokens } };
  } catch (error) {
    if (error.code !== "ENOENT") console.warn("[dream-skin] invalid local subscription settings");
    return null;
  }
}

export async function createLocalRuntimeBridge(options = {}) {
  const subscription = options.codexHome ? null : await subscriptionSettings();
  const catalog = await discoverWallpaperEngineCatalog();
  let sessions = new Map();
  const selectedTurns = new Map();
  const selectedReads = new Map();
  const codexHome = options.codexHome || process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const history = createUsageHistory(codexHome);
  const readRoute = magpieRouteReader(path.join(os.homedir(),".config","magpie","usage.jsonl"));
  let nextQuotaCheck = 0, openCode = null;
  const weekly = options.quotaClient && process.platform === "win32"
    ? weeklyMonitor(path.join(process.env.LOCALAPPDATA, "CodexDreamSkin"), options.quotaClient, options.active) : null;
  const refreshUsage = async (activeIds = new Set(), hint = null) => {
    const daily = history.snapshot();
    if (!options.codexHome && Date.now() >= nextQuotaCheck) {
      nextQuotaCheck = Date.now() + 60000;
      openCodeAllowances().then(rows => { openCode = rows; }, () => {
        openCode = null;
        console.warn("[dream-skin] OpenCode Go allowance unavailable");
      });
    }
    const nextSessions = new Map();
    const snapshot = await readLatestCodexUsage(options.codexHome, nextSessions, activeIds, weekly?.windows);
    const today = daily.days.find(d => d.day === snapshot.tokens.day);
    if (today) {
      for (const field of ["input","output","cachedInput","cacheWrite","reasoning","total"]) {
        snapshot.tokens[field] = today.models.reduce((sum,m) => sum + m[field],0);
      }
    }
    sessions = nextSessions;
    if (weekly && sessionsInitialized) void weekly.tick(hint);
    return { ...snapshot, history: daily, subscription, openCode, openCodeMonthly: summarizeOpenCodeMonthly(openCode), weeklyProbe: weekly?.status };
  };
  let sessionsInitialized = false;
  let usage = null;
  try {
    usage = await refreshUsage();
  } catch {
    console.error("[dream-skin] local usage snapshot unavailable during startup");
  }
  const token = randomBytes(24).toString("base64url");
  sessionsInitialized = true;
  const pauseBinding = `__CODEX_DREAM_SKIN_PAUSE_${randomBytes(16).toString("hex")}`;
  const goalBinding = options.quotaClient ? `__CODEX_DREAM_SKIN_GOAL_${randomBytes(16).toString("hex")}` : null;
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
      control: {
        pauseBinding,
        goalBinding,
      },
      wallpaperEngine: {
        detected: publicCatalog.length,
        catalog: publicCatalog,
      },
      usage,
    },
    refreshUsage,
    goalHandoff:goalHandoffClient(options.quotaClient,codexHome),
    hasSession: id => sessions.has(id),
    async recoveryTurn(id) {
      return recoveryTurn(sessions.get(id), id);
    },
    async turnUsage(id) {
      if (typeof id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) return null;
      const key = id.toLowerCase();
      if (selectedReads.has(key)) return selectedReads.get(key);
      const pending = (async () => {
        let entry = sessions.get(key) || history.session(key);
        if (!entry) {
          const home = options.codexHome || process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
          entry = (await usageFiles(home)).find(file => rolloutThread(file.path) === key);
          if (!entry) return null;
          sessions.set(key, entry);
        }
        try {
          const turn = await readSelectedTurn(entry, selectedTurns, key);
          const route = await readRoute(key,selectedTurns.get(entry.path)?.state);
          const segment = history.session(key);
          return turn && { ...turn, route, messageCount:segment?.path === entry.path ? segment.messageCount : null };
        }
        catch (error) {
          if (error?.code !== "ENOENT") throw error;
          sessions.delete(key);
          selectedTurns.delete(entry.path);
          return null;
        }
      })();
      selectedReads.set(key, pending);
      try { return await pending; } finally { selectedReads.delete(key); }
    },
    close: () => {
      history.stop();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

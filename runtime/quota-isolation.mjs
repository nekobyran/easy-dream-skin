// Canonical cross-platform provider resolution and persisted quota-isolation
// settings/status helpers. Never reads or emits API keys, tokens or headers.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const QUOTA_ISOLATION_DEFAULTS = Object.freeze({
  enabled: true,
  hideBlockingDialogs: true,
  hidePurchaseBanners: true,
  repairThirdPartyLock: true,
  preserveNonReasoning: true,
});

const MAX_SETTINGS_BYTES = 8192;
const MAX_CONFIG_BYTES = 256 * 1024;
const MAX_STATUS_BYTES = 32 * 1024;
const MAX_MODELS_BYTES = 512 * 1024;
const MAX_MODELS = 256;
const OFFICIAL_OWNERS = new Set(["openai", "codex"]);

const safeBoolean = (value, fallback) => typeof value === "boolean" ? value : fallback;
const pick = (value, ...keys) => {
  for (const key of keys) {
    if (value && typeof value === "object" && key in value) return value[key];
  }
  return undefined;
};

export function normalizeQuotaIsolationSettings(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    enabled: safeBoolean(pick(source, "enabled", "Enabled", "QuotaIsolationEnabled"), QUOTA_ISOLATION_DEFAULTS.enabled),
    hideBlockingDialogs: safeBoolean(pick(source,
      "hideBlockingDialogs", "HideBlockingDialogs", "QuotaIsolationHideDialogs"), QUOTA_ISOLATION_DEFAULTS.hideBlockingDialogs),
    hidePurchaseBanners: safeBoolean(pick(source,
      "hidePurchaseBanners", "HidePurchaseBanners", "QuotaIsolationHideBanners"), QUOTA_ISOLATION_DEFAULTS.hidePurchaseBanners),
    repairThirdPartyLock: safeBoolean(pick(source,
      "repairThirdPartyLock", "RepairThirdPartyLock", "QuotaIsolationRepairLock"), QUOTA_ISOLATION_DEFAULTS.repairThirdPartyLock),
    preserveNonReasoning: safeBoolean(pick(source,
      "preserveNonReasoning", "PreserveNonReasoning", "QuotaIsolationPreserveNonReasoning"), QUOTA_ISOLATION_DEFAULTS.preserveNonReasoning),
  };
}

async function readBoundedRegularFile(filePath, maxBytes) {
  try {
    const stat = await fs.lstat(filePath);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) return null;
    return await fs.readFile(filePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

export async function readQuotaIsolationSettings(stateRoot) {
  const filePath = path.join(stateRoot, "client-settings.json");
  const text = await readBoundedRegularFile(filePath, MAX_SETTINGS_BYTES);
  if (text == null) return { settings: { ...QUOTA_ISOLATION_DEFAULTS }, exists: false, error: null };
  try {
    return { settings: normalizeQuotaIsolationSettings(JSON.parse(text)), exists: true, error: null };
  } catch {
    return { settings: { ...QUOTA_ISOLATION_DEFAULTS }, exists: true, error: "invalid client settings" };
  }
}

function stripTomlComment(line) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote === '"') {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') quote = null;
    } else if (quote === "'") {
      if (ch === "'") quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "#") {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseTomlString(raw) {
  const value = String(raw || "").trim();
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    try { return JSON.parse(value); } catch { return value.slice(1, -1); }
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) return value.slice(1, -1);
  return null;
}

// Only extracts non-secret routing fields. Bearer tokens, headers and other
// credential-like keys are deliberately never read into the result.
export function parseCodexConfig(text) {
  const result = {
    model: null,
    modelProvider: null,
    openaiBaseUrl: null,
    modelCatalogJson: null,
    providers: {},
  };
  let section = "";
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = stripTomlComment(rawLine).trim();
    if (!line) continue;
    const sectionMatch = /^\[([^\]]+)\]$/.exec(line);
    if (sectionMatch) {
      section = sectionMatch[1].trim();
      continue;
    }
    const entry = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line);
    if (!entry) continue;
    const key = entry[1];
    if (/key|token|secret|header|bearer|auth|credential|password/i.test(key)) continue;
    if (!section) {
      if (key === "model" || key === "model_provider" || key === "openai_base_url" || key === "model_catalog_json") {
        const value = parseTomlString(entry[2]);
        if (value == null) continue;
        if (key === "model") result.model = value;
        else if (key === "model_provider") result.modelProvider = value;
        else if (key === "openai_base_url") result.openaiBaseUrl = value;
        else if (key === "model_catalog_json") result.modelCatalogJson = value;
      }
      continue;
    }
    const providerMatch = /^model_providers\.([^.]+)$/.exec(section);
    if (!providerMatch) continue;
    const id = providerMatch[1];
    if (key !== "base_url" && key !== "name" && key !== "wire_api") continue;
    const value = parseTomlString(entry[2]);
    if (value == null) continue;
    const provider = result.providers[id] || (result.providers[id] = {});
    if (key === "base_url") provider.baseUrl = value;
    else if (key === "name") provider.name = value;
    else if (key === "wire_api") provider.wireApi = value;
  }
  return result;
}

const isLoopbackHost = (host) => {
  const value = String(host || "").toLowerCase();
  return value === "localhost" || value === "::1" || value === "[::1]" ||
    /^127\.(?:\d{1,3}\.){2}\d{1,3}$/.test(value);
};
const isPrivateHost = (host) => {
  const value = String(host || "").toLowerCase();
  return isLoopbackHost(value) || value.endsWith(".local") ||
    /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(value);
};
const isOfficialHost = (host) => {
  const value = String(host || "").toLowerCase();
  return value === "api.openai.com" || value === "chatgpt.com" ||
    value === "chat.openai.com" || value.endsWith(".openai.com") || value.endsWith(".chatgpt.com");
};

function parseHttpBase(value) {
  if (typeof value !== "string" || !value || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function modelCatalogUrl(baseUrl) {
  const url = parseHttpBase(baseUrl);
  if (!url) return null;
  const pathname = url.pathname.replace(/\/+$/, "");
  if (/\/v1$/i.test(pathname)) return new URL(pathname + "/models", url.origin).toString();
  return new URL("/v1/models", url.origin).toString();
}

function normalizeOwner(value) {
  return typeof value === "string"
    ? value.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 64) : "";
}

async function fetchModelCatalog(url, fetchImpl, timeoutMs) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(timeoutMs) : undefined,
    });
  } catch (error) {
    return { ok: false, detail: "gateway catalog unavailable", error: String(error?.message || error).slice(0, 120), models: {} };
  }
  if (!response?.ok) return { ok: false, detail: `gateway catalog HTTP ${Number(response?.status) || 0}`, models: {} };
  try {
    const declared = Number(response.headers?.get?.("content-length"));
    if (Number.isFinite(declared) && declared > MAX_MODELS_BYTES) {
      return { ok: false, detail: "gateway catalog too large", models: {} };
    }
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_MODELS_BYTES) {
      return { ok: false, detail: "gateway catalog too large", models: {} };
    }
    const payload = JSON.parse(text);
    const rows = Array.isArray(payload?.data) ? payload.data.slice(0, MAX_MODELS) : null;
    if (!rows) return { ok: false, detail: "gateway catalog malformed", models: {} };
    const models = {};
    for (const row of rows) {
      const id = typeof row?.id === "string" ? row.id.trim() : "";
      if (!id || id.length > 256 || id in models) continue;
      const owner = normalizeOwner(row.owned_by ?? row.provider ?? row.vendor);
      const kind = !owner ? "unknown" : OFFICIAL_OWNERS.has(owner) ? "official" : "third-party";
      const label = typeof row.display_name === "string" ? row.display_name.trim().slice(0, 80)
        : typeof row.magpie_label === "string" ? row.magpie_label.trim().slice(0, 80) : "";
      models[id] = { id, owner, kind, label };
    }
    return { ok: true, detail: "", models };
  } catch {
    return { ok: false, detail: "gateway catalog malformed", models: {} };
  }
}

function classifyConfiguredModel(config, catalog) {
  const explicitProvider = config.modelProvider && config.modelProvider !== "openai" ? config.modelProvider : null;
  const providerId = explicitProvider || "openai";
  const provider = explicitProvider ? config.providers[explicitProvider] : null;
  const configuredBase = provider?.baseUrl || config.openaiBaseUrl || null;
  const baseUrl = configuredBase || (providerId === "openai" ? "https://chatgpt.com/backend-api/codex" : null);
  const parsedBase = parseHttpBase(baseUrl);
  const host = parsedBase?.hostname || "";
  const defaultOfficial = providerId === "openai" && Boolean(parsedBase) && !configuredBase || isOfficialHost(host) && providerId === "openai";
  const isGateway = Boolean(parsedBase) && !isOfficialHost(host);
  const models = {};
  if (catalog.ok) {
    for (const [id, entry] of Object.entries(catalog.models)) {
      models[id] = {
        id,
        owner: entry.owner,
        kind: entry.kind === "unknown" ? "unknown" : entry.kind,
        label: entry.label,
      };
    }
  }
  // When no catalog is available, only a clearly external, explicitly
  // configured non-OpenAI provider can be confirmed without guessing.
  const configConfirmedThirdParty = !catalog.ok && Boolean(explicitProvider) && Boolean(parsedBase) &&
    !isOfficialHost(host) && !isPrivateHost(host);
  let modelState = "unknown";
  let detail = "active model ownership is unconfirmed";
  if (config.model && models[config.model] && models[config.model].kind !== "unknown") {
    modelState = models[config.model].kind;
    detail = models[config.model].owner;
  } else if (defaultOfficial) {
    modelState = "official";
    detail = "openai official route";
  } else if (configConfirmedThirdParty) {
    modelState = "third-party";
    detail = explicitProvider;
  } else if (!parsedBase) {
    detail = "route base URL is unavailable";
  } else if (!catalog.ok) {
    detail = catalog.detail;
  } else if (config.model && !models[config.model]) {
    detail = "active model is missing from gateway catalog";
  }
  return {
    providerId,
    configuredBase,
    baseUrlHost: host || null,
    gateway: isGateway,
    model: config.model,
    modelKind: modelState,
    detail,
    models,
  };
}

export async function resolveQuotaIsolationState(options = {}) {
  const stateRoot = options.stateRoot || path.join(process.env.LOCALAPPDATA || os.homedir(), "CodexDreamSkin");
  const codexHome = options.codexHome || process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(100, Math.min(5000, options.timeoutMs)) : 1500;
  let settingsResult;
  try {
    settingsResult = await readQuotaIsolationSettings(stateRoot);
  } catch {
    settingsResult = { settings: { ...QUOTA_ISOLATION_DEFAULTS }, exists: false, error: "settings unreadable" };
  }
  let codexVersion = typeof options.codexVersion === "string" ? options.codexVersion : null;
  if (!codexVersion) {
    try {
      const stateText = await readBoundedRegularFile(path.join(stateRoot, "state.json"), MAX_SETTINGS_BYTES);
      codexVersion = typeof JSON.parse(stateText || "{}")?.codexVersion === "string"
        ? JSON.parse(stateText).codexVersion : null;
    } catch {
      codexVersion = null;
    }
  }
  const configText = await readBoundedRegularFile(path.join(codexHome, "config.toml"), MAX_CONFIG_BYTES);
  if (configText == null) {
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      enabled: settingsResult.settings.enabled,
      settings: settingsResult.settings,
      codexVersion,
      defaultModel: null,
      provider: {
        providerId: null, baseUrlHost: null, gateway: false, model: null,
        modelKind: "unknown", detail: "config.toml is unavailable", models: {},
      },
      compatibility: {
        status: "degraded",
        detail: settingsResult.error || "config.toml is unavailable",
      },
    };
  }
  const config = parseCodexConfig(configText);
  const explicitProvider = config.modelProvider && config.modelProvider !== "openai" ? config.modelProvider : null;
  const provider = explicitProvider ? config.providers[explicitProvider] : null;
  const baseUrl = provider?.baseUrl || config.openaiBaseUrl ||
    (config.modelProvider === "openai" || !explicitProvider ? "https://chatgpt.com/backend-api/codex" : null);
  const parsedBase = parseHttpBase(baseUrl);
  const shouldProbe = Boolean(parsedBase) && !isOfficialHost(parsedBase.hostname);
  let catalog = { ok: false, detail: "", models: {} };
  if (shouldProbe) {
    const catalogUrl = modelCatalogUrl(baseUrl);
    if (catalogUrl) {
      catalog = await fetchModelCatalog(catalogUrl, fetchImpl, timeoutMs);
      catalog.url = catalogUrl;
    } else {
      catalog = { ok: false, detail: "gateway catalog URL is invalid", models: {} };
    }
  } else if (parsedBase) {
    catalog = { ok: true, detail: "", models: {} };
  } else {
    catalog = { ok: false, detail: "route base URL is invalid", models: {} };
  }
  const resolved = classifyConfiguredModel(config, catalog);
  const compatibilityStatus = !config || !parsedBase || (shouldProbe && !catalog.ok) ? "degraded" : "ready";
  const compatibilityDetail = settingsResult.error
    || (!parsedBase ? "route base URL is invalid" : shouldProbe && !catalog.ok ? catalog.detail : "");
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    enabled: settingsResult.settings.enabled,
    settings: settingsResult.settings,
    codexVersion,
    defaultModel: config.model || null,
    provider: resolved,
    compatibility: { status: compatibilityStatus, detail: compatibilityDetail || "ready" },
  };
}

export async function writeQuotaIsolationStatus(stateRoot, status) {
  const payload = JSON.stringify(status);
  if (Buffer.byteLength(payload, "utf8") > MAX_STATUS_BYTES) return false;
  const target = path.join(stateRoot, "quota-isolation-status.json");
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temporary, payload, { encoding: "utf8", flag: "wx", mode: 0o600 });
  try {
    await fs.rename(temporary, target);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  return true;
}

export async function readQuotaIsolationStatus(stateRoot) {
  const text = await readBoundedRegularFile(path.join(stateRoot, "quota-isolation-status.json"), MAX_STATUS_BYTES);
  if (text == null) return null;
  try { return JSON.parse(text); } catch { return null; }
}

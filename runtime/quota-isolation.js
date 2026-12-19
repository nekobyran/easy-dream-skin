// Renderer-side Quota Isolation module. This source is inserted into the
// control-center payload by tools/sync-runtime-assets.mjs.
const quotaIsolationDefaultSettings = Object.freeze({
  enabled: true,
  hideBlockingDialogs: true,
  hidePurchaseBanners: true,
  repairThirdPartyLock: true,
  preserveNonReasoning: true,
});
const quotaQuotaTextPattern = /(?:你的使用额度已用完|使用额度已用完|额度已用尽|额度已用完|usage limit(?: reached)?|rate limit (?:reached|exceeded)|limit reached|立即升级或添加额度|添加额度|购买额度|升级或添加额度|add credits?|buy (?:more )?credits?|reset your usage|usage limit reached)/i;
const quotaNonQuotaTextPattern = /(?:登录|login|sign in|password|密码|授权登录|同意并继续|删除主题|安装更新|restart|更新已准备)/i;
const quotaState = {
  config: null,
  settings: { ...quotaIsolationDefaultSettings },
  lastStatus: null,
  statusWrittenAt: 0,
  observer: null,
  observerTimer: null,
  timer: null,
  startedAt: Date.now(),
  thirdPartySince: 0,
  warned: new Set(),
  lastProvider: { kind: "unknown", model: null, owner: null, detail: "等待供应商状态" },
  lastGuard: { status: "waiting", detail: "等待模块状态" },
  lastMode: "none",
  lastSelectedModel: null,
  lastError: null,
};

const quotaNormalizeSettings = (value) => {
  const source = value && typeof value === "object" ? value : {};
  const pick = (key, fallback) => typeof source[key] === "boolean" ? source[key] : fallback;
  return {
    enabled: pick("enabled", quotaIsolationDefaultSettings.enabled),
    hideBlockingDialogs: pick("hideBlockingDialogs", quotaIsolationDefaultSettings.hideBlockingDialogs),
    hidePurchaseBanners: pick("hidePurchaseBanners", quotaIsolationDefaultSettings.hidePurchaseBanners),
    repairThirdPartyLock: pick("repairThirdPartyLock", quotaIsolationDefaultSettings.repairThirdPartyLock),
    preserveNonReasoning: pick("preserveNonReasoning", quotaIsolationDefaultSettings.preserveNonReasoning),
  };
};

// Resolves the active model from the official composer model selector and
// maps it through the Node-side gateway catalog. Unknown models fail closed.
const QuotaProviderResolver = {
  selectedModel() {
    const button = document.querySelector("[data-selected-reasoning-effort]");
    const label = button?.querySelector?.("[data-model-selection-label]")
      ?.getAttribute?.("data-model-selection-label");
    if (typeof label === "string" && label.trim()) return label.trim();
    const fallback = document.querySelector("[data-model-selection-label]")
      ?.getAttribute?.("data-model-selection-label");
    return typeof fallback === "string" && fallback.trim() ? fallback.trim() : null;
  },
  resolve(config) {
    if (!config) return { kind: "unknown", model: null, owner: null, detail: "未取得供应商状态" };
    if (!config.enabled || !quotaState.settings.enabled) {
      return { kind: "disabled", model: this.selectedModel(), owner: null, detail: "模块已关闭" };
    }
    const model = this.selectedModel();
    if (!model) return { kind: "unknown", model: null, owner: null, detail: "等待模型选择器" };
    const models = config.provider?.models && typeof config.provider.models === "object"
      ? config.provider.models : {};
    const entry = Object.prototype.hasOwnProperty.call(models, model) ? models[model] : null;
    if (entry && (entry.kind === "official" || entry.kind === "third-party")) {
      return {
        kind: entry.kind,
        model,
        owner: entry.owner || null,
        detail: entry.owner ? `${entry.kind === "official" ? "官方" : "第三方"} · ${entry.owner}` : entry.kind,
      };
    }
    const configDetail = config.provider?.model === model ? config.provider?.detail : null;
    return {
      kind: "unknown",
      model,
      owner: entry?.owner || null,
      detail: configDetail || "无法确认当前模型的供应商",
    };
  },
};

const QuotaCompatibilityAdapter = {
  queryClient: null,
  unsubscribe: null,
  records: new WeakMap(),
  applying: false,
  locateAttempts: 0,

  rememberWarning(key, message) {
    if (quotaState.warned.has(key)) return;
    quotaState.warned.add(key);
    console.warn(`[dream-skin] quota isolation: ${message}`);
  },

  findQueryClient() {
    if (this.queryClient && typeof this.queryClient.getQueryCache === "function") return this.queryClient;
    const rootFiber = globalThis.__codexRoot?._internalRoot?.current;
    if (!rootFiber) return null;
    const seen = new Set();
    const stack = [rootFiber];
    let visited = 0;
    const inspect = (value) => {
      if (!value || typeof value !== "object") return null;
      if (typeof value.getQueryCache === "function") return value;
      if (value.queryClient && typeof value.queryClient.getQueryCache === "function") return value.queryClient;
      if (value.client && typeof value.client.getQueryCache === "function") return value.client;
      if (value.value && typeof value.value === "object" &&
          (typeof value.value.getQueryCache === "function" ||
            typeof value.value.queryClient?.getQueryCache === "function")) {
        return typeof value.value.getQueryCache === "function" ? value.value : value.value.queryClient;
      }
      return null;
    };
    while (stack.length && visited < 60000) {
      const fiber = stack.pop();
      if (!fiber || typeof fiber !== "object" || seen.has(fiber)) continue;
      seen.add(fiber);
      visited += 1;
      for (const field of ["memoizedProps", "pendingProps", "stateNode", "memoizedState"]) {
        let value = fiber[field];
        if (!value || typeof value !== "object") continue;
        const direct = inspect(value);
        if (direct) return direct;
        if (field === "memoizedState") {
          // Hook chains are linked lists; QueryClient can live on any hook.
          let hook = value;
          for (let i = 0; hook && typeof hook === "object" && i < 64; i++) {
            const found = inspect(hook.memoizedState);
            if (found) return found;
            hook = hook.next;
          }
        }
      }
      if (fiber.sibling) stack.push(fiber.sibling);
      if (fiber.child) stack.push(fiber.child);
    }
    return null;
  },

  queryCache() {
    return this.queryClient && typeof this.queryClient.getQueryCache === "function"
      ? this.queryClient.getQueryCache() : null;
  },

  rawQuotaQueries(queryClient) {
    if (!queryClient) return [];
    let all = [];
    try { all = queryClient.getQueryCache().getAll(); } catch { return []; }
    return all.filter((query) => Array.isArray(query.queryKey) &&
      query.queryKey[0] === "rate-limit-status" &&
      query.queryKey[1] !== "image-generation" &&
      query.state?.data && typeof query.state.data === "object" &&
      query.state.data.rate_limit && typeof query.state.data.rate_limit === "object");
  },

  ensureSubscribed() {
    if (!this.queryClient) return false;
    const cache = this.queryCache();
    if (!cache) return false;
    if (this.unsubscribe && this.unsubscribe.cache === cache) return true;
    if (typeof this.unsubscribe?.fn === "function") { try { this.unsubscribe.fn(); } catch {} }
    const schedule = () => {
      if (quotaState.observerTimer) return;
      quotaState.observerTimer = setTimeout(() => {
        quotaState.observerTimer = null;
        if (quotaState.config) quotaIsolationReconcile();
      }, 40);
    };
    const fn = cache.subscribe((event) => {
      if (this.applying || !event || event.type !== "updated") return;
      const query = event.query;
      if (!query || !Array.isArray(query.queryKey) || query.queryKey[0] !== "rate-limit-status") return;
      schedule();
    });
    this.unsubscribe = { cache, fn };
    return true;
  },

  rawData() {
    const query = this.rawQuotaQueries(this.queryClient)[0] || null;
    if (!query) return null;
    const record = this.records.get(query);
    if (record) return record.raw;
    return query.state?.data || null;
  },

  projectQuery(query, mode) {
    const record = this.records.get(query);
    if (!record || !record.raw || typeof record.raw !== "object") return;
    let projected;
    try {
      projected = structuredClone(record.raw);
    } catch {
      projected = JSON.parse(JSON.stringify(record.raw));
    }
    if (mode === "full" || mode === "full-keep") {
      if (projected.rate_limit && typeof projected.rate_limit === "object") {
        projected.rate_limit.allowed = true;
        projected.rate_limit.limit_reached = false;
      }
      if (Array.isArray(projected.additional_rate_limits)) {
        for (const entry of projected.additional_rate_limits) {
          if (entry?.rate_limit && typeof entry.rate_limit === "object") {
            entry.rate_limit.allowed = true;
            entry.rate_limit.limit_reached = false;
          }
        }
      }
      if (projected.spend_control && typeof projected.spend_control === "object") {
        projected.spend_control.reached = false;
      }
    }
    if (mode !== "full-keep") {
      projected.rate_limit_upsell = null;
      projected.rate_limit_reached_type = null;
    }
    const serialized = JSON.stringify(projected);
    if (record.projected && record.projectedJson === serialized) return;
    this.applying = true;
    try {
      query.setData(projected, { manual: true });
    } finally {
      this.applying = false;
    }
    record.projected = true;
    record.projectedJson = serialized;
    record.projectedUpdateCount = query.state?.dataUpdateCount ?? 0;
    record.lastSeenUpdateCount = record.projectedUpdateCount;
  },

  restoreQuery(query) {
    const record = this.records.get(query);
    if (!record) return;
    if (!record.projected) {
      record.lastSeenUpdateCount = query.state?.dataUpdateCount ?? 0;
      return;
    }
    this.applying = true;
    try {
      query.setData(record.raw, { manual: true });
    } catch (error) {
      this.rememberWarning("restore", `restore failed: ${error?.message || error}`);
    } finally {
      this.applying = false;
    }
    record.projected = false;
    record.projectedJson = "";
    record.lastSeenUpdateCount = query.state?.dataUpdateCount ?? 0;
  },

  prepare() {
    if (!this.queryClient) {
      this.queryClient = this.findQueryClient();
      if (this.queryClient) {
        this.locateAttempts = 0;
        this.ensureSubscribed();
      }
    }
    if (!this.queryClient) return { available: false, queries: 0 };
    this.ensureSubscribed();
    const queries = this.rawQuotaQueries(this.queryClient);
    for (const query of queries) {
      const current = query.state?.data;
      if (!current || typeof current !== "object") continue;
      const updateCount = query.state?.dataUpdateCount ?? 0;
      let record = this.records.get(query);
      if (!record) {
        record = {
          raw: current,
          projected: false,
          projectedJson: "",
          lastSeenUpdateCount: updateCount,
          projectedUpdateCount: -1,
        };
        this.records.set(query, record);
        continue;
      }
      if (record.projected) {
        if (updateCount !== record.projectedUpdateCount) {
          record.raw = current;
          record.projected = false;
          record.projectedJson = "";
        }
      } else if (updateCount !== record.lastSeenUpdateCount) {
        record.raw = current;
      }
      record.lastSeenUpdateCount = updateCount;
    }
    return { available: true, queries: queries.length };
  },

  sync(mode) {
    const state = this.prepare();
    if (!state.available) return state;
    const queries = this.rawQuotaQueries(this.queryClient);
    for (const query of queries) {
      if (mode === "none") this.restoreQuery(query);
      else this.projectQuery(query, mode);
    }
    return state;
  },

  restoreAll() {
    if (this.queryClient) {
      for (const query of this.rawQuotaQueries(this.queryClient)) this.restoreQuery(query);
    }
    this.records = new WeakMap();
    if (typeof this.unsubscribe?.fn === "function") {
      try { this.unsubscribe.fn(); } catch {}
    }
    this.unsubscribe = null;
    this.queryClient = null;
  },
};

const QuotaUIController = {
  suppressed: new Map(),
  locks: new Map(),
  mutateDepth: 0,

  isQuotaText(element) {
    const text = String(element?.innerText || element?.textContent || "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 6000) return false;
    if (quotaNonQuotaTextPattern.test(text) && !quotaQuotaTextPattern.test(text)) return false;
    if (quotaQuotaTextPattern.test(text)) return true;
    return Boolean(element?.querySelector?.('[data-testid="premium-usage-gauge"]'));
  },

  bannerCandidates() {
    const found = new Set();
    for (const gauge of document.querySelectorAll('[data-testid="premium-usage-gauge"]')) {
      const banner = gauge.closest('aside[role="status"], [role="status"], [data-testid*="banner"]') || gauge.parentElement;
      if (banner && !banner.closest("#dream-skin-control-host")) found.add(banner);
    }
    for (const aside of document.querySelectorAll('aside[role="status"], [role="status"][data-testid*="banner"]')) {
      if (aside.closest("#dream-skin-control-host")) continue;
      if (this.isQuotaText(aside)) found.add(aside);
    }
    for (const node of document.querySelectorAll('[data-testid*="rate-limit-banner"], [data-testid*="usage-limit-banner"], [data-testid="usage-limit-banner"]')) {
      if (this.isQuotaText(node)) found.add(node);
    }
    return [...found].filter((node) => node && node.isConnected);
  },

  blockingDialogCandidates() {
    const dialogs = [];
    for (const dialog of document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) {
      if (dialog.closest("#dream-skin-control-host")) continue;
      if (!this.isQuotaText(dialog)) continue;
      if (quotaNonQuotaTextPattern.test(String(dialog.innerText || "")) &&
          !/usage limit|额度已用完|额度已用尽|rate limit|limit reached/i.test(String(dialog.innerText || ""))) continue;
      dialogs.push(dialog);
    }
    return dialogs;
  },

  suppressElement(element, reason) {
    if (!element || !element.isConnected || element.closest("#dream-skin-control-host")) return;
    if (this.suppressed.has(element)) {
      if (element.getAttribute("data-dream-quota-suppressed") !== reason) {
        element.setAttribute("data-dream-quota-suppressed", reason);
      }
      return;
    }
    const style = element.style;
    const record = {
      hadDisplay: style.getPropertyValue("display"),
      displayPriority: style.getPropertyPriority("display"),
      existed: Boolean(style.getPropertyValue("display")),
    };
    this.suppressed.set(element, record);
    this.mutateDepth += 1;
    try {
      style.setProperty("display", "none", "important");
      element.setAttribute("data-dream-quota-suppressed", reason);
    } finally {
      this.mutateDepth -= 1;
    }
  },

  releaseElement(element) {
    const record = this.suppressed.get(element);
    if (!record) return;
    if (element.isConnected) {
      this.mutateDepth += 1;
      try {
        if (record.existed || record.hadDisplay) {
          element.style.setProperty("display", record.hadDisplay, record.displayPriority);
        } else {
          element.style.removeProperty("display");
        }
        if (element.getAttribute("data-dream-quota-suppressed") !== null) {
          element.removeAttribute("data-dream-quota-suppressed");
        }
      } finally {
        this.mutateDepth -= 1;
      }
    }
    this.suppressed.delete(element);
  },

  releaseAllSuppressed() {
    for (const element of [...this.suppressed.keys()]) this.releaseElement(element);
  },

  rememberLock(target, property) {
    if (!target || !target.style) return;
    const key = `${property}`;
    let map = this.locks.get(target);
    if (!map) {
      map = new Map();
      this.locks.set(target, map);
    }
    if (map.has(key)) return;
    map.set(key, {
      value: target.style.getPropertyValue(property),
      priority: target.style.getPropertyPriority(property),
    });
    this.mutateDepth += 1;
    try { target.style.removeProperty(property); } finally { this.mutateDepth -= 1; }
  },

  clearDialogLocks() {
    for (const [target, properties] of [...this.locks]) {
      if (!target?.isConnected && target !== document.documentElement && target !== document.body) {
        this.locks.delete(target);
        continue;
      }
      for (const [property, record] of properties) {
        if (target.style && (record.value || target.style.getPropertyValue(property) === "")) {
          if (record.value) target.style.setProperty(property, record.value, record.priority);
          else if (property === "overflow" || property === "pointer-events") {
            // Only restore properties we explicitly removed below.
            target.style.removeProperty(property);
          }
        }
      }
      this.locks.delete(target);
    }
  },

  cleanDialogLocks() {
    const targets = [document.documentElement, document.body, document.getElementById("root")].filter(Boolean);
    for (const target of targets) {
      if (!target) continue;
      const overflow = target.style?.getPropertyValue("overflow") || "";
      const pointerEvents = target.style?.getPropertyValue("pointer-events") || "";
      if (overflow === "hidden" || /^hidden/i.test(overflow)) this.rememberLock(target, "overflow");
      if (pointerEvents === "none") this.rememberLock(target, "pointer-events");
      if (target.hasAttribute("inert")) {
        const map = this.locks.get(target) || new Map();
        if (!map.has("attr:inert")) {
          map.set("attr:inert", { value: target.getAttribute("inert") ?? "", priority: "", existed: true });
          this.locks.set(target, map);
          this.mutateDepth += 1;
          try { target.removeAttribute("inert"); } finally { this.mutateDepth -= 1; }
        }
      }
      if (target.hasAttribute("aria-hidden")) {
        const map = this.locks.get(target) || new Map();
        if (!map.has("attr:aria-hidden")) {
          map.set("attr:aria-hidden", { value: target.getAttribute("aria-hidden") ?? "", priority: "", existed: true });
          this.locks.set(target, map);
          this.mutateDepth += 1;
          try { target.removeAttribute("aria-hidden"); } finally { this.mutateDepth -= 1; }
        }
      }
    }
  },

  restoreLocks() {
    for (const [target, properties] of [...this.locks]) {
      for (const [property, record] of properties) {
        if (property === "attr:inert") {
          if (target.isConnected) {
            this.mutateDepth += 1;
            try { target.setAttribute("inert", record.value); } finally { this.mutateDepth -= 1; }
          }
        } else if (property === "attr:aria-hidden") {
          if (target.isConnected) {
            this.mutateDepth += 1;
            try { target.setAttribute("aria-hidden", record.value); } finally { this.mutateDepth -= 1; }
          }
        } else if (target.style && record.value) {
          this.mutateDepth += 1;
          try { target.style.setProperty(property, record.value, record.priority); } finally { this.mutateDepth -= 1; }
        }
      }
      this.locks.delete(target);
    }
  },

  reconcile({ isolate, settings }) {
    if (!isolate) {
      this.releaseAllSuppressed();
      this.restoreLocks();
      return;
    }
    const banners = settings.hidePurchaseBanners ? this.bannerCandidates() : [];
    const dialogs = settings.hideBlockingDialogs ? this.blockingDialogCandidates() : [];
    const wanted = new Map();
    for (const banner of banners) wanted.set(banner, "purchase-banner");
    for (const dialog of dialogs) wanted.set(dialog, "blocking-dialog");
    for (const element of [...this.suppressed.keys()]) {
      if (!wanted.has(element) || !element.isConnected) this.releaseElement(element);
    }
    for (const [element, reason] of wanted) this.suppressElement(element, reason);
    if (dialogs.length && settings.preserveNonReasoning) {
      const otherOpenDialogs = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')]
        .filter((dialog) => !wanted.has(dialog) && !dialog.closest("#dream-skin-control-host") &&
          dialog.getClientRects().length > 0);
      if (!otherOpenDialogs.length) this.cleanDialogLocks();
      else this.restoreLocks();
    } else if (!dialogs.length) {
      this.restoreLocks();
    }
  },

  cleanup() {
    this.releaseAllSuppressed();
    this.restoreLocks();
  },
};

const quotaOpenCodeMonthly = () => {
  const summary = usageSnapshot?.openCodeMonthly;
  if (summary && typeof summary === "object" && Number.isFinite(summary.configured)) return summary;
  const rows = usageSnapshot?.openCode;
  if (!Array.isArray(rows)) return null;
  const monthly = [];
  for (const row of rows) {
    const windows = Array.isArray(row?.windows) ? row.windows : [];
    const month = windows.find((item) => item?.label === "月" || item?.label === "month" || item?.label === "monthly");
    if (month && Number.isFinite(Number(month.remaining))) {
      monthly.push({ remaining: Math.max(0, Math.min(100, Number(month.remaining))), resetsAt: month.resetsAt ?? null });
    }
  }
  const sum = monthly.reduce((total, item) => total + item.remaining, 0);
  return {
    configured: rows.length,
    reporting: monthly.length,
    sumRemainingPercent: Math.round(sum * 10) / 10,
    capacityPercent: monthly.length * 100,
    remainingPercent: monthly.length ? Math.round((sum / monthly.length) * 10) / 10 : null,
    usedPercent: monthly.length ? Math.round((100 - sum / monthly.length) * 10) / 10 : null,
  };
};

const quotaChatGptSnapshot = () => {
  const raw = QuotaCompatibilityAdapter.rawData();
  const rateLimit = raw?.rate_limit;
  if (!rateLimit || typeof rateLimit !== "object") return null;
  const primary = rateLimit.primary_window || rateLimit.secondary_window || null;
  const used = Number(primary?.used_percent);
  const remaining = Number.isFinite(used) ? Math.max(0, Math.min(100, Math.round((100 - used) * 10) / 10)) : null;
  const resetAtSeconds = Number(primary?.reset_at) || Number(raw?.rate_limit_upsell?.reset_at) || null;
  const exhausted = rateLimit.allowed === false || rateLimit.limit_reached === true || remaining === 0;
  const windowMinutes = Number(primary?.limit_window_seconds);
  const label = windowMinutes === 604800 || windowMinutes === 10080 ? "周额度"
    : windowMinutes && windowMinutes < 86400 ? "5h 额度" : "额度";
  return {
    remaining,
    used: Number.isFinite(used) ? Math.round(used * 10) / 10 : null,
    exhausted,
    resetAt: resetAtSeconds ? resetAtSeconds * 1000 : null,
    resetAtSeconds,
    label,
    allowed: rateLimit.allowed,
    limitReached: rateLimit.limit_reached,
  };
};

const quotaFormatReset = (resetAt) => {
  if (!Number.isFinite(resetAt)) return "";
  const delta = Math.max(0, resetAt - Date.now());
  const hours = Math.floor(delta / 3600000);
  const minutes = Math.floor((delta % 3600000) / 60000);
  if (hours >= 24) return `${Math.floor(hours / 24)}天${hours % 24}小时后重置`;
  if (hours > 0) return `${hours}小时${minutes}分钟后重置`;
  return `${Math.max(1, minutes)}分钟后重置`;
};

const quotaIslandPresent = () => Boolean(shadow?.querySelector?.(".task-island"));

const renderIslandQuotas = () => {
  if (!quotaIslandPresent()) return;
  const chat = quotaChatGptSnapshot();
  const openCode = quotaOpenCodeMonthly();
  const chatCompact = !chat ? "GPT --" : chat.exhausted ? "GPT 已用尽" : `GPT 剩余 ${Math.round(chat.remaining ?? 0)}%`;
  const chatDetail = !chat ? "ChatGPT 额度暂不可用" : chat.exhausted
    ? `ChatGPT ${chat.label}已用尽${chat.resetAt ? " · " + quotaFormatReset(chat.resetAt) : ""}`
    : `ChatGPT ${chat.label}剩余 ${chat.remaining}%${chat.resetAt ? " · " + quotaFormatReset(chat.resetAt) : ""}`;
  let ocCompact = "OC 月 --";
  let ocDetail = "OpenCode 月额度暂不可用";
  if (openCode && openCode.configured === 0) {
    ocCompact = "OC 月 未配置";
    ocDetail = "尚未配置 OpenCode Go 账户";
  } else if (openCode && openCode.reporting > 0) {
    ocCompact = `OC 月 ${Math.round(openCode.remainingPercent)}%`;
    const partial = openCode.reporting < openCode.configured ? ` · ${openCode.reporting}/${openCode.configured} 账户` : "";
    ocDetail = `OpenCode 月额度剩余 ${Math.round(openCode.remainingPercent)}% · ${openCode.reporting} 个账户累加（${Math.round(openCode.sumRemainingPercent)}% / ${openCode.capacityPercent}%）${partial}`;
  } else if (openCode && openCode.configured > 0) {
    ocDetail = `OpenCode 月额度查询失败（${openCode.configured} 个账户）`;
  }
  for (const node of shadow.querySelectorAll("[data-island-quota]")) {
    const kind = node.getAttribute("data-island-quota");
    const text = kind === "chatgpt" ? chatCompact : ocCompact;
    const title = kind === "chatgpt" ? chatDetail : ocDetail;
    if (node.textContent !== text) node.textContent = text;
    if (node.title !== title) node.title = title;
    node.dataset.state = kind === "chatgpt"
      ? (!chat ? "unavailable" : chat.exhausted ? "exhausted" : "ready")
      : (!openCode || openCode.configured === 0 ? "unavailable"
        : openCode.reporting > 0 ? (openCode.reporting < openCode.configured ? "partial" : "ready") : "unavailable");
  }
  const list = shadow.querySelector("[data-dream-quota-list]");
  if (list) {
    const chatValue = !chat ? "--" : chat.exhausted ? "已用尽" : `剩余 ${Math.round(chat.remaining ?? 0)}%`;
    const ocValue = !openCode || openCode.configured === 0 ? "--"
      : openCode.reporting > 0 ? `剩余 ${Math.round(openCode.remainingPercent)}%` : "查询失败";
    const html = `<div class="quota-row" data-quota-kind="chatgpt"><span>ChatGPT</span><b>${escapeHtml(chatValue)}</b><small>${escapeHtml(chatDetail)}</small></div>
      <div class="quota-row" data-quota-kind="opencode"><span>OpenCode 月</span><b>${escapeHtml(ocValue)}</b><small>${escapeHtml(ocDetail)}</small></div>`;
    if (list.lastMarkup !== html) {
      list.innerHTML = html;
      list.lastMarkup = html;
    }
  }
};

const QuotaCapabilityGuard = {
  evaluate(provider, adapterState) {
    const config = quotaState.config;
    if (!config) return { status: "waiting", detail: "等待模块状态" };
    if (!quotaState.settings.enabled || !config.enabled) return { status: "disabled", detail: "模块已关闭" };
    if (config.compatibility?.status === "degraded" && config.compatibility?.detail && config.compatibility.detail !== "ready") {
      // A degraded gateway catalog is visible but unknown models still fail closed.
      if (provider.kind !== "third-party" && provider.kind !== "official") {
        return { status: "degraded", detail: config.compatibility.detail };
      }
    }
    if (provider.kind === "official") return { status: "ready", detail: "官方模型使用真实额度限制" };
    if (provider.kind === "disabled") return { status: "disabled", detail: "模块已关闭" };
    if (provider.kind !== "third-party") return { status: "unknown", detail: provider.detail || "供应商无法确认" };
    if (!document.querySelector("[data-selected-reasoning-effort],[data-model-selection-label]")) {
      return { status: "waiting", detail: "等待模型选择器" };
    }
    if (!adapterState.available) {
      if (!quotaState.thirdPartySince) quotaState.thirdPartySince = Date.now();
      if (Date.now() - quotaState.thirdPartySince > 8000) {
        return { status: "incompatible", detail: "未找到 Codex 额度状态接口，保持原始行为" };
      }
      return { status: "waiting", detail: "等待 Codex 额度状态加载" };
    }
    quotaState.thirdPartySince = 0;
    if (adapterState.queries > 0) return { status: "ready", detail: "已隔离账号额度阻断" };
    if (!quotaState.thirdPartySince) quotaState.thirdPartySince = Date.now();
    if (Date.now() - quotaState.thirdPartySince > 8000) {
      return { status: "incompatible", detail: "额度状态数据结构未识别，保持原始行为" };
    }
    return { status: "waiting", detail: "等待真实账号额度状态" };
  },
};

const quotaStatusSnapshot = () => {
  const config = quotaState.config;
  const provider = quotaState.lastProvider;
  const guard = quotaState.lastGuard;
  const settings = quotaState.settings;
  const active = Boolean(config?.enabled && settings.enabled && provider.kind === "third-party" &&
    guard.status === "ready");
  let mode = "disabled";
  if (config?.enabled && settings.enabled) {
    if (provider.kind === "third-party") {
      if (guard.status === "ready") mode = "active";
      else if (guard.status === "incompatible") mode = "incompatible";
      else if (guard.status === "degraded") mode = "degraded";
      else mode = "waiting";
    } else if (provider.kind === "official") mode = "official";
    else if (provider.kind === "disabled") mode = "disabled";
    else mode = "unknown";
  }
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    enabled: Boolean(config?.enabled && settings.enabled),
    active,
    mode,
    settings,
    codexVersion: config?.codexVersion || null,
    selectedModel: provider.model || null,
    provider: {
      kind: provider.kind,
      model: provider.model,
      owner: provider.owner,
      detail: provider.detail,
      providerId: config?.provider?.providerId || null,
      baseUrlHost: config?.provider?.baseUrlHost || null,
      gateway: Boolean(config?.provider?.gateway),
    },
    compatibility: {
      status: guard.status,
      detail: guard.detail,
      adapter: guard.status === "ready" ? "rate-limit-status" : "pending",
      moduleError: quotaState.lastError,
    },
    projectionMode: quotaState.lastMode,
  };
};

const quotaIsolationReconcile = () => {
  if (destroyed) return quotaStatusSnapshot();
  let adapterState = { available: false, queries: 0 };
  let provider = { kind: "unknown", model: null, owner: null, detail: "等待供应商状态" };
  let guard = { status: "waiting", detail: "等待模块状态" };
  try {
    const config = quotaState.config;
    provider = QuotaProviderResolver.resolve(config);
    adapterState = QuotaCompatibilityAdapter.prepare();
    // Reconcile query cache only after determining the active provider.
    guard = QuotaCapabilityGuard.evaluate(provider, adapterState);
    const isolate = Boolean(config?.enabled && quotaState.settings.enabled &&
      provider.kind === "third-party" && guard.status === "ready");
    let mode = "none";
    if (isolate) {
      if (quotaState.settings.repairThirdPartyLock) {
        mode = quotaState.settings.hidePurchaseBanners ? "full" : "full-keep";
      } else if (quotaState.settings.hidePurchaseBanners) {
        mode = "banner-only";
      }
    }
    adapterState = QuotaCompatibilityAdapter.sync(mode);
    guard = QuotaCapabilityGuard.evaluate(provider, adapterState);
    const finalIsolate = Boolean(config?.enabled && quotaState.settings.enabled &&
      provider.kind === "third-party" && guard.status === "ready");
    if (!finalIsolate && mode !== "none") {
      QuotaCompatibilityAdapter.sync("none");
      mode = "none";
    }
    quotaState.lastMode = mode;
    QuotaUIController.reconcile({ isolate: finalIsolate, settings: quotaState.settings });
    quotaState.lastProvider = provider;
    quotaState.lastGuard = guard;
    if (guard.status === "incompatible") {
      QuotaCompatibilityAdapter.rememberWarning("compat", guard.detail);
    }
    renderIslandQuotas();
  } catch (error) {
    quotaState.lastError = String(error?.message || error).slice(0, 160);
    quotaState.lastGuard = { status: "incompatible", detail: "模块运行异常，已保持原始行为" };
    quotaState.lastProvider = provider;
    try { QuotaCompatibilityAdapter.sync("none"); } catch {}
    try { QuotaUIController.cleanup(); } catch {}
    QuotaCompatibilityAdapter.rememberWarning("runtime", `runtime error: ${quotaState.lastError}`);
  }
  return quotaStatusSnapshot();
};

const quotaIsolationUpdate = (next) => {
  if (next && typeof next === "object") {
    quotaState.config = next;
    quotaState.settings = quotaNormalizeSettings(next.settings);
  }
  return quotaIsolationReconcile();
};

const quotaIsolationSetConfig = (next) => {
  if (next && typeof next === "object") {
    quotaState.config = next;
    quotaState.settings = quotaNormalizeSettings(next.settings);
  }
  return quotaIsolationReconcile();
};

const quotaIsolationStart = () => {
  if (quotaState.started) return;
  quotaState.started = true;
  if (!quotaState.config && runtime.quotaIsolation) {
    quotaState.config = runtime.quotaIsolation;
    quotaState.settings = quotaNormalizeSettings(runtime.quotaIsolation.settings);
  }
  if (typeof MutationObserver === "function" && document.body) {
    quotaState.observer = new MutationObserver(() => {
      if (QuotaUIController.mutateDepth > 0) return;
      if (quotaState.observerTimer) return;
      quotaState.observerTimer = setTimeout(() => {
        quotaState.observerTimer = null;
        quotaIsolationReconcile();
      }, 80);
    });
    quotaState.observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-state", "role", "aria-modal", "data-testid"],
    });
  }
  if (typeof setInterval === "function") {
    quotaState.timer = setInterval(() => quotaIsolationReconcile(), 900);
  }
  quotaIsolationReconcile();
};

const quotaIsolationCleanup = () => {
  quotaState.started = false;
  if (quotaState.observerTimer) clearTimeout(quotaState.observerTimer);
  quotaState.observerTimer = null;
  if (quotaState.observer) quotaState.observer.disconnect();
  quotaState.observer = null;
  if (quotaState.timer) clearInterval(quotaState.timer);
  quotaState.timer = null;
  try { QuotaCompatibilityAdapter.restoreAll(); } catch {}
  try { QuotaUIController.cleanup(); } catch {}
  if (globalThis.__CODEX_DREAM_SKIN_UPDATE_QUOTA_ISOLATION__ === quotaIsolationUpdate) {
    delete globalThis.__CODEX_DREAM_SKIN_UPDATE_QUOTA_ISOLATION__;
  }
};
globalThis.__CODEX_DREAM_SKIN_UPDATE_QUOTA_ISOLATION__ = quotaIsolationUpdate;

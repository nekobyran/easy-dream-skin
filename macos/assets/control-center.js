// Shared renderer control center. It is prepended to the renderer payload by
// the platform injector and intentionally has no Node or privileged API access.
globalThis.__CODEX_DREAM_SKIN_INSTALL_CONTROL_CENTER__ = (context) => {
  const {
    artUrl,
    theme = {},
    runtime = {},
    root = document.documentElement,
    refreshTheme = () => {},
  } = context || {};
  const STORAGE_KEY = "codex-dream-skin-control-center/v4";
  const DB_NAME = "codex-dream-skin-local-assets";
  const DB_STORE = "assets";
  const HOST_ID = "dream-skin-control-host";
  const MEDIA_ID = "dream-skin-media-layer";
  const CHROME_GLASS_ID = "dream-skin-chrome-glass-layer";
  const CAPABILITY_GRID_ID = "codex-dream-capability-grid";
  const CAPABILITY_DEFAULTS = [
    {
      id: "ui-polish",
      label: "极致优化 UI 和动效",
      prompt: "请从 UI 视觉层级、交互反馈、响应式布局、无障碍与动效细节出发，对当前项目进行极致优化。",
    },
    {
      id: "smaller-bundle",
      label: "极致减小软件体积",
      prompt: "请系统分析当前项目的依赖、资源、构建产物与重复实现，在不损失功能的前提下极致减小软件体积。",
    },
    {
      id: "faster-runtime",
      label: "极致提升性能",
      prompt: "请定位当前项目的启动、渲染、计算、IO 与内存瓶颈，并以可验证指标为依据进行极致性能优化。",
    },
    {
      id: "safer-boundaries",
      label: "极致提高安全性",
      prompt: "请全面审查当前项目的输入、权限、凭据、依赖、通信与数据边界，并进行极致安全加固与验证。",
    },
    {
      id: "clean-common-drives",
      label: "清理我的常用盘",
      prompt: "请先检查我的常用磁盘使用情况，只清理已确认闲置的缓存、旧构建产物、升级残留和本任务临时文件。保护工作区、在用目录、用户资料和凭据，遵守当前项目的容量阈值与清理规则，完成后报告释放空间和保留项。",
    },
    {
      id: "clean-background-memory",
      label: "清理后台内存",
      prompt: "请检查后台进程和内存占用，在不关闭桌面聊天、MCP、正在进行的构建或其他用户任务的前提下，识别可安全回收的闲置后台进程与缓存并释放内存。不要结束重要进程、降低系统安全设置或影响正在运行的任务，完成后报告释放量与保留项。",
    },
    {
      id: "publish-latest-release",
      label: "发布项目最新版本",
      prompt: "请按当前项目的发布规范检查、构建并发布最新正式版本，验证版本一致、适用测试与 CI、安装包和校验文件。创建 GitHub Release 后核对公开状态、资产和下载结果，只处理当前任务允许的改动，遇到真实阻碍须如实报告。",
    },
    {
      id: "publish-latest-source",
      label: "发布项目最新源码",
      prompt: "请按当前项目的源码同步规范核对分支、远端和同步状态，只提交并推送本任务的最新源码，再核对远端提交与仓库内容。不要上传密钥、用户数据、临时文件或无关改动，并按提交、推送和同步状态分别报告结果。",
    },
  ];
  const CAPABILITY_LIMITS = { custom: 12, active: 24, label: 24, prompt: 4000 };
  const FONT_RANGES = ["global", "sidebar", "content", "composer", "overlays", "terminal"];
  const EFFECT_RANGES = ["global", "sidebar", "topbar", "composer", "cards", "right", "terminal", "overlays"];
  const WALLPAPER_RANGES = ["sidebar", "topbar", "main", "right", "terminal"];
  const EFFECTS = new Set(["gaussian", "liquid", "blur", "clear", "inherit"]);
  const RANGE_LABELS = {
    global: "全局", sidebar: "侧边栏", topbar: "顶栏", main: "主内容",
    content: "对话内容", composer: "输入区", cards: "卡片", right: "右侧工具",
    terminal: "终端", overlays: "菜单与弹窗",
  };
  const defaultSettings = {
    version: 4,
    customized: false,
    autoAccent: true,
    customAccent: "#78c95a",
    wallpaper: {
      source: "default",
      id: null,
      name: "当前主题壁纸",
      fit: "smart",
      clarity: 100,
      fitModeVersion: 1,
    },
    wallpaperRanges: Object.fromEntries(WALLPAPER_RANGES.map((name) => [name, true])),
    ripples: false,
    leaves: false,
    glassMotion: true,
    usageVisible: true,
    capabilityAutoSend: true,
    authTextMatch: false,
    authKeywords: "同意、授权、协议",
    longChatHandoff: false,
    handoffMessages: "300",
    capabilityIds: CAPABILITY_DEFAULTS.map((card) => card.id),
    customCapabilities: [],
    performance: {
      animationFps: "system",
      effectResolution: 1,
      antialias: true,
      pauseHidden: true,
      domOptimization: true,
      gpuHints: true,
    },
    effects: {
      global: "gaussian",
      sidebar: "inherit",
      topbar: "inherit",
      composer: "inherit",
      cards: "inherit",
      right: "inherit",
      terminal: "inherit",
      overlays: "inherit",
    },
    fonts: Object.fromEntries(FONT_RANGES.map((name) => [name, "inherit"])),
    colors: Object.fromEntries(FONT_RANGES.map((name) => [name, "inherit"])),
  };

  let destroyed = false;
  let host = null;
  let shadow = null;
  let panel = null;
  let mediaLayer = null;
  let chromeGlassLayer = null;
  let wallpaperBackdropNode = null;
  let imageNode = null;
  let videoNode = null;
  let rippleCanvas = null;
  let leafCanvas = null;
  let rippleContext = null;
  let leafContext = null;
  let animationFrame = 0;
  let pointerFrame = 0;
  let activeGlass = null;
  let importedWallpaperUrl = null;
  let importedFontUrl = null;
  let mediaGeneration = 0;
  let resizeObserver = null;
  let dragOverlayObserver = null;
  let browserObserver = null;
  let browserReflowTimer = 0;
  const hiddenSuggestions = new Set();
  let dragOverlayReleaseTimer = 0;
  let primaryPointerDown = false;
  let activeResizeGesture = false;
  let usageSnapshot = runtime.usage || null;
  let lastAnimationAt = 0;
  let lastRippleAt = 0;
  let ripples = [];
  let leaves = [];
  let panelOpen = false;
  let bodyReadyHandler = null;

  const safeJson = (value, fallback) => {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  };
  const mergeSettings = (stored) => {
    const next = structuredClone(defaultSettings);
    if (!stored || typeof stored !== "object") return next;
    for (const key of [
      "customized", "autoAccent", "customAccent", "ripples", "leaves",
      "glassMotion", "usageVisible", "capabilityAutoSend", "longChatHandoff", "handoffMessages", "authTextMatch", "authKeywords",
    ]) {
      if (typeof stored[key] === typeof next[key]) next[key] = stored[key];
    }
    for (const key of ["wallpaper", "wallpaperRanges", "performance", "effects", "fonts", "colors"]) {
      if (stored[key] && typeof stored[key] === "object" && !Array.isArray(stored[key])) {
        Object.assign(next[key], stored[key]);
      }
    }
    if (Array.isArray(stored.customCapabilities)) {
      const seen = new Set();
      next.customCapabilities = stored.customCapabilities.flatMap((item) => {
        const id = typeof item?.id === "string" && /^custom-[a-z0-9-]{1,56}$/i.test(item.id)
          ? item.id : "";
        const label = typeof item?.label === "string" ? item.label.trim().slice(0, CAPABILITY_LIMITS.label) : "";
        const prompt = typeof item?.prompt === "string" ? item.prompt.trim().slice(0, CAPABILITY_LIMITS.prompt) : "";
        if (!id || !label || !prompt || seen.has(id)) return [];
        seen.add(id);
        return [{ id, label, prompt }];
      }).slice(0, CAPABILITY_LIMITS.custom);
    }
    const knownCapabilityIds = new Set([
      ...CAPABILITY_DEFAULTS.map((card) => card.id),
      ...next.customCapabilities.map((card) => card.id),
    ]);
    if (Array.isArray(stored.capabilityIds)) {
      next.capabilityIds = [...new Set(stored.capabilityIds.filter((id) =>
        typeof id === "string" && knownCapabilityIds.has(id)))].slice(0, CAPABILITY_LIMITS.active);
    } else {
      next.capabilityIds = next.capabilityIds.filter((id) => knownCapabilityIds.has(id));
    }
    if (next.wallpaper.source !== "default" &&
        !Number.isFinite(stored.wallpaper?.fitModeVersion)) {
      next.wallpaper.fit = "smart";
      next.wallpaper.fitModeVersion = 1;
    }
    return next;
  };
  let settings = mergeSettings(safeJson(localStorage.getItem(STORAGE_KEY), null));
  const isLegacyDefaultVisual = (value) => (
    value.wallpaper?.source === "default" &&
    WALLPAPER_RANGES.every((range) => value.wallpaperRanges?.[range] === true) &&
    value.autoAccent === true &&
    value.ripples === false &&
    value.leaves === false &&
    value.glassMotion === true &&
    value.usageVisible === true &&
    value.performance?.animationFps === "system" &&
    Number(value.performance?.effectResolution) === 1 &&
    value.performance?.antialias === true &&
    value.performance?.pauseHidden === true &&
    value.performance?.domOptimization === true &&
    value.performance?.gpuHints === true &&
    value.effects?.global === "gaussian" &&
    EFFECT_RANGES.filter((range) => range !== "global")
      .every((range) => value.effects?.[range] === "inherit") &&
    FONT_RANGES.every((range) =>
      value.fonts?.[range] === "inherit" && value.colors?.[range] === "inherit")
  );
  // v4 previews could persist `customized: true` even after every control was
  // returned to its default. Normalize that stale bit so an untouched control
  // panel is pixel-equivalent to the accepted legacy page.
  const normalizedLegacyDefault = isLegacyDefaultVisual(settings);
  if (normalizedLegacyDefault) settings.customized = false;
  const persist = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch {}
  };
  persist();
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const setAttr = (name, value) => {
    const normalized = String(value);
    if (root.getAttribute(name) !== normalized) root.setAttribute(name, normalized);
  };
  const setVar = (name, value) => {
    if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
  };
  const removeVar = (name) => root.style.removeProperty(name);

  const openDb = () => new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error("IndexedDB unavailable"));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DB_STORE)) {
        request.result.createObjectStore(DB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB failed"));
  });
  const dbGet = async (key) => {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(DB_STORE, "readonly");
        const request = transaction.objectStore(DB_STORE).get(key);
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  };
  const dbPut = async (key, value) => {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(DB_STORE, "readwrite");
        transaction.objectStore(DB_STORE).put(value, key);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  };

  const sourceForWallpaper = async (generation) => {
    if (settings.wallpaper.source === "wallpaper-engine") {
      const item = runtime.wallpaperEngine?.catalog?.find((candidate) =>
        candidate.id === settings.wallpaper.id);
      if (item?.usable !== false && item?.playable && item.contentUrl) {
        const contentUrl = item.appContentUrl || item.contentUrl;
        return {
          url: contentUrl,
          fallbackUrl: item.appPreviewUrl || item.previewUrl || "",
          type: /^video/i.test(item.type) || /\.(?:mp4|webm|m4v|mov)(?:$|\?)/i.test(contentUrl)
            ? "video" : "image",
          name: item.title,
          crossOrigin: /^https?:/i.test(contentUrl),
        };
      }
      if (item?.usable !== false && (item?.appPreviewUrl || item?.previewUrl)) {
        const previewUrl = item.appPreviewUrl || item.previewUrl;
        return {
          url: previewUrl,
          type: "image",
          name: item.title,
          crossOrigin: /^https?:/i.test(previewUrl),
        };
      }
    }
    if (settings.wallpaper.source === "imported") {
      const record = await dbGet("wallpaper").catch(() => null);
      if (destroyed || generation !== mediaGeneration) return null;
      if (record?.blob instanceof Blob) {
        if (importedWallpaperUrl) URL.revokeObjectURL(importedWallpaperUrl);
        importedWallpaperUrl = URL.createObjectURL(record.blob);
        return {
          url: importedWallpaperUrl,
          type: String(record.type || record.blob.type).startsWith("video/") ? "video" : "image",
          name: record.name || "导入壁纸",
        };
      }
    }
    return { url: artUrl, type: "image", name: theme.name || "当前主题壁纸" };
  };

  const setControlAccent = (value) => {
    if (value) setVar("--ds-user-accent", value);
    else removeVar("--ds-user-accent");
    refreshTheme();
  };

  const updateAccentFromMedia = async (node) => {
    if (!settings.autoAccent || !node) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 12;
      canvas.height = 12;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(node, 0, 0, 12, 12);
      const data = ctx.getImageData(0, 0, 12, 12).data;
      let red = 0;
      let green = 0;
      let blue = 0;
      let weight = 0;
      for (let index = 0; index < data.length; index += 4) {
        if (data[index + 3] < 96) continue;
        const max = Math.max(data[index], data[index + 1], data[index + 2]);
        const min = Math.min(data[index], data[index + 1], data[index + 2]);
        const sampleWeight = 1 + (max - min) / 48;
        red += data[index] * sampleWeight;
        green += data[index + 1] * sampleWeight;
        blue += data[index + 2] * sampleWeight;
        weight += sampleWeight;
      }
      if (weight < 1 || destroyed || !settings.autoAccent) return;
      const rgb = [red, green, blue].map((value) => Math.round(value / weight));
      setControlAccent(`rgb(${rgb.join(", ")})`);
    } catch {
      // A remote image can prohibit canvas sampling. Keep the previous accent.
    }
  };

  const applyCustomAccent = () => {
    if (settings.autoAccent) return;
    const value = /^#[\da-f]{6}$/i.test(settings.customAccent) ? settings.customAccent : "#78c95a";
    setControlAccent(value);
  };

  const configureMediaNode = async () => {
    if (!mediaLayer) return;
    const generation = ++mediaGeneration;
    wallpaperBackdropNode?.remove();
    imageNode?.remove();
    videoNode?.remove();
    wallpaperBackdropNode = null;
    imageNode = null;
    videoNode = null;
    if (settings.wallpaper.source === "default") {
      setAttr("data-dream-wallpaper-source", "default");
      settings.wallpaper.name = theme.name || "当前主题壁纸";
      if (settings.autoAccent) setControlAccent(null);
      else refreshTheme();
      renderWallpaperStatus();
      return;
    }
    if (settings.wallpaper.source === "wallpaper-engine") {
      const item = runtime.wallpaperEngine?.catalog?.find((candidate) =>
        candidate.id === settings.wallpaper.id);
      if (!item || item.usable === false) {
        settings.wallpaper = {
          ...settings.wallpaper,
          source: "default",
          id: null,
          name: theme.name || "当前主题壁纸",
        };
        persist();
        setAttr("data-dream-wallpaper-source", "default");
        if (settings.autoAccent) setControlAccent(null);
        else refreshTheme();
        renderWallpaperStatus();
        return;
      }
    }
    setAttr("data-dream-wallpaper-source", "custom");
    refreshTheme();
    const source = await sourceForWallpaper(generation);
    if (destroyed || generation !== mediaGeneration) return;
    const mountWallpaperBackdrop = (url) => {
      wallpaperBackdropNode?.remove();
      wallpaperBackdropNode = null;
      if (!url || generation !== mediaGeneration) return;
      wallpaperBackdropNode = document.createElement("img");
      wallpaperBackdropNode.setAttribute("data-dream-wallpaper-media", "backdrop");
      wallpaperBackdropNode.alt = "";
      wallpaperBackdropNode.decoding = "async";
      if (/^https?:/i.test(url)) wallpaperBackdropNode.crossOrigin = "anonymous";
      wallpaperBackdropNode.src = url;
      mediaLayer.prepend(wallpaperBackdropNode);
    };
    const applyMediaFit = (node) => {
      const width = Number(node.videoWidth || node.naturalWidth || 0);
      const height = Number(node.videoHeight || node.naturalHeight || 0);
      const requested = ["cover", "contain"].includes(settings.wallpaper.fit)
        ? settings.wallpaper.fit : "smart";
      let resolved = requested;
      if (requested === "smart") {
        const sourceRatio = width > 0 && height > 0 ? width / height : 0;
        const viewportRatio = innerWidth / Math.max(1, innerHeight);
        const mismatch = sourceRatio > 0
          ? Math.max(sourceRatio / viewportRatio, viewportRatio / sourceRatio) : 1;
        resolved = mismatch > 1.18 ? "contain" : "cover";
      }
      node.style.objectFit = resolved;
      node.dataset.dreamWallpaperFit = resolved;
      if (resolved === "contain") {
        mountWallpaperBackdrop(source.fallbackUrl || source.url);
      } else {
        wallpaperBackdropNode?.remove();
        wallpaperBackdropNode = null;
      }
    };
    const common = (node) => {
      node.setAttribute("data-dream-wallpaper-media", "foreground");
      node.style.objectFit = settings.wallpaper.fit === "contain" ? "contain" : "cover";
      const clarity = clamp(Number(settings.wallpaper.clarity) || 100, 80, 130);
      const contrast = 1 + (clarity - 100) * 0.004;
      const saturation = 1 + (clarity - 100) * 0.0015;
      node.style.filter = clarity === 100
        ? "none" : `contrast(${contrast.toFixed(3)}) saturate(${saturation.toFixed(3)})`;
      if (source.crossOrigin) node.crossOrigin = "anonymous";
      return node;
    };
    const mountImage = (url) => {
      if (!url || generation !== mediaGeneration) return;
      videoNode?.remove();
      videoNode = null;
      imageNode?.remove();
      imageNode = common(document.createElement("img"));
      imageNode.decoding = "async";
      const image = imageNode;
      image.addEventListener("load", () => {
        if (destroyed || generation !== mediaGeneration) return;
        applyMediaFit(image);
        updateAccentFromMedia(image);
      }, { once: true });
      imageNode.src = url;
      mediaLayer.prepend(imageNode);
    };
    if (source.type === "video") {
      videoNode = common(document.createElement("video"));
      videoNode.autoplay = true;
      videoNode.loop = true;
      videoNode.muted = true;
      videoNode.playsInline = true;
      videoNode.preload = "auto";
      const video = videoNode;
      video.addEventListener("loadeddata", () => {
        if (destroyed || generation !== mediaGeneration) return;
        applyMediaFit(video);
        updateAccentFromMedia(video);
      }, { once: true });
      videoNode.addEventListener("error", () => mountImage(source.fallbackUrl), { once: true });
      videoNode.src = source.url;
      mediaLayer.prepend(videoNode);
      videoNode.play().catch(() => {});
    } else {
      mountImage(source.url);
    }
    settings.wallpaper.name = source.name;
    if (!settings.autoAccent) applyCustomAccent();
    renderWallpaperStatus();
  };

  const sizeCanvases = () => {
    if (!rippleCanvas || !leafCanvas) return;
    const sidebar = document.querySelector('[data-ds-part="sidebar"]');
    const sidebarRight = sidebar?.getBoundingClientRect?.().right;
    setVar("--dream-sidebar-width", `${Math.max(0, Math.round(sidebarRight || 0))}px`);
    const scale = clamp(Number(settings.performance.effectResolution) || 1, 0.5, 1);
    const ratio = Math.min(devicePixelRatio || 1, 2) * scale;
    const width = Math.max(1, Math.round(innerWidth * ratio));
    const height = Math.max(1, Math.round(innerHeight * ratio));
    for (const canvas of [rippleCanvas, leafCanvas]) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${innerWidth}px`;
        canvas.style.height = `${innerHeight}px`;
      }
    }
    rippleContext = rippleCanvas.getContext("2d", { alpha: true, desynchronized: true });
    leafContext = leafCanvas.getContext("2d", { alpha: true, desynchronized: true });
    if (rippleContext) rippleContext.imageSmoothingEnabled = settings.performance.antialias;
    if (leafContext) leafContext.imageSmoothingEnabled = settings.performance.antialias;
  };

  const mediaPoint = (clientX, clientY) => {
    const scaleX = (rippleCanvas?.width || innerWidth) / Math.max(1, innerWidth);
    const scaleY = (rippleCanvas?.height || innerHeight) / Math.max(1, innerHeight);
    return { x: clientX * scaleX, y: clientY * scaleY, scale: (scaleX + scaleY) / 2 };
  };

  const drawRipples = () => {
    if (!rippleContext || !rippleCanvas) return;
    rippleContext.clearRect(0, 0, rippleCanvas.width, rippleCanvas.height);
    if (!settings.ripples) {
      ripples = [];
      return;
    }
    const next = [];
    for (const ripple of ripples) {
      ripple.life += 1;
      const progress = ripple.life / ripple.duration;
      if (progress >= 1) continue;
      const radius = ripple.start + progress * ripple.max;
      const alpha = (1 - progress) * 0.34;
      rippleContext.beginPath();
      rippleContext.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
      rippleContext.strokeStyle = `rgba(255,255,255,${alpha})`;
      rippleContext.lineWidth = Math.max(1, 2.2 * ripple.scale * (1 - progress * 0.6));
      rippleContext.stroke();
      rippleContext.beginPath();
      rippleContext.arc(ripple.x, ripple.y, radius * 0.72, 0, Math.PI * 2);
      rippleContext.strokeStyle = `rgba(116,211,164,${alpha * 0.62})`;
      rippleContext.lineWidth = Math.max(0.8, 1.3 * ripple.scale);
      rippleContext.stroke();
      next.push(ripple);
    }
    ripples = next;
  };

  const seedLeaves = () => {
    const count = Math.round(18 * clamp(Number(settings.performance.effectResolution) || 1, 0.5, 1));
    leaves = Array.from({ length: count }, (_, index) => ({
      x: Math.random() * (leafCanvas?.width || innerWidth),
      y: Math.random() * (leafCanvas?.height || innerHeight),
      size: 5 + Math.random() * 11,
      speed: 0.25 + Math.random() * 0.55,
      drift: Math.random() * Math.PI * 2,
      spin: Math.random() * Math.PI * 2,
      hue: 86 + Math.random() * 34,
      delay: index / count,
    }));
  };

  const drawLeaves = () => {
    if (!leafContext || !leafCanvas) return;
    leafContext.clearRect(0, 0, leafCanvas.width, leafCanvas.height);
    if (!settings.leaves) return;
    if (!leaves.length) seedLeaves();
    const ratio = leafCanvas.height / Math.max(1, innerHeight);
    for (const leaf of leaves) {
      leaf.y += leaf.speed * ratio;
      leaf.x += Math.sin(leaf.drift += 0.009) * 0.34 * ratio;
      leaf.spin += 0.012;
      if (leaf.y > leafCanvas.height + 30) {
        leaf.y = -30;
        leaf.x = Math.random() * leafCanvas.width;
      }
      leafContext.save();
      leafContext.translate(leaf.x, leaf.y);
      leafContext.rotate(leaf.spin);
      leafContext.scale(1, 0.58);
      leafContext.beginPath();
      leafContext.ellipse(0, 0, leaf.size * ratio, leaf.size * 0.58 * ratio, 0, 0, Math.PI * 2);
      leafContext.fillStyle = `hsla(${leaf.hue}, 64%, 50%, .52)`;
      leafContext.fill();
      leafContext.strokeStyle = "rgba(255,255,255,.34)";
      leafContext.lineWidth = Math.max(0.6, ratio * 0.7);
      leafContext.stroke();
      leafContext.restore();
    }
  };

  const animationLoop = (timestamp) => {
    animationFrame = 0;
    if (destroyed || !mediaLayer || root.hasAttribute("data-dream-idle") || root.hasAttribute("data-dream-viewing-image")) return;
    const fpsSetting = settings.performance.animationFps;
    const fps = fpsSetting === "system" ? 0 : clamp(Number(fpsSetting) || 60, 24, 165);
    const interval = fps ? 1000 / fps : 0;
    if (!interval || timestamp - lastAnimationAt >= interval) {
      lastAnimationAt = timestamp;
      drawRipples();
      drawLeaves();
    }
    if (settings.ripples || settings.leaves) animationFrame = requestAnimationFrame(animationLoop);
  };
  const ensureAnimation = () => {
    if (!root.hasAttribute("data-dream-idle") && !root.hasAttribute("data-dream-viewing-image") &&
      (settings.ripples || settings.leaves) && !animationFrame &&
      !(settings.performance.pauseHidden && document.hidden)) {
      animationFrame = requestAnimationFrame(animationLoop);
    }
  };

  const applyRangeSettings = () => {
    const effectTokens = {
      gaussian: { filter: "blur(26px) saturate(1.24)", fill: "transparent", blur: "26px" },
      liquid: { filter: "blur(32px) saturate(1.48) contrast(1.035)", fill: "transparent", blur: "32px" },
      blur: { filter: "blur(14px) saturate(1.06)", fill: "transparent", blur: "14px" },
      clear: { filter: "none", fill: "transparent", blur: "0px" },
    };
    const globalEffect = effectTokens[settings.effects.global] || effectTokens.gaussian;
    setAttr("data-dream-control-customized", settings.customized ? "on" : "off");
    if (settings.customized) root.style.setProperty("--dream-glass-blur", globalEffect.blur);
    else root.style.removeProperty("--dream-glass-blur");
    setAttr("data-dream-auto-accent", settings.autoAccent ? "on" : "off");
    setAttr("data-dream-ripples", settings.ripples ? "on" : "off");
    setAttr("data-dream-leaves", settings.leaves ? "on" : "off");
    if (!settings.glassMotion) clearPointer();
    setAttr("data-dream-glass-motion", settings.glassMotion ? "on" : "off");
    setAttr("data-dream-dom-optimization", settings.performance.domOptimization ? "on" : "off");
    setAttr("data-dream-gpu-hints", settings.performance.gpuHints ? "on" : "off");
    for (const range of WALLPAPER_RANGES) {
      setAttr(`data-dream-wallpaper-${range}`, settings.wallpaperRanges[range] === false ? "off" : "on");
    }
    for (const range of EFFECT_RANGES) {
      const effect = EFFECTS.has(settings.effects[range]) ? settings.effects[range] : "inherit";
      setAttr(`data-dream-effect-${range}`, effect);
      const tokens = effect === "inherit" ? globalEffect : (effectTokens[effect] || globalEffect);
      const followSidebar = effect === "inherit" && range !== "global" && range !== "sidebar";
      setVar(`--dream-filter-${range}`, followSidebar ? "var(--dream-filter-sidebar)" : tokens.filter);
      setVar(`--dream-fill-${range}`, tokens.fill);
    }
    for (const range of FONT_RANGES) {
      const font = String(settings.fonts[range] || "inherit").slice(0, 180);
      const color = String(settings.colors[range] || "inherit").slice(0, 64);
      const safeColor = /^(?:inherit|#[\da-f]{6})$/i.test(color) ? color : "inherit";
      setVar(`--dream-font-${range}`, font);
      setVar(`--dream-color-${range}`, safeColor);
      setAttr(`data-dream-font-${range}`, font === "inherit" ? "inherit" : "custom");
      setAttr(`data-dream-color-${range}`, safeColor === "inherit" ? "inherit" : "custom");
    }
    setVar("--dream-effect-resolution", String(settings.performance.effectResolution));
    setAttr("data-dream-antialias", settings.performance.antialias ? "on" : "off");
    if (!settings.autoAccent) applyCustomAccent();
    sizeCanvases();
    ensureAnimation();
    renderUsage();
  };

  const formatReset = (seconds) => {
    if (!Number.isFinite(Number(seconds))) return "未知";
    const delta = Math.max(0, Number(seconds) * 1000 - Date.now());
    const hours = Math.floor(delta / 3_600_000);
    const minutes = Math.floor((delta % 3_600_000) / 60_000);
    if (hours >= 24) return `${Math.floor(hours / 24)}天${hours % 24}小时`;
    if (hours > 0) return `${hours}小时${minutes}分`;
    return `${minutes}分钟`;
  };
  const usageWindowsHtml = (compact = false) => {
    const windows = Array.isArray(usageSnapshot?.windows) ? usageSnapshot.windows : [];
    const preferred = windows.filter(w => !compact || ["5h","7d"].includes(w.label));
    if (!preferred.length) return '<span class="usage-unavailable">额度暂不可用</span>';
    return preferred.map((window) => `
      <div class="usage-window${compact ? " compact" : ""}" ${compact && window.label === "7d" ? 'data-usage="week" role="button" tabindex="0"' : ""} title="${escapeHtml(window.label)} · ${escapeHtml(formatReset(window.resetsAt))}后重置">
        <span>${escapeHtml(window.label)}</span>
        <div class="usage-track"><i style="width:${window.unavailable ? 0 : clamp(Number(window.remainingPercent) || 0, 0, 100)}%"></i></div>
        <b>${window.unavailable ? "—" : `${Math.round(Number(window.remainingPercent) || 0)}%`}</b>
      </div>`).join("");
  };
  // Only visible reply and command surfaces need a moving gradient.
  let inkThread, inkObserver, inkVisibility;
  let confettiListening = false;
  const confettiNodes = new Set();
  let confettiText = new WeakMap();
  const confettiColors = ["#ff5368", "#ff9c43", "#f5d343", "#65cf80", "#42c8d6", "#7885f5", "#cf73e7"];
  const composerSelector = '[data-ds-part="composer"] .ProseMirror[contenteditable="true"]';
  const animatedSelector = '[data-response-update-host] [data-markdown-animated] [class*="FadeIn-"]';
  const graphemes = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  const typingEffects = new Set();
  const maxAnimatedGlyphs = 48;
  const maxAnimatedInsert = 512;
  const typingBuckets = Array.from({ length: 8 }, (_, i) => "ds-typing-" + i);
  const glyphInterval = text => {
    if (text.length > 4096) return 960 / (30 + text.length);
    const visible = text.replace(/\s/gu, "");
    let count = visible.length;
    if (/[\u{10000}-\u{10FFFF}\p{Mark}\u200D]/u.test(visible)) {
      count = 0;
      for (const _ of graphemes ? graphemes.segment(visible) : visible) count++;
    }
    return 960 / (30 + count);
  };
  const maskedLines = new Set();
  let typingTimer;
  const clearTypingMask = block => {
    block.style.removeProperty("mask");
    block.style.removeProperty("mask-composite");
    maskedLines.delete(block);
  };
  const advanceTyping = () => {
    const now = performance.now();
    const buckets = typingBuckets.map(() => []);
    const masks = new Map();
    const bursts = [];
    for (const effect of typingEffects) {
      const { range, input, block } = effect;
      if (!range.startContainer.isConnected || range.collapsed || document.hidden) {
        typingEffects.delete(effect);
        continue;
      }
      const elapsed = now - effect.start;
      const step = elapsed < 0 ? 0 : 1 + Math.floor(elapsed / 24);
      if (step >= buckets.length) { typingEffects.delete(effect); continue; }
      if (input) buckets[step].push(range);
      let rect;
      if (!input && block) {
        if (!masks.has(block)) masks.set(block, { box: block.getBoundingClientRect(), layers: [] });
        const { box, layers } = masks.get(block);
        rect = range.getBoundingClientRect();
        const alpha = (1 - step / 8).toFixed(3);
        const x = Math.round(rect.left - box.left);
        const y = Math.floor(rect.top - box.top);
        layers.push(`linear-gradient(rgb(0 0 0 / ${alpha}) 0 0) ${x}px ${y}px / ${Math.round(rect.right - box.left) - x}px ${Math.ceil(rect.height)}px no-repeat`);
      }
      if (elapsed >= 0 && !effect.fired) {
        effect.fired = true;
        if (bursts.length < 2) bursts.push(rect || range.getBoundingClientRect());
      }
    }
    for (const block of maskedLines) if (!masks.has(block)) clearTypingMask(block);
    for (const [block, { layers }] of masks) {
      block.style.mask = ["linear-gradient(black 0 0)", ...layers].join(",");
      block.style.maskComposite = "exclude";
      maskedLines.add(block);
    }
    for (const rect of bursts) burstAt(rect);
    if (window.CSS?.highlights) typingBuckets.forEach((name, i) => {
      if (buckets[i].length) CSS.highlights.set(name, new Highlight(...buckets[i]));
      else CSS.highlights.delete(name);
    });
    typingTimer = typingEffects.size ? requestAnimationFrame(advanceTyping) : null;
  };
  const burstAt = (rect) => {
    if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > innerHeight ||
        rect.right < 0 || rect.left > innerWidth || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (confettiNodes.size >= 112) return;
    for (let i = 0; i < confettiColors.length; i++) {
      const piece = document.createElement("i");
      piece.setAttribute("aria-hidden", "true");
      piece.style.cssText = `position:fixed;left:${rect.left + rect.width / 2}px;top:${rect.top + rect.height / 2}px;width:4px;height:7px;background:${confettiColors[i]};pointer-events:none;z-index:2147483647;border-radius:1px`;
      shadow.appendChild(piece);
      confettiNodes.add(piece);
      const angle = Math.random() * Math.PI * 2;
      const distance = 14 + Math.random() * 22;
      const animation = piece.animate([
        { transform: "translate(-50%, -50%) rotate(0deg)", opacity: 1 },
        { transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance + 18}px) rotate(${Math.random() * 420 - 210}deg)`, opacity: 0 },
      ], { duration: 550 + Math.random() * 250, easing: "ease-out" });
      animation.onfinish = () => { confettiNodes.delete(piece); piece.remove(); };
    }
  };
  const burstText = (element, start, end, text) => {
    if (document.hidden || root.hasAttribute("data-dream-idle") || root.hasAttribute("data-dream-viewing-image") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const input = element.matches(composerSelector);
    // Bulk inserts paint natively, before segmentation, ranges or layout.
    if (end - start > maxAnimatedInsert || text.length > 16384) {
      for (const effect of typingEffects) if (effect.input === input) typingEffects.delete(effect);
      return;
    }
    const parts = graphemes ? Array.from(graphemes.segment(text.slice(start, end)), part => part.segment) : Array.from(text.slice(start, end));
    if (parts.length > maxAnimatedGlyphs) {
      for (const part of parts.splice(0, parts.length - maxAnimatedGlyphs)) start += part.length;
    }
    const lane = [...typingEffects].filter(effect => effect.input === input);
    for (let i = 0; i < lane.length + parts.length - maxAnimatedGlyphs; i++) typingEffects.delete(lane[i]);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let node, length = 0;
    while ((node = walker.nextNode())) {
      nodes.push({ node, start: length, end: length + node.length });
      length += node.length;
      if (length >= end) break;
    }
    let offset = start, nodeIndex = 0;
    const scope = input ? element : element.closest("[data-response-update-host]") || element;
    const interval = glyphInterval(scope === element ? text : scope.textContent);
    const block = input ? null : element.closest("p,li,h1,h2,h3,h4,h5,h6,th,td");
    const now = performance.now();
    // Retiming only the pending tail keeps streaming chunks in order.
    let nextStart = now;
    for (const effect of typingEffects) {
      if (effect.scope !== scope || effect.range.collapsed || !effect.range.startContainer.isConnected) continue;
      if (effect.start > now && !effect.fired) effect.start = Math.min(effect.start, nextStart);
      nextStart = Math.max(now, effect.start + interval);
    }
    for (const part of parts) {
      const next = offset + part.length;
      while (nodes[nodeIndex]?.end <= offset) nodeIndex++;
      const first = nodes[nodeIndex];
      while (nodes[nodeIndex]?.end < next) nodeIndex++;
      const last = nodes[nodeIndex];
      if (first && last && !/^\s+$/u.test(part)) {
        const range = document.createRange();
        range.setStart(first.node, offset - first.start);
        range.setEnd(last.node, next - last.start);
        typingEffects.add({ range, input, block, scope, start: nextStart, fired: false });
        nextStart += interval;
      }
      offset = next;
    }
    if (typingEffects.size && typingTimer == null) typingTimer = requestAnimationFrame(advanceTyping);
  };
  const updateConfettiText = (element, emit) => {
    const current = element.textContent || "";
    const previous = confettiText.get(element);
    confettiText.set(element, current);
    if (!current && element.matches(composerSelector)) {
      for (const effect of typingEffects) if (effect.scope === element) typingEffects.delete(effect);
      for (const name of typingBuckets) window.CSS?.highlights?.delete(name);
    }
    if (!emit || previous === undefined || current === previous) return;
    if (current.length - previous.length > maxAnimatedInsert || current.length > 16384) {
      burstText(element, 0, current.length, current);
      return;
    }
    let start = 0;
    while (start < previous.length && start < current.length && previous[start] === current[start]) start++;
    let oldEnd = previous.length, newEnd = current.length;
    while (oldEnd > start && newEnd > start && previous[oldEnd - 1] === current[newEnd - 1]) { oldEnd--; newEnd--; }
    if (newEnd > start) burstText(element, start, newEnd, current);
  };
  const composerBaseline = event => {
    const element = event.target.closest?.(composerSelector);
    if (element && !event.isComposing) updateConfettiText(element, false);
  };
  const composerInput = event => {
    const element = event.target.closest?.(composerSelector);
    if (element && !event.isComposing) updateConfettiText(element, true);
  };
  const composerCommit = event => {
    const element = event.target.closest?.(composerSelector);
    if (element) queueMicrotask(() => { if (element.isConnected) updateConfettiText(element, true); });
  };
  const startConfetti = () => {
    if (confettiListening) return;
    confettiListening = true;
    document.addEventListener("focusin", composerBaseline, true);
    document.addEventListener("beforeinput", composerBaseline, true);
    document.addEventListener("compositionstart", composerBaseline, true);
    document.addEventListener("compositionend", composerCommit, true);
    document.addEventListener("input", composerInput, true);
  };
  const stopConfetti = () => {
    document.removeEventListener("focusin", composerBaseline, true);
    document.removeEventListener("beforeinput", composerBaseline, true);
    document.removeEventListener("compositionstart", composerBaseline, true);
    document.removeEventListener("compositionend", composerCommit, true);
    document.removeEventListener("input", composerInput, true);
    cancelAnimationFrame(typingTimer);
    typingTimer = null;
    typingEffects.clear();
    for (const block of maskedLines) clearTypingMask(block);
    for (const name of typingBuckets) window.CSS?.highlights?.delete(name);
    confettiListening = false;
    confettiText = new WeakMap();
    for (const piece of confettiNodes) { piece.getAnimations().forEach(animation => animation.cancel()); piece.remove(); }
    confettiNodes.clear();
  };
  const inkSurface = '[data-markdown-text-style="assistant-message"], [data-message-author-role="assistant"], [data-transcript-key][class*="commandRow-"], [data-local-conversation-item-target-ids]';
  const trackInk = (node, added) => {
    if (node.nodeType !== 1) return;
    const track = element => {
      if (added) inkVisibility.observe(element);
      else {
        inkVisibility.unobserve(element);
        element.removeAttribute("data-dream-ink-visible");
      }
    };
    if (node.matches(inkSurface)) track(node);
    node.querySelectorAll(inkSurface).forEach(track);
  };
  // Streaming Markdown can be replaced at completion. Keep its gradient
  // on the document clock even when React mounts a new paragraph.
  const alignInk = (event) => {
    if (event.animationName !== "nahida-flow") return;
    const flow = event.target.getAnimations().find(a => a.animationName === "nahida-flow");
    if (flow) flow.startTime = 0;
  };
  const clearInk = () => {
    stopConfetti();
    inkThread?.removeEventListener("animationstart", alignInk);
    inkObserver?.disconnect();
    inkVisibility?.disconnect();
    inkThread?.querySelectorAll("[data-dream-ink-visible]").forEach(node =>
      node.removeAttribute("data-dream-ink-visible"));
    inkThread = null;
  };
  const observeInk = () => {
    if (!window.IntersectionObserver) return;
    const thread = document.querySelector('[data-app-shell-active-page="true"] .messages-scroll:has(article[data-dot-message])')
      || document.querySelector('[data-app-shell-active-page="true"] .thread-scroll-container')
      || document.querySelector('.thread-scroll-container:not([data-app-shell-active-page="false"] *)');
    if (thread === inkThread) { startConfetti(); return; }
    clearInk();
    startConfetti();
    if (!thread) return;
    inkThread = thread;
    thread.addEventListener("animationstart", alignInk);
    inkVisibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        entry.target.toggleAttribute("data-dream-ink-visible", entry.isIntersecting);
      }
    });
    trackInk(thread, true);
    thread.querySelectorAll(animatedSelector).forEach(element => updateConfettiText(element, false));
    inkObserver = new MutationObserver(records => {
      const animated = new Set();
      for (const record of records) {
        for (const node of record.removedNodes) trackInk(node, false);
        for (const node of record.addedNodes) {
          trackInk(node, true);
          if (node.nodeType !== 1) continue;
          if (node.matches('[data-virtualized-turn]') || node.querySelector('[data-virtualized-turn]')) {
            node.querySelectorAll(animatedSelector).forEach(element => updateConfettiText(element, false));
          } else {
            if (node.matches(animatedSelector)) animated.add(node);
            node.querySelectorAll(animatedSelector).forEach(element => animated.add(element));
          }
        }
        const parent = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const element = parent?.closest(animatedSelector);
        if (element) animated.add(element);
      }
      // Markdown may arrive as thousands of tiny spans in one mutation batch.
      const animateFrom = Math.max(0, animated.size - maxAnimatedGlyphs);
      let position = 0;
      for (const element of animated) {
        const emit = position++ >= animateFrom;
        if (!element.isConnected) continue;
        if (!confettiText.has(element)) confettiText.set(element, "");
        updateConfettiText(element, emit);
      }
    });
    inkObserver.observe(thread, { childList: true, characterData: true, subtree: true });
  };

  const threadId = () => {
    const uuid = /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i;
    const location = window.location;
    const route = (location?.pathname || "") + (location?.hash || "");
    const active = document.querySelector('[aria-current="page"][href], [aria-current="page"][data-thread-id], [aria-current="page"][data-conversation-id]');
    const state = window.history?.state?.usr;
    const selected = document.querySelector('[data-ds-part="sidebar"] [aria-current="page"]');
    const values = [
      document.querySelector('[data-app-shell-active-page="true"] [data-above-composer-conversation-id]')?.getAttribute("data-above-composer-conversation-id"),
      route, state?.threadId, state?.conversationId, state?.thread?.id,
      selected?.getAttribute("data-testid"), selected?.querySelector("a[href]")?.getAttribute("href"),
      active?.getAttribute("data-thread-id"),
      active?.getAttribute("data-conversation-id"), active?.getAttribute("href"),
      document.querySelector('main[data-thread-id], main [data-thread-id]')?.getAttribute("data-thread-id"),
    ];
    for (const value of values) {
      const id = typeof value === "string" && value.match(uuid)?.[0];
      if (id) return id.toLowerCase();
    }
    return null;
  };
  let turnMeter, accessButton, modelButton, turnToolbar, turnResize, turnSyncTimer, modelObserver;
  let effortCapsule, effortThumb, effortLabels = [], effortLevels = [], effortSignature = "";
  let effortActive = 0, effortDrag = null, effortSwitching = false;
  const effortName = value => String(value || "");
  const modelShort = value => {
    const text = String(value || "").split("/").filter(Boolean).at(-1) || "";
    return text.length > 28 ? text.slice(0, 27) + "…" : text;
  };
  const selectedModelId = () => modelButton
    ?.querySelector("[data-model-selection-label]")?.getAttribute("data-model-selection-label") || null;
  const selectedEffort = () => modelButton?.getAttribute("data-selected-reasoning-effort") || null;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const waitFor = async (read, timeout) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const value = read();
      if (value) return value;
      await delay(16);
    }
    return null;
  };
  const effortWidth = () => Number.parseFloat(effortCapsule?.style.width) ||
    Number(effortCapsule?.clientWidth) || 0;
  const paintEffort = (index) => {
    if (!effortLevels.length) return 0;
    const active = Math.max(0, Math.min(effortLevels.length - 1, Number(index) || 0));
    effortActive = active;
    effortLabels.forEach((item, i) => {
      const selected = i === active;
      if (selected && !item.hasAttribute("data-active")) item.setAttribute("data-active", "");
      if (!selected && item.hasAttribute("data-active")) item.removeAttribute("data-active");
    });
    const segment = effortWidth() > 2 ? (effortWidth() - 2) / effortLevels.length : 0;
    if (effortThumb) {
      const widthStyle = segment ? segment + "px" : "";
      const transformStyle = "translateX(" + (active * segment) + "px)";
      if (effortThumb.style.width !== widthStyle) effortThumb.style.width = widthStyle;
      if (effortThumb.style.transform !== transformStyle) effortThumb.style.transform = transformStyle;
      const svg = effortThumb.querySelector?.("svg");
      const rect = svg?.querySelector?.("rect");
      if (svg && rect && segment && svg.getAttribute("viewBox") !== "0 0 " + segment + " 20") {
        svg.setAttribute("viewBox", "0 0 " + segment + " 20");
        rect.setAttribute("width", String(Math.max(0, segment - 2)));
      }
    }
    if (effortCapsule) {
      effortCapsule.setAttribute("aria-valuenow", String(active + 1));
      effortCapsule.setAttribute("aria-valuemax", String(effortLevels.length));
      effortCapsule.setAttribute("aria-valuetext", effortName(effortLevels[active]));
      effortCapsule.title = "推理档位 " + effortName(effortLevels[active]) + " · 点击或拖动切换";
    }
    return active;
  };
  const ensureEffortCapsule = () => {
    if (effortCapsule || !shadow) return;
    effortCapsule = document.createElement("div");
    effortCapsule.className = "effort-capsule";
    effortCapsule.hidden = true;
    effortCapsule.tabIndex = 0;
    effortCapsule.setAttribute("role", "slider");
    effortCapsule.setAttribute("aria-label", "模型推理档位");
    effortCapsule.setAttribute("aria-valuemin", "1");
    effortThumb = document.createElement("span");
    effortThumb.className = "effort-thumb";
    effortThumb.setAttribute("aria-hidden", "true");
    const motion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "" : '<animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="4s" repeatCount="indefinite"/>';
    effortThumb.innerHTML = `<svg class="effort-thumb-ring" aria-hidden="true">
      <defs><linearGradient id="dream-effort-rainbow" x1="0" y1="0" x2="1" y2="0">
        ${motion}
        <stop offset="0" stop-color="#18b58b"/><stop offset=".2" stop-color="#39c8ef"/>
        <stop offset=".4" stop-color="#8067ff"/><stop offset=".6" stop-color="#f05baf"/>
        <stop offset=".8" stop-color="#ffab45"/><stop offset="1" stop-color="#83d445"/>
      </linearGradient></defs>
      <rect x="1" y="1" width="58" height="18" rx="9" ry="9" fill="none"
        stroke="url(#dream-effort-rainbow)" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>`;
    effortCapsule.appendChild(effortThumb);
    shadow.appendChild(effortCapsule);
    effortCapsule.addEventListener("pointerdown", onEffortPointerDown);
    effortCapsule.addEventListener("pointermove", onEffortPointerMove);
    effortCapsule.addEventListener("pointerup", onEffortPointerUp);
    effortCapsule.addEventListener("pointercancel", onEffortPointerCancel);
    effortCapsule.addEventListener("keydown", onEffortKeyDown);
  };
  const renderEffortLabels = (levels, model) => {
    const signature = levels.join("|");
    if (signature === effortSignature && effortCapsule?.getAttribute("data-model") === (model || "")) return;
    effortSignature = signature;
    effortLevels = [...levels];
    if (effortCapsule) effortCapsule.setAttribute("data-model", model || "");
    for (const label of effortLabels) label.remove();
    effortLabels = levels.map((level) => {
      const label = document.createElement("span");
      label.className = "effort-label";
      label.textContent = effortName(level);
      label.setAttribute("data-effort", level);
      effortCapsule.appendChild(label);
      return label;
    });
  };
  const positionEffortCapsule = (left, right, width) => {
    if (!effortCapsule) return;
    const native = selectedEffort();
    const all = activeOptions(nativePicker()).map(o => o.reasoningEffort);
    if (!all.length || !all.includes(native) || width < 100) {
      effortCapsule.hidden = true;
      return;
    }
    renderEffortLabels(all, selectedModelId());
    if (width < 28 * all.length) {
      effortCapsule.hidden = true;
      return;
    }
    effortCapsule.hidden = false;
    effortCapsule.setAttribute("data-shell", root.getAttribute("data-dream-shell") || "light");
    effortCapsule.setAttribute("data-pending", effortSwitching ? "true" : "false");
    const capsuleWidth = Math.floor(Math.min(width, Math.max(240, Math.min(440, all.length * 62))));
    effortCapsule.style.fontSize = Math.min(11, (capsuleWidth / all.length - 3) / (all.includes("persistent") ? 5.1 : 3.9)) + "px";
    const widthValue = capsuleWidth + "px";
    const leftValue = ((left.right + right.left) / 2) + "px";
    const topValue = (left.top + left.height / 2) + "px";
    if (effortCapsule.style.width !== widthValue) effortCapsule.style.width = widthValue;
    if (effortCapsule.style.left !== leftValue) effortCapsule.style.left = leftValue;
    if (effortCapsule.style.top !== topValue) effortCapsule.style.top = topValue;
    const nativeIndex = Math.max(0, all.indexOf(native));
    paintEffort(effortDrag || effortSwitching ? Math.min(effortActive, all.length - 1) : nativeIndex);
  };
  const positionTurnMeter = () => {
    if (!turnMeter) return;
    if (!accessButton?.isConnected || !modelButton?.isConnected) {
      turnMeter.hidden = true;
      if (effortCapsule) effortCapsule.hidden = true;
      return;
    }
    const left = accessButton.getBoundingClientRect();
    const right = modelButton.getBoundingClientRect();
    const width = right.left - left.right - 8;
    const turn = usageSnapshot?.turn;
    const current = turn && turn.id === threadId() ? turn : null;
    const requestTps = current?.route?.requestTps;
    const speed = Number.isFinite(requestTps) ? requestTps.toFixed(1) + " TPS"
      : Number.isFinite(current?.tps) ? "均 " + current.tps.toFixed(1) + " TPS" : "TPS 待采样";
    const cost = Number.isFinite(current?.usd)
      ? "$" + current.usd.toFixed(current.usd < 0.01 ? 4 : 2) : "—";
    const tokens = Number.isFinite(current?.tokens) ? formatTokens(current.tokens) + " tok" : "—";
    const quotas = current?.quota?.map(q => q.label + " ≈" + q.percent + "%") || [];
    const amount = quotas[0] || tokens;
    const requested = current?.model;
    const selected = selectedModelId();
    const route = current?.route;
    const response = route?.served || current?.responseModel;
    const warning = [route?.changed && "模型变更",route?.lower && "档位降低"].filter(Boolean).join(" · ");
    const model = response && !current.ended
      ? (!route && current.inferred ? "≈" : "") + modelShort(response)
      : modelShort(selected || response || requested);
    const effort = (!current?.ended && route?.effort) || selectedEffort() || current?.effort;
    const effortText = effort ? effortName(effort) : "";
    const threads = usageSnapshot?.analytics?.threads;
    const activeId = current?.id || threadId();
    const agents = activeId && threads ? threads.find(row => row.id === activeId)?.agentCount ?? 0 : "—";
    const bytes = current?.sessionBytes;
    const size = Number.isSafeInteger(bytes) ? (bytes / 1000000).toFixed(1) + " MB" : "—";
    const full = [speed, model, effortText ? "档位 " + effortText : "", "子代理运行中 " + agents,
      "对话 " + size, "本轮 " + amount, "API ≈" + cost]
      .filter(Boolean).join("  ·  ");
    turnMeter.hidden = width < 48 || !left.width || !right.width || Math.abs(left.top - right.top) > 22;
    if (turnMeter.hidden) {
      if (effortCapsule) effortCapsule.hidden = true;
      return;
    }
    positionEffortCapsule(left, right, width);
    const shortQuota = quotas.length ? "≈" + current.quota[0].percent + "%" : tokens;
    const meterWidth = Math.max(width, (turnToolbar?.getBoundingClientRect?.().width || 0) - 160);
    const compact = [speed, model, effortText, "子代理 " + agents, size, shortQuota, cost];
    const label = meterWidth >= (model ? 610 : 430) ? full
      : compact.slice(0, meterWidth >= 420 ? 7 : meterWidth >= 300 ? 5 : 4).filter(Boolean).join(" · ");
    const display = warning ? "⚠ " + warning + " · " + label : label;
    if (turnMeter.textContent !== display) turnMeter.textContent = display;
    const toolbarRect = turnToolbar?.getBoundingClientRect?.();
    const leftBottom = Number.isFinite(left.bottom) ? left.bottom : left.top + (left.height || 0);
    const rightBottom = Number.isFinite(right.bottom) ? right.bottom : right.top + (right.height || 0);
    const barBottom = Number.isFinite(toolbarRect?.bottom) ? toolbarRect.bottom : 0;
    const rowBottom = Math.max(leftBottom, rightBottom, barBottom);
    const viewport = Number(window.innerHeight) || 0;
    turnMeter.style.left = ((left.right + right.left) / 2) + "px";
    turnMeter.style.top = (viewport > 20 ? Math.min(rowBottom + 6, viewport - 12) : rowBottom + 6) + "px";
    turnMeter.style.maxWidth = meterWidth + "px";
    turnMeter.title = current
      ? [full, Number.isFinite(current.tokens) ? "本轮共 " + current.tokens.toLocaleString() + " tokens" : "",
        requested ? "实际请求模型 " + requested : "请求模型等待记录",
        route ? "Magpie 上游记录 " + (route.provider || "未知供应商") + " · " + route.served +
          " · " + (route.effort || "未记录档位") : "未匹配到 Magpie 上游记录",
        warning,
        current.responseModel ? (current.inferred ? "指纹推测模型 " : "响应记录模型 ") + current.responseModel : "尚无响应模型记录",
        current.fingerprint ? "后端指纹 " + current.fingerprint : "未提供后端指纹",
        selected && selected !== response ? "输入框选择 " + selected : "",
        current.effort ? "本轮请求档位 " + effortName(current.effort) : "",
        Number.isFinite(requestTps) ? "TPS 按最近一次模型请求的输出量和耗时计算，含首字等待，不计请求之间的空闲" : "",
        Number.isFinite(current.tps) ? "本轮平均 " + current.tps.toFixed(1) + " TPS，包含工具等待，结束后停止计时" : "",
        quotas.length ? "账号窗口变化 " + quotas.join(" / ") + "，可能包含并发用量" : "暂无额度快照，显示本轮 Token 数",
        "按标准 API 价格估算，已区分缓存命中，不代表实际扣费"].filter(Boolean).join("\n")
      : full + "\n等待当前会话的本轮用量快照";
    turnMeter.setAttribute("aria-label", turnMeter.title);
    turnMeter.style.fontSize = width < 154 ? "10px" : "11px";
  };
  const setEffortHighlight = (index) => paintEffort(index);
  const effortIndexFromX = (clientX) => {
    const rect = effortCapsule?.getBoundingClientRect?.();
    if (!rect?.width || !effortLevels.length) return effortActive;
    const segment = (rect.width - 2) / effortLevels.length;
    return Math.max(0, Math.min(effortLevels.length - 1,
      Math.floor((clientX - rect.left - 1) / segment)));
  };
  const previewEffortFromX = (clientX) => {
    return setEffortHighlight(effortIndexFromX(clientX));
  };
  const nativePicker = () => {
    if (!modelButton) return null;
    const key = Object.keys(modelButton).find(k => k.startsWith("__reactFiber$"));
    let node = modelButton[key];
    while (node && !node.memoizedProps?.powerSelections) node = node.return;
    if (!node) return null;
    let owner = node;
    while (owner.return) owner = owner.return;
    const props = (owner.stateNode?.current === owner ? node : node.alternate)?.memoizedProps;
    return Array.isArray(props?.powerSelections) && typeof props.onSelectPower === "function" ? props : null;
  };
  const activeOptions = picker => picker?.powerSelections.filter(o =>
    o.model === selectedModelId() && !o.isLocked && (!o.isCurrentOnly || o.reasoningEffort === selectedEffort())) || [];
  let restartTimer, restartTicket, queuedLevel, noticeTimer;
  const hintEffort = text => {
    if (destroyed) return;
    effortCapsule.setAttribute("data-note", text);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => effortCapsule?.removeAttribute("data-note"), 4800);
  };
  const cancelRestart = () => {
    clearTimeout(restartTimer);
    restartTicket = null;
    effortCapsule?.removeAttribute("data-note");
  };
  const composerAction = pattern => [...(modelButton?.closest("[data-codex-composer-root]")?.querySelectorAll("button") || [])]
    .find(b => b.offsetWidth && !b.disabled && pattern.test(b.getAttribute("aria-label")));
  const stopAction = () => composerAction(/^(停止|停止生成|Stop|Stop generating)$/i);
  const scheduleRestart = (id, model, level) => {
    const turn = usageSnapshot?.turn;
    if (!id || turn?.id !== id || !turn.startedAt || turn.ended || !turn.effort ||
        turn.effort === level || !stopAction()) return;
    const ticket = restartTicket = { id, startedAt:turn.startedAt };
    const valid = () => !destroyed && ticket === restartTicket && threadId() === id &&
      selectedModelId() === model && selectedEffort() === level &&
      usageSnapshot?.turn?.id === id && usageSnapshot.turn.startedAt === ticket.startedAt &&
      !document.hidden && !waiting.has(id) && modelButton?.isConnected &&
      !document.querySelector('[aria-modal=true][data-state=open],[data-app-shell-active-page=true] [data-composer-request-card]') &&
      !modelButton.closest("[data-codex-composer-root]")?.querySelector(".ProseMirror")?.textContent.trim();
    hintEffort("5 秒后停止并续聊 · 再点当前档取消");
    restartTimer = setTimeout(async () => {
      const stop = stopAction();
      if (!valid() || !stop || usageSnapshot.turn.ended || usageSnapshot.turn.effort === level) {
        if (ticket === restartTicket) cancelRestart();
        return;
      }
      ticket.stopping = true;
      stop.click();
      const resume = await waitFor(() => !valid() || (!stopAction() &&
        composerAction(/^(继续|Continue|Resume)$/i)), 12000);
      if (!valid()) {
        if (ticket === restartTicket) {
          restartTicket = null;
          if (id === threadId() && usageSnapshot.turn?.ended) hintEffort("对话已停止，请检查后继续");
        }
        return;
      }
      restartTicket = null;
      if (!resume || resume === true) return hintEffort("未找到继续按钮，请手动继续");
      resume.click();
      hintEffort("已点击继续 · 等待新请求");
    }, 5000);
  };
  const applyEffort = async index => {
    const level = effortLevels[index], id = threadId(), model = selectedModelId();
    cancelRestart();
    if (effortSwitching) {
      queuedLevel = { level, id, model };
      return;
    }
    if (!level || selectedEffort() === level) return positionTurnMeter();
    const picker = nativePicker();
    const target = activeOptions(picker).find(o => o.reasoningEffort === level);
    if (!target || picker.powerSelectionDisabled || modelButton.disabled) {
      hintEffort("当前档位不可用，请使用原生模型菜单");
      return positionTurnMeter();
    }
    const same = () => !destroyed && threadId() === id && selectedModelId() === model;
    const dialogSelector = '[role=dialog][aria-modal=true][data-state=open]';
    if (document.querySelector(dialogSelector)) return positionTurnMeter();
    effortSwitching = true;
    try {
      picker.onSelectPower(target);
      const result = await waitFor(() => !same() || selectedEffort() === level || document.querySelector(dialogSelector), 1600);
      if (!same()) return;
      if (result?.nodeType === 1 && ["ultra","persistent"].includes(level)) {
        const heading = result.querySelector("h2")?.textContent.trim() || "";
        const expected = new RegExp("^是否启用 " + level + " 搭配完整访问权限[？?]$", "i");
        if (expected.test(heading)) {
          const close = [...result.querySelectorAll('button[type=button]')].find(b => b.textContent.trim() === "关闭对话框");
          close?.click();
          hintEffort("已取消权限变更，请在模型菜单中确认");
          return;
        }
      }
      if (selectedEffort() !== level) return hintEffort("档位未生效，请检查原生模型菜单");
      if (!queuedLevel) scheduleRestart(id,model,level);
    } catch (error) {
      console.warn("[dream-skin] reasoning switch failed",error);
      hintEffort("切换失败，请使用原生模型菜单");
    } finally {
      effortSwitching = false;
      const next = queuedLevel;
      queuedLevel = null;
      if (next && same() && next.model === model && next.id === id) applyEffort(effortLevels.indexOf(next.level));
      else if (!destroyed) positionTurnMeter();
    }
  };
  const onEffortPointerDown = (event) => {
    if (!effortLevels.length) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    cancelRestart();
    effortDrag = { pointerId:event.pointerId, start:effortActive, id:threadId(), model:selectedModelId() };
    effortCapsule.setAttribute("data-dragging", "true");
    try { effortCapsule.setPointerCapture?.(event.pointerId); } catch { /* Pointer already released. */ }
  };
  const onEffortPointerMove = (event) => {
    if (!effortDrag || event.pointerId !== effortDrag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    previewEffortFromX(event.clientX);
  };
  const onEffortPointerUp = (event) => {
    if (!effortDrag || event.pointerId !== effortDrag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const target = effortIndexFromX(event.clientX);
    const { start, id, model } = effortDrag;
    effortDrag = null;
    effortCapsule.removeAttribute("data-dragging");
    try { effortCapsule.releasePointerCapture?.(event.pointerId); } catch { /* Pointer already released. */ }
    if (id !== threadId() || model !== selectedModelId()) return positionTurnMeter();
    if (target !== start || selectedEffort() !== effortLevels[target]) {
      setEffortHighlight(target);
      applyEffort(target);
    }
  };
  const onEffortPointerCancel = () => {
    effortDrag = null;
    effortCapsule?.removeAttribute("data-dragging");
    positionTurnMeter();
  };
  const onEffortKeyDown = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key) || !effortLevels.length) return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === "Home" ? 0 : event.key === "End" ? effortLevels.length - 1
      : Math.max(0, Math.min(effortLevels.length - 1,
        effortActive + (event.key === "ArrowRight" ? 1 : -1)));
    if (next === effortActive) return;
    setEffortHighlight(next);
    applyEffort(next);
  };
  const reconcileTurnMeter = () => {
    if (!shadow || !runtime.control || destroyed) return;
    if (restartTicket && restartTicket.id !== threadId()) cancelRestart();
    const toolbars = [...document.querySelectorAll('[data-ds-part="composer-toolbar"], [data-composer-footer-responsive]')]
      .filter(el => el.getClientRects().length && !el.closest?.('[data-app-shell-active-page="false"]'));
    const toolbar = toolbars.find(el => el.closest?.("[data-composer-body]") &&
      el.querySelector?.("[data-selected-reasoning-effort]")) ||
      toolbars.find(el => el.closest?.("[data-composer-body]")) || toolbars[0] ||
      document.querySelector('[data-ds-part="composer"]');
    syncComposerActions(toolbar);
    const buttons = [...(toolbar?.querySelectorAll('button, [role="button"]') || [])]
      .filter(el => el.getClientRects().length);
    const label = el => [el.textContent, el.getAttribute("aria-label"), el.getAttribute("data-testid"), el.title].join(" ");
    const access = buttons.find(el => /完全访问|完整访问|默认权限|权限|只读|自动审查|full access|permissions?|read.only|auto.review/i.test(label(el)));
    const next = access ? buttons.slice(buttons.indexOf(access) + 1) : [];
    const model = next.find(el => el.hasAttribute("data-selected-reasoning-effort"))
      || next.find(el => el.querySelector("[data-model-selection-label]"))
      || next.find(el => /模型|model|gpt[- ]?|astra|terra|luna|\bsol\b|codex|o[134]\b/i.test(label(el)))
      || next.find(el => el.querySelector("[data-composer-dropdown-foreground]"));
    if (!access || !model) {
      if (turnMeter) turnMeter.hidden = true;
      if (effortCapsule) effortCapsule.hidden = true;
      return;
    }
    ensureEffortCapsule();
    if (!turnMeter) {
      turnMeter = document.createElement("span");
      turnMeter.className = "turn-meter";
      turnMeter.setAttribute("role", "status");
      shadow.appendChild(turnMeter);
      turnResize = new ResizeObserver(positionTurnMeter);
      modelObserver = new MutationObserver(positionTurnMeter);
      window.addEventListener("scroll", positionTurnMeter, true);
      window.addEventListener("resize", positionTurnMeter);
    }
    if (access !== accessButton || model !== modelButton || toolbar !== turnToolbar) {
      accessButton = access;
      modelButton = model;
      turnToolbar = toolbar;
      turnResize.disconnect();
      modelObserver.disconnect();
      modelObserver.observe(model, { subtree:true, childList:true, attributes:true,
        attributeFilter:["data-model-selection-label", "data-selected-reasoning-effort"] });
      for (const el of [toolbar, access, model]) if (el) turnResize.observe(el);
    }
    positionTurnMeter();
  };
  const scheduleTurnSync = () => {
    if (destroyed) return;
    turnSyncTimer = setTimeout(() => {
      if (destroyed) return;
      if (!document.hidden && !root.hasAttribute("data-dream-idle")) reconcileTurnMeter();
      scheduleTurnSync();
    }, 250);
  };
  let usageView = "week", allowanceButton, profileShell;
  // Compact/expanded motion inspired by mrkai77/DynamicNotchKit (MIT).
  // Listen to live desktop events only. A disappearing row is not a completion.
  let island, islandBoard, islandTimer, islandResize, shownNotice;
  const notices = [], pendingNotices = [], seenTurns = new Set(), waiting = new Map();
  let recentCompletions = usageSnapshot?.analytics?.completed || [];
  const readKey = "codex-dream-skin/read-completions/v1";
  const readCompletions = safeJson(localStorage.getItem(readKey), {}) || {};
  let readableNotices = new Set();
  const markNoticeRead = (id, clickedAt) => {
    const matches = n => n.id === id && (n.kind === "done" || n.kind === "failed") && n.receivedAt <= clickedAt;
    const index = notices.findIndex(matches);
    if (index >= 0) notices.splice(index, 1);
    const queued = pendingNotices.findIndex(matches);
    if (queued >= 0) pendingNotices.splice(queued, 1);
    if (shownNotice && matches(shownNotice)) {
      if (pendingNotices.length) showNotice(pendingNotices.shift());
      else foldIsland();
    }
    readCompletions[id] = clickedAt;
    for (const [key, time] of Object.entries(readCompletions)) {
      if (time < clickedAt - 86400000) delete readCompletions[key];
    }
    try { localStorage.setItem(readKey, JSON.stringify(readCompletions)); }
    catch { console.warn("[dream-skin] read completions kept in memory only"); }
    renderIslandBoard();
  };
  // A newly created thread can keep its temporary sidebar key after the server assigns a different ID.
  const sidebarThreadId = row => {
    const key = row.dataset.appActionSidebarThreadId;
    if (key?.startsWith("local:client-new-thread:")) return row.dataset.sidebarArchiveThreadId;
    return key?.replace(/^local:/, "");
  };
  const islandRow = id => document.querySelector('[data-app-action-sidebar-thread-id="local:' + CSS.escape(id) + '"]')
    || document.querySelector('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id^="local:client-new-thread:"][data-sidebar-archive-thread-id="' + CSS.escape(id) + '"]');
  const readAfterNavigation = async id => {
    if (!readableNotices.has(id) || waiting.has(id)) return;
    const clickedAt = Date.now();
    for (let attempt = 0; attempt < 30 && !destroyed; attempt++) {
      if (threadId() === id || islandRow(id)?.matches('[aria-current="page"]')) {
        markNoticeRead(id, clickedAt);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  };
  const onSidebarVisit = event => {
    if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const row = event.target.closest?.("[data-app-action-sidebar-thread-row]");
    if (!row || event.target.closest("button,a,[role=button]")?.matches(":not([data-interactive-row-button])")) return;
    const id = sidebarThreadId(row);
    if (!id) return;
    if (row.dataset.sidebarIndicator === "input") return;
    void readAfterNavigation(id);
  };
  const islandLabels = { dot: "Dot 新消息", done: "任务完成", failed: "执行失败", input: "需要回答", approval: "等待审批" };
  // Prefer native retry. Only a terminal SSE timeout may start a continuation.
const failedTurns = new Map();
const retryLabel = (id, kind) => kind === "failed" && failedTurns.get(id)?.label;
const cancelRetry = id => {
  clearTimeout(failedTurns.get(id)?.timer);
  failedTurns.delete(id);
};
const clearRetries = () => {
  for (const id of failedTurns.keys()) cancelRetry(id);
};

const transientError = error => {
  const info = error?.codexErrorInfo;
  const code = typeof info === "string" ? info : Object.keys(info || {})[0];
  const message = String(error?.message || "");
  if (/usageLimit|unauthorized|policy|invalidRequest|contextWindow|sandbox|permission|credits|serverOverloaded/i.test(code) ||
      /\b(400|401|402|403|404|422|429)\b|quota|rate limit|unsupported|permission|cancell?ed|额度|权限|取消/i.test(message)) return false;
  return /^(internalServerError|httpConnectionFailed|responseStreamConnectionFailed|responseStreamDisconnected|responseTooManyFailedAttempts)$/i.test(code) ||
    /\b(408|500|502|503|504|ECONNRESET|ETIMEDOUT)\b|timed? out|timeout|disconnected|connection (reset|closed|failed)|network error|temporarily unavailable|stream interrupted|网络错误|超时|连接中断/i.test(message);
};

const retryButton = (page,id,turn) => {
  const composers = [...page.querySelectorAll("[data-codex-composer-root]")].filter(node =>
    node.querySelector('.ProseMirror[contenteditable="true"]'));
  const composer = composers[0];
  if (page.querySelector("[data-composer-request-card],[data-request-input-other-row],[data-user-message-bubble] [contenteditable=true]") ||
      composer?.querySelector(".ProseMirror")?.textContent.trim() ||
      composer?.querySelector('button:is([aria-label="停止"],[aria-label="Stop"])')) return null;
  const enabled = b => !b.disabled && b.ariaDisabled !== "true";
  for (const button of page.querySelectorAll("button")) {
    const label = (button.ariaLabel || button.textContent).trim();
    if (!/^(重试|再试一次|重新尝试|Retry|Try again)$/i.test(label) || !enabled(button)) continue;
    // File, command and history errors also have Retry buttons. Check the
    // owning native error component, not just the button text.
    let node = button[Object.keys(button).find(k => k.startsWith("__reactFiber$"))];
    while (node) {
      const props = node.memoizedProps;
      if (props?.retryTurnId === turn && props.conversationId === id && props.item?.errorInfo !== undefined) {
        return button;
      }
      node = node.return;
    }
  }
  if (composers.length !== 1 || [...page.querySelectorAll('button:disabled')].some(b =>
    /重试|Retry/i.test(b.ariaLabel || b.textContent))) return null;
  return [...composer.querySelectorAll("button")].find(b => enabled(b) &&
    /^(继续|Continue|Resume)$/i.test(b.ariaLabel));
};

const sseTimeout = error => transientError(error) &&
  /idle timeout waiting for SSE\b/i.test(error?.message || "");

const retryComposer = (page,id) => {
  const roots = page.querySelectorAll('[data-codex-composer-root][data-composer-placement="thread"]');
  if (roots.length !== 1 || page.querySelector('[data-composer-request-card],[data-request-input-other-row],[data-user-message-bubble] [contenteditable=true]')) return;
  const root = roots[0];
  const anchor = root.querySelector("[data-selected-reasoning-effort]");
  const owner = branchProps(anchor,p => p.conversationId);
  const props = branchProps(anchor,p => p.viewProps?.editor?.composerController && p.turn);
  if (owner?.conversationId !== id || !props || props.isInteractionBlocked || props.isStopping ||
      props.isThreadHistoryLoading || props.isResumePending || props.hasThreadResumeFailed ||
      props.viewProps.isGoalMode || props.viewProps.inputInert || props.viewProps.hasVisibleAttachments ||
      props.viewProps.interaction?.isSubmitting || props.turn?.serverInProgress ||
      props.turn?.floatingSubmissionPending || props.turn?.transitionBlocksSubmit ||
      root.querySelector('[data-attachment-id],[data-composer-attachment],[data-file-attachment],button[aria-label="停止"],button[aria-label="Stop"]')) return;
  const controller = props.viewProps.editor.composerController;
  if (!controller.submitReady || controller.pendingSubmit || !controller.view?.dom || controller.view.isDestroyed ||
      controller.view?.dom !== root.querySelector('.ProseMirror[contenteditable="true"]') ||
      typeof controller.setText !== "function" || typeof controller.getText !== "function" ||
      typeof controller.requestSubmitWhenReady !== "function") return;
  return controller;
};

const continueSseTurn = (page,id,job) => {
  const controller = retryComposer(page,id);
  if (!controller || controller.getText().trim() || controller.view.dom.querySelector('img,[contenteditable=false]')) return false;
  const valid = () => !destroyed && failedTurns.get(id) === job && !waiting.has(id) &&
    !["input","working"].includes(islandRow(id)?.dataset.sidebarIndicator) &&
    page.isConnected && page.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId === id &&
    retryComposer(page,id) === controller && controller.getText().trim() === "继续";
  controller.setText("继续");
  const undo = () => {
    if (!controller.view.isDestroyed && controller.getText() === "继续") controller.setText("","clear-prompt");
    if (failedTurns.get(id) === job) job.label = "需要手动继续";
  };
  if (!valid()) { undo(); return false; }
  job.sent = true;
  job.label = "已请求继续";
  controller.requestSubmitWhenReady(valid,undo);
  return true;
};

const tryFailedTurn = (id, job) => {
  if (destroyed || failedTurns.get(id) !== job) return;
  const row = islandRow(id);
  const indicator = row?.dataset.sidebarIndicator;
  if (waiting.has(id) || indicator === "input" ||
      usageSnapshot?.analytics?.childIds?.includes(id)) return cancelRetry(id);
  const page = (document.querySelector('[data-app-shell-active-page=true] [data-above-composer-conversation-id="' + id + '"]') ||
    document.querySelector('[data-above-composer-conversation-id="' + id + '"]'))
    ?.closest("[data-app-shell-active-page]");
  const ready = indicator !== "working" && page && !document.querySelector('[aria-modal=true][data-state=open]');
  const button = ready && retryButton(page,id,job.turn);
  if (!button && ready && job.sse && !job.sent && Date.now() < job.expires &&
      continueSseTurn(page,id,job)) {
    job.timer = null;
    renderIslandBoard();
    return;
  }
  if (!button && Date.now() < job.expires) {
    job.label = "等待重试入口";
    job.timer = setTimeout(() => tryFailedTurn(id,job),2000);
    return;
  }
  job.timer = null;
  job.label = button ? "已请求重试" : "需要手动重试";
  if (button) {
    job.sent = true;
    button.click();
  }
  renderIslandBoard();
};

const trackRetry = (id,method,params) => {
  const job = failedTurns.get(id);
  const turn = params.turn?.id || params.turnId;
  if (method === "turn/started") {
    if (job?.sent && !job.followup && Date.now() < job.expires) job.followup = turn;
    else if (job && (!turn || job.followup !== turn)) cancelRetry(id);
    return;
  }
  if (method === "thread/status/changed") {
    if (params.status?.activeFlags?.some(flag => ["waitingOnApproval","waitingOnUserInput"].includes(flag))) cancelRetry(id);
    return;
  }
  const error = params.turn?.error || params.error;
  if (method === "turn/completed" && params.turn?.status !== "failed" &&
      !(params.turn?.status === "completed" && sseTimeout(error))) return cancelRetry(id);
  if (method === "error" && params.willRetry !== false) {
    if (!job?.sent) cancelRetry(id);
    return;
  }
  if (!turn || !["turn/completed","error"].includes(method) || waiting.has(id)) return;
  if (params.turn?.error && !transientError(params.turn.error)) return cancelRetry(id);
  if (job?.turn === turn || job?.followup === turn) {
    if (job.turn === turn && sseTimeout(error)) job.sse = true;
    if (job.followup === turn) job.label = "重试失败";
    return;
  }
  if (!transientError(error)) return;
  cancelRetry(id);
  if (failedTurns.size >= 128) cancelRetry(failedTurns.keys().next().value);
  const pending = { turn, sse:sseTimeout(error), expires:Date.now()+60000, label:"5 秒后重试" };
  failedTurns.set(id,pending);
  pending.timer = setTimeout(() => tryFailedTurn(id,pending),5000);
};

  // The sidebar context menu is portalled outside the row. Resolve the owner
// from the menu itself so a right click never uses the currently focused chat.
let branchObserver, branchBusy = false, branchNotice, branchTimer;
const branchProps = (element, match) => {
  if (!element) return;
  let node = element[Object.keys(element).find(key => key.startsWith("__reactFiber$"))];
  if (!node) return;
  let owner = node;
  while (owner.return) owner = owner.return;
  if (owner.stateNode?.current !== owner) node = node.alternate;
  for (; node; node = node.return) {
    if (node.memoizedProps && match(node.memoizedProps,node.key)) return node.memoizedProps;
  }
};
const branchStatus = message => {
  if (destroyed) return;
  if (!branchNotice) {
    branchNotice = document.createElement("div");
    branchNotice.setAttribute("role","status");
    branchNotice.style.cssText = "position:fixed;top:48px;left:50%;transform:translateX(-50%);padding:8px 14px;border-radius:16px;background:#eef8f4f5;color:#153a30;font:12px system-ui;box-shadow:0 3px 16px #153a3026;z-index:1700";
    shadow.appendChild(branchNotice);
  }
  branchNotice.textContent = message;
  branchNotice.hidden = false;
  clearTimeout(branchTimer);
  branchTimer = setTimeout(() => { branchNotice.hidden = true; },4000);
};
const branchPage = () => document.querySelector('[data-app-shell-active-page="true"]');
const branchSelection = placement => {
  const root = branchPage()?.querySelector('[data-codex-composer-root][data-composer-placement="' + placement + '"]');
  const button = root?.querySelector("[data-selected-reasoning-effort]");
  if (!button?.offsetWidth) return;
  const picker = branchProps(button,p => typeof p.onSelectModel === "function" && Array.isArray(p.models));
  const model = button.querySelector("[data-model-selection-label]")?.dataset.modelSelectionLabel;
  const effort = button.dataset.selectedReasoningEffort;
  if (picker && model && effort) return { picker,model,effort,root };
};
const handoffAction = (root, pattern) => [...root.querySelectorAll("button")].find(button =>
  button.offsetWidth && pattern.test(button.getAttribute("aria-label") || ""));
const handoffStop = root => handoffAction(root,/^(停止|停止生成|Stop|Stop generating)$/i);
const handoffCurrent = () => branchPage()?.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId;
const handoffText = value => value.replace(/\s+/g," ").trim();
const handoffReady = button => button && !button.disabled && button.ariaDisabled !== "true";
const emptyHandoffDraft = (root,editor) => editor && !editor.textContent.trim() &&
  !editor.querySelector('img,[contenteditable=false]') &&
  !root.querySelector('[data-attachment-id],[data-composer-attachment],[data-file-attachment]');

const inheritChatTitle = async (id,title) => {
  const row = await waitFor(() => !destroyed && handoffCurrent() === id && islandRow(id),3000);
  if (!row) return false;
  const saved = () => islandRow(id)?.dataset.appActionSidebarThreadTitle === title;
  if (saved()) return true;
  const menu = handoffMenu(row);
  const rename = (await menu?.getItems())?.find(item => item.id === "rename-thread");
  if (!rename?.onSelect || rename.enabled === false || destroyed || handoffCurrent() !== id ||
      islandRow(id) !== row || document.querySelector("[data-inline-rename-input]")) return false;
  await rename.onSelect();
  const input = await waitFor(() => islandRow(id)?.querySelector("input[data-inline-rename-input]"),1200);
  if (!input || destroyed || document.activeElement !== input || handoffCurrent() !== id) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,title);
  input.dispatchEvent(new Event("input",{bubbles:true}));
  await delay(16);
  if (destroyed || document.activeElement !== input || input.value !== title || handoffCurrent() !== id) return false;
  input.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",code:"Enter",bubbles:true,cancelable:true}));
  return Boolean(await waitFor(() => !input.isConnected && saved(),4000));
};
const sendNamedChat = async (title,prompt,send) => {
  const previous = new Set([...document.querySelectorAll("[data-app-action-sidebar-thread-id]")].map(sidebarThreadId));
  const result = await send();
  if (!result.ok) return result;
  const id = await waitFor(() => {
    const next = handoffCurrent();
    if (destroyed || !next || previous.has(next)) return false;
    const bubble = branchPage()?.querySelector("[data-user-message-bubble]");
    return bubble && handoffText(bubble.innerText) === handoffText(prompt) && next;
  },6000);
  if (!id || !await inheritChatTitle(id,title)) {
    return { ...result, titleWarning:"消息已发送，未确认新聊天名称" };
  }
  return result;
};
const requestHandoffGoal = (source,target = null) => new Promise(resolve => {
  const key = crypto.randomUUID();
  const finish = result => {
    clearTimeout(timer);
    if (globalThis.__CODEX_DREAM_SKIN_GOAL_RESULT__ === receive) delete globalThis.__CODEX_DREAM_SKIN_GOAL_RESULT__;
    resolve(result);
  };
  const receive = (reply,result) => {
    if (reply === key) finish(result);
  };
  const timer = setTimeout(() => finish("failed"),10000);
  globalThis.__CODEX_DREAM_SKIN_GOAL_RESULT__ = receive;
  globalThis[runtime.control.goalBinding](JSON.stringify({key,source,target}));
});
const sendLinkedTask = async (id,home,matches,archiveSource,title,hasGoal) => {
  const editor = home.root.querySelector('.ProseMirror[contenteditable="true"]');
  if (!emptyHandoffDraft(home.root,editor)) return branchStatus("新聊天有草稿或附件，未发送，原对话已保留");
  const link = "codex://threads/" + id;
  const message = link + "\n继续任务";
  const unchanged = () => !destroyed && matches() && editor.isConnected &&
    !document.querySelector('[aria-modal=true][data-state=open]') &&
    !home.root.querySelector('[data-attachment-id],[data-composer-attachment],[data-file-attachment]');
  editor.focus();
  if (!unchanged() || document.activeElement !== editor || !document.execCommand("insertText",false,message)) {
    return branchStatus("无法填入交接消息，原对话已保留");
  }
  const send = await waitFor(() => {
    const button = handoffAction(home.root,/^(发送|发送消息|Send|Send message)$/i);
    return handoffReady(button) && button;
  },3000);
  if (!send || !unchanged() || handoffText(editor.innerText) !== handoffText(message)) {
    return branchStatus("未能确认待发送内容或档位，原对话已保留");
  }
  const existing = new Set([...document.querySelectorAll("[data-app-action-sidebar-thread-id]")]
    .map(sidebarThreadId));
  const accepted = new Set();
  const observe = event => {
    if (event.source !== window || event.origin !== window.location.origin || !event.isTrusted) return;
    const { type,method,params } = event.data || {};
    if (type !== "mcp-notification" || !["item/started","item/completed"].includes(method) ||
        params?.item?.type !== "userMessage" || !Array.isArray(params.item.content)) return;
    const text = params.item.content.map(part => part.text || "").join(" ");
    if (handoffText(text) === handoffText(message)) accepted.add(params.threadId);
  };
  window.addEventListener("message",observe);
  try {
    send.click();
    const confirmed = await waitFor(() => {
      if (destroyed) return false;
      const next = handoffCurrent();
      if (!next || next === id || existing.has(next)) return false;
      if (accepted.has(next)) return next;
      const page = branchPage();
      const bubble = [...page.querySelectorAll("[data-user-message-bubble]")].at(-1);
      const body = bubble?.textContent || "";
      const linked = body.includes(link) || [...(bubble?.querySelectorAll("a") || [])].some(a => a.href === link);
      return linked && body.includes("继续任务") && (islandRow(next)?.dataset.sidebarIndicator === "working" ||
        handoffStop(page)) && next;
    },15000);
    if (!confirmed) return branchStatus("未确认新对话收到消息，原对话已保留，请勿重复发送");
    const goalCopied = !hasGoal || (handoffCurrent() === confirmed &&
      await requestHandoffGoal(id,confirmed) === "copied");
    const titleCopied = await inheritChatTitle(confirmed,title);
    if (!goalCopied) return branchStatus("交接消息已发送，未确认目标复制成功，原对话已保留");
    if (!titleCopied) {
      return branchStatus("消息已发送，未确认新聊天沿用原名，原对话已保留");
    }
    if (!archiveSource) return branchStatus("新聊天已接收任务，原对话已保留");
    const source = islandRow(id);
    const context = handoffMenu(source);
    const archive = (await context?.getItems())?.find(item => item.id === "archive-thread");
    if (destroyed || !source || !archive?.onSelect || archive.enabled === false ||
        source !== islandRow(id) || ["working","input"].includes(source.dataset.sidebarIndicator)) {
      return branchStatus("已发送交接消息，原对话状态有变化，未归档");
    }
    await archive.onSelect();
    const removed = await waitFor(() => !islandRow(id),4000);
    branchStatus(removed ? "新对话已接收任务，原对话已归档" : "交接消息已发送，请检查原对话的归档状态");
  } finally {
    window.removeEventListener("message",observe);
  }
};

const handoffMenu = row => branchProps(row?.querySelector("[data-interactive-row-button]") || row,
  props => typeof props.getItems === "function");

const handoffEligible = (id, turn) => {
  const limit = Number(settings.handoffMessages);
  if (!settings.longChatHandoff || !handoffCounts.includes(limit) ||
      destroyed || document.hidden || panelOpen || branchBusy ||
      (typeof clusterModeIsBusy === "function" && clusterModeIsBusy()) ||
      (typeof taskPlanIsBusy === "function" && taskPlanIsBusy()) ||
      !turn?.startedAt || turn.ended ||
      !(turn.messageCount >= limit) || handoffCurrent() !== id ||
      waiting.has(id) || document.querySelector('[aria-modal=true],[data-app-shell-active-page=true] [data-composer-request-card]')) return false;
  const root = branchSelection("thread")?.root;
  return root && handoffStop(root) && emptyHandoffDraft(root, root.querySelector('.ProseMirror[contenteditable="true"]'));
};
let handoffTimer;
const handoffCounts = [100, 200, 300, 400, 500, 800, 1000];
const refreshHandoffSize = turn => {
  const label = shadow?.querySelector?.("[data-handoff-size]");
  if (!label) return;
  const text = Number.isSafeInteger(turn?.messageCount) && turn.id === threadId()
    ? "当前对话 " + turn.messageCount.toLocaleString("zh-CN") + " 条消息" : "正在统计消息数";
  if (label.textContent !== text) label.textContent = text;
};
const considerLongChat = (id, turn) => {
  if (handoffTimer && (turn?.ended || !settings.longChatHandoff)) {
    clearTimeout(handoffTimer);
    handoffTimer = null;
  }
  if (!handoffEligible(id, turn) || handoffTimer) return;
  const key = "dream-skin.handoff." + id;
  const ticket = String(turn.startedAt);
  if (sessionStorage.getItem(key) === ticket) return;
  handoffTimer = setTimeout(() => {
    handoffTimer = null;
    const latest = usageSnapshot?.turn;
    if (latest?.id !== id || latest.startedAt !== turn.startedAt || !handoffEligible(id, latest)) return;
    const menu = handoffMenu(islandRow(id));
    if (!menu) return branchStatus("无法读取对话菜单，已保留原对话");
    sessionStorage.setItem(key, ticket);
    void startLinkedChat(id, menu, true, true);
  }, 800);
};

const startLinkedChat = async (id, menuProps, archiveSource, automatic = false) => {
  if (branchBusy) return;
  branchBusy = true;
  try {
    const source = islandRow(id);
    const findLauncher = () => {
      const project = islandRow(id)?.closest("[data-sidebar-project-container-id]");
      if (project) return [...project.querySelectorAll("button")].find(button =>
        !button.closest("[data-app-action-sidebar-thread-row]") && /新聊天|新对话|new chat/i.test(button.ariaLabel));
      return [...document.querySelectorAll('[data-ds-part="sidebar"] button')]
        .find(button => /^(新聊天|新对话|New chat)$/i.test(button.textContent.trim()));
    };
    if (!source || !handoffReady(findLauncher()) || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      return branchStatus("没有找到对应项目的新聊天入口");
    }
    const title = source.dataset.appActionSidebarThreadTitle;
    if (!title?.trim()) return branchStatus("未读取到原对话名称，未开始交接");
    const items = await menuProps.getItems();
    const copy = items.find(item => item.id === "copy-actions")?.submenu?.find(item => item.id === "copy-deeplink");
    if (archiveSource) {
      const archive = items.find(item => item.id === "archive-thread");
      if (!archive?.onSelect || archive.enabled === false) return branchStatus("原对话不支持归档，未开始交接");
    }
    if (automatic) {
      if (destroyed || !settings.longChatHandoff || handoffCurrent() !== id) return;
    } else {
      if (!copy?.onSelect || copy.enabled === false || destroyed) return branchStatus("无法复制该对话的深度链接");
      menuProps.onOpenChange(false);
      await copy.onSelect();
    }
    if (handoffCurrent() !== id) source.querySelector("[data-interactive-row-button]")?.click();
    const original = await waitFor(() => handoffCurrent() === id && branchSelection("thread"),4000);
    if (destroyed || !original || handoffCurrent() !== id) return branchStatus("未能读取原对话的模型和推理档位");
    const anchor = original.root.querySelector("[data-selected-reasoning-effort]");
    const nativeGoal = branchProps(anchor,p => p.goal?.routeConversationId === id)?.goal?.goal;
    const goalState = typeof globalThis[runtime.control?.goalBinding] === "function"
      ? await requestHandoffGoal(id) : nativeGoal ? "failed" : "none";
    if (destroyed || handoffCurrent() !== id || !original.root.isConnected) return;
    if (goalState === "failed" || (nativeGoal && goalState !== "ready")) {
      return branchStatus("无法确认原对话目标，未停止或归档原对话");
    }
    if (restartTicket?.id === id) cancelRestart();
    cancelRetry(id);
    const running = () => ["working","input"].includes(islandRow(id)?.dataset.sidebarIndicator);
    if (automatic && (!handoffStop(original.root) || waiting.has(id) ||
        !emptyHandoffDraft(original.root, original.root.querySelector('.ProseMirror[contenteditable="true"]')))) return;
    if (running() || handoffStop(original.root)) {
      const stop = await waitFor(() => handoffStop(original.root),2000);
      if (destroyed || handoffCurrent() !== id || !handoffReady(stop) || !stop.isConnected) {
        return branchStatus("无法安全停止原对话，未创建新对话");
      }
      stop.click();
      const stopped = await waitFor(() => !running() && !handoffStop(original.root),10000);
      if (!stopped || destroyed || handoffCurrent() !== id) return branchStatus("未确认原对话已停止，交接已取消");
    }
    const newChat = findLauncher();
    if (automatic && (!settings.longChatHandoff || handoffCurrent() !== id || destroyed)) return;
    if (!newChat?.isConnected || newChat.disabled) return branchStatus("项目入口已变化，请重新选择");
    newChat.click();
    const home = await waitFor(() => branchSelection("home"),4000);
    if (destroyed || !home) return branchStatus("未能打开新聊天");
    const normalize = value => value?.replace(/^codex\//,"");
    const option = home.picker.models.find(m => m.model === original.model) ||
      home.picker.models.find(m => normalize(m.model) === normalize(original.model));
    if (!option || !option.supportedReasoningEfforts?.some(e => e.reasoningEffort === original.effort)) {
      return branchStatus("当前项目不支持原模型或档位，请手动选择");
    }
    const matches = () => {
      const now = branchSelection("home");
      return now?.root === home.root && normalize(now.model) === normalize(original.model) && now.effort === original.effort;
    };
    if (!matches()) home.picker.onSelectModel(option.model,original.effort);
    if (!await waitFor(matches,2200)) return branchStatus("链接已复制，模型或档位未生效，请检查原生选择器");
    await sendLinkedTask(id,home,matches,archiveSource,title,goalState === "ready");
  } catch (error) {
    console.warn("[dream-skin] new chat action failed",error);
    branchStatus(archiveSource ? "交接未完成，请检查新对话发送状态和原对话归档状态" : "原对话已保留，请检查新聊天发送状态");
  } finally {
    branchBusy = false;
  }
};
const linkedChatItem = (first,owner,context,archiveSource) => {
  const item = document.createElement("div");
  item.className = first.className;
  item.setAttribute("role","menuitem");
  item.setAttribute("data-linked-chat",archiveSource ? "archive" : "keep");
  item.tabIndex = 0;
  item.title = "停止原对话，保留原名、目标、模型和档位，发送深度链接与“继续任务”，" +
    (archiveSource ? "确认后归档原对话" : "保留原对话，不归档");
  item.style.cssText = "cursor:pointer;justify-content:flex-start;gap:6px";
  item.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M3 12.5v-9h10v6H6zM8 5v3M6.5 6.5h3"/></svg>';
  item.append(archiveSource ? "创建新对话（归档原对话）" : "创建新聊天（保留原对话）");
  const activate = () => startLinkedChat(owner.conversationId,context,archiveSource);
  item.addEventListener("pointerenter",() => item.setAttribute("data-highlighted",""));
  item.addEventListener("pointerleave",() => item.removeAttribute("data-highlighted"));
  item.addEventListener("click",event => {
    event.stopPropagation();
    if (!event.isTrusted) return;
    void activate();
  });
  item.addEventListener("keydown",event => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      (event.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling || first).focus();
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.isTrusted) void activate();
  });
  return item;
};
const extendBranchMenu = menu => {
  const trigger = document.getElementById(menu.getAttribute("aria-labelledby"));
  if (!trigger || menu.querySelector("[data-linked-chat]")) return;
  const fork = branchProps(menu,(_props,key) => key === "fork");
  if (!fork && !/^(分叉|创建聊天分支|Fork|Branch chat|Fork chat)$/i.test(trigger.textContent.trim())) return;
  const owner = branchProps(menu,p => p.conversationId && p.hostId && p.sidebarThreadKey);
  const context = branchProps(menu,p => typeof p.getItems === "function" && typeof p.onOpenChange === "function");
  const first = menu.querySelector('[role="menuitem"]');
  if (!context || !first || owner?.hostId !== "local" || !islandRow(owner.conversationId)) return;
  const next = first.nextElementSibling;
  const item = linkedChatItem(first,owner,context,true);
  const keep = linkedChatItem(first,owner,context,false);
  first.after(item,keep);
  next?.addEventListener("keydown",event => {
    if (event.key !== "ArrowUp" || !keep.isConnected) return;
    event.preventDefault();
    event.stopPropagation();
    keep.focus();
  });
  first.addEventListener("keydown",event => {
    if (event.key !== "ArrowDown" || !item.isConnected) return;
    event.preventDefault();
    event.stopPropagation();
    item.focus();
  });
};
const installNewChat = () => {
  const selector = '[role="menu"][aria-labelledby]';
  document.querySelectorAll(selector).forEach(extendBranchMenu);
  branchObserver = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes || []) {
      if (node.nodeType !== 1) continue;
      if (node.matches(selector)) extendBranchMenu(node);
      else node.querySelectorAll(selector).forEach(extendBranchMenu);
    }
  });
  branchObserver.observe(document.body,{childList:true});
};
const removeNewChat = () => {
  clearTimeout(handoffTimer);
  branchObserver?.disconnect();
  clearTimeout(branchTimer);
  for (const item of document.querySelectorAll("[data-linked-chat]")) item.remove();
};

  // Keep the controls with the native composer as it moves and expands.
let composerActions, pendingComposerGoal;
const composerGoalData = anchor => branchProps(anchor,p => p.goal && typeof p.goal === "object" && "routeConversationId" in p.goal)?.goal;
const startSavedGoal = async (ticket,root,goal) => {
  const current = () => !destroyed && pendingComposerGoal === ticket && root.isConnected &&
    handoffCurrent() === ticket.id && !handoffStop(root) && !waiting.has(ticket.id) &&
    !["working","input"].includes(islandRow(ticket.id)?.dataset.sidebarIndicator) &&
    !document.querySelector('[aria-modal=true][data-state=open]');
  // Give the native goal action a chance to start its own turn first.
  await delay(850);
  if (!current()) return;
  const editor = root.querySelector('.ProseMirror[contenteditable="true"]');
  const saved = () => composerGoalData(root.querySelector("[data-selected-reasoning-effort]"))?.goal;
  if (saved()?.objective !== goal.objective || saved()?.status !== "active" || !emptyHandoffDraft(root,editor)) return;
  const message = "请开始执行当前目标。";
  if (!writeComposerPrompt(message,editor)) return branchStatus("目标已保存，未能启动对话");
  const send = await waitFor(() => {
    const button = handoffAction(root,/^(发送|发送消息|Send|Send message)$/i);
    return handoffReady(button) && button;
  },2200);
  if (!current() || !send || saved()?.objective !== goal.objective || saved()?.status !== "active" ||
      editor.innerText.trim() !== message || !editor.isConnected) {
    if (!destroyed && editor.isConnected && editor.innerText.trim() === message &&
        handoffCurrent() === ticket.id) writeComposerPrompt("",editor);
    return branchStatus("目标已保存，请检查对话是否启动");
  }
  pendingComposerGoal = null;
  send.click();
};
const syncSavedGoal = (anchor,editing) => {
  const ticket = pendingComposerGoal;
  if (!ticket || ticket.sending) return;
  const data = composerGoalData(anchor);
  const id = data?.routeConversationId;
  if (ticket.id && ticket.id !== id) { pendingComposerGoal = null; return; }
  if (!ticket.id && id && (!ticket.editing || ticket.existing.has(id))) { pendingComposerGoal = null; return; }
  if (editing) { ticket.editing = true; return; }
  const goal = data?.goal;
  if (!goal || goal.status !== "active" || !id || goal.threadId !== id ||
      (ticket.before === goal.objective && ticket.updated === goal.updatedAt)) {
    if (ticket.editing && !ticket.closedAt) ticket.closedAt = Date.now();
    if (Date.now() - (ticket.closedAt || ticket.opened) > 5000) pendingComposerGoal = null;
    return;
  }
  const root = anchor.closest("[data-codex-composer-root]");
  if (!root || ticket.busy || handoffStop(root)) { pendingComposerGoal = null; return; }
  ticket.id = id;
  ticket.sending = true;
  void startSavedGoal(ticket,root,goal).finally(() => {
    if (pendingComposerGoal === ticket) pendingComposerGoal = null;
  });
};
const removeComposerActions = () => {
  if (!composerActions) return;
  composerActions.editor.removeAttribute("data-dream-mode-space");
  composerActions.host.remove();
  composerActions = null;
};
const composerActionState = anchor => {
  const modes = branchProps(anchor,p => p.commands?.modes)?.commands.modes;
  const view = branchProps(anchor,p => p.viewProps && "hasGoal" in p);
  if (!modes || !view) return;
  // The goal chip can be present before isGoalMode changes. Match its
  // native remove handler, never the saved thread goal's clear button.
  const chip = view.hasGoal && typeof view.onClearGoal === "function" &&
    [...anchor.closest("[data-composer-body]").querySelectorAll("button")].find(button =>
      branchProps(button,p => p.onClick === view.onClearGoal));
  return { modes, view, chip, plan:modes.modeControls };
};
const createComposerActions = (body,editor) => {
  const host = document.createElement("div");
  host.setAttribute("data-dream-composer-actions","");
  const ui = host.attachShadow({mode:"open"});
  ui.innerHTML = `<style>
    :host { position:absolute; right:10px; z-index:3; display:flex; gap:3px; -webkit-app-region:no-drag; }
    button { display:grid; place-items:center; width:28px; height:28px; padding:0;
      border:0; border-radius:50%; background:transparent; color:inherit; cursor:pointer; }
    button:hover { background:color-mix(in srgb,currentColor 10%,transparent); }
    button:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
    button[aria-pressed=true] { color:var(--nahida-start,#087961); background:color-mix(in srgb,currentColor 12%,transparent); }
    button:disabled { opacity:.4; cursor:default; }
    svg { fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
  </style>
  <button type="button" aria-label="目标"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>
  </svg></button>
  <button type="button" aria-label="计划"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
    <path d="m3 5 1.7 1.7L8 3.5M11 5h10M3 12l1.7 1.7L8 10.5M11 12h10M3 19l1.7 1.7L8 17.5M11 19h10"/>
  </svg></button>`;
  const [goal,plan] = ui.querySelectorAll("button");
  host.addEventListener("mousedown",event => event.preventDefault());
  ui.addEventListener("click",event => {
    event.stopPropagation();
    if (composerActions?.host !== host || !editor.offsetWidth) return;
    const state = composerActionState(composerActions.anchor);
    if (!state || state.view.isInteractionBlocked) return;
    if (goal.contains(event.target)) {
      pendingComposerGoal = null;
      if (state.chip) state.chip.click();
      else if (state.view.viewProps.isGoalMode) state.view.onClearGoal(event);
      else {
        const data = composerGoalData(composerActions.anchor);
        if (data && !data.isSideChat) pendingComposerGoal = {
          id:data.routeConversationId, before:data.goal?.objective, updated:data.goal?.updatedAt,
          existing:data.routeConversationId ? null : new Set([...document.querySelectorAll("[data-app-action-sidebar-thread-id]")].map(sidebarThreadId)),
          opened:Date.now(), busy:!!handoffStop(editor.closest("[data-codex-composer-root]") || body),
        };
        state.modes.onOpenGoalEditor();
      }
    } else if (plan.contains(event.target)) {
      state.plan.setSelectedMode(state.plan.isPlanMode ? "default" : "plan");
    }
  });
  editor.setAttribute("data-dream-mode-space","");
  body.appendChild(host);
  return {host,editor,goal,plan};
};
const syncComposerActions = toolbar => {
  const body = toolbar?.closest?.("[data-composer-body]");
  const editor = body?.querySelector('.ProseMirror[contenteditable="true"]');
  const anchor = toolbar?.querySelector?.("[data-selected-reasoning-effort]") || toolbar?.querySelector?.("button");
  const state = editor?.offsetWidth && composerActionState(anchor);
  if (!state || state.modes.isAeonThread || body.closest('[data-app-shell-active-page="false"]')) {
    removeComposerActions();
    return;
  }
  if (composerActions?.editor !== editor || !composerActions.host.isConnected) {
    removeComposerActions();
    composerActions = createComposerActions(body,editor);
  }
  composerActions.anchor = anchor;
  const {host,goal,plan} = composerActions;
  const top = Math.max(2,editor.parentElement.getBoundingClientRect().top - body.getBoundingClientRect().top);
  if (host.style.top !== top + "px") host.style.top = top + "px";
  const editing = !!state.chip || state.view.viewProps.isGoalMode;
  syncSavedGoal(anchor,editing);
  const update = (button,active,disabled,title) => {
    if (button.ariaPressed !== String(active)) button.ariaPressed = String(active);
    if (button.disabled !== disabled) button.disabled = disabled;
    if (button.title !== title) button.title = title;
  };
  const blocked = !!state.view.isInteractionBlocked;
  const goalAction = editing ? state.view.onClearGoal : state.modes.onOpenGoalEditor;
  update(goal,!!editing,blocked || typeof goalAction !== "function",
    editing ? "取消目标编辑" : state.view.hasGoal ? "编辑目标" : "设定目标");
  update(plan,!!state.plan?.isPlanMode,blocked || !state.plan?.hasPlanMode || !!state.plan.isLoading,
    state.plan?.isPlanMode ? "退出计划模式" : "计划模式");
};

  // Only answer a single native multiple-choice question. Chat text, approval
// dialogs and the model's default option are not sources of consent.
const authorizationChoice = (title, options, keywords = "") => {
  if (keywords) {
    const words = keywords.split(/[、,，\s]+/u).filter(Boolean);
    return options.length && words.some(word => title.includes(word)) ? 0 : -1;
  }
  const clean = value => value.normalize("NFKC").trim().replace(/\s+/g, " ");
  const question = clean(title);
  if (!/(?:是否|能否|可否|可以|请|需要|请求|愿意|要不要|要)(?:你|您)?(?:同意|给予)?(?:授权|允许)|(?:^|[,。?!\s])(?:允许|授权).{0,100}(?:吗|么|\?)$|(?:能否|是否|可以|请)批准|\b(?:do you (?:allow|authorize|approve)|may i|please (?:allow|authorize|approve))\b/i.test(question)) return -1;
  if (/不允许|不授权|拒绝授权|取消授权|撤销|禁止|不要|无需|如何|为什么|哪[个种些]|什么|永久|始终|删除|清空|覆盖|付款|转账|购买|密码|密钥|令牌|凭据|外发|发送给|上传|发布|强制|绕过|关闭安全|delete|payment|password|secret|token|upload|publish/i.test(question)) return -1;
  const once = [], allow = [];
  for (const [index, raw] of options.entries()) {
    const label = clean(raw).replace(/\s*\((?:推荐|recommended)\)$/i, "");
    if (/始终|永久|以后|今后|不再|每次|全部|本次会话|本会话|本对话|所有|always|session|forever|remember/i.test(label)) continue;
    if (/^(?:(?:仅|只)?(?:允许|授权|批准|同意)(?:仅限|仅|只)?(?:这一次|本次|此次|这次|一次)|(?:仅|只)?(?:本次|此次|这一次|这次)(?:允许|授权|批准|同意)|(?:allow|approve) (?:just )?(?:once|this time))$/i.test(label)) once.push(index);
    else if (/^(?:允许|授权|批准|同意|确认授权|同意授权|允许执行|允许继续|同意执行|allow|authorize|approve|yes, allow)$/i.test(label)) allow.push(index);
  }
  const choices = once.length ? once : allow;
  return choices.length === 1 ? choices[0] : -1;
};
const authKey = "dream-skin.authorization-reply.v1";
const authSelector = "[data-composer-request-card]";
const handledQuestions = new Set();
let authObserver, authTimer, authEnabled = false;
const readAuthorization = card => {
  if (!authEnabled || destroyed || !card.isConnected || card.closest('[aria-busy="true"]')) return;
  const page = card.closest("[data-app-shell-active-page]");
  const id = page?.querySelector("[data-above-composer-conversation-id]")?.dataset.aboveComposerConversationId;
  if (!id) return;
  if (page.dataset.appShellActivePage !== "true") {
    if (!settings.authTextMatch || (waiting.get(id) !== "input" &&
        islandRow(id)?.dataset.sidebarIndicator !== "input")) return;
    if (branchProps(card,p => p.conversationId)?.conversationId !== id) return;
  } else if (!card.getClientRects().length || card.closest("[inert]")) return;
  const owner = branchProps(card, p => p.activeQuestion?.id && p.activeQuestion.title && p.pagination);
  const question = owner?.activeQuestion;
  if (!question || owner.pagination.count !== 1 || owner.isSubmitting || owner.hasSubmitted || owner.submissionDisabled ||
      typeof question.title !== "string" || !Array.isArray(question.options) ||
      !question.options.every(v => typeof v === "string")) return;
  const keywords = settings.authTextMatch ? settings.authKeywords.trim() : "";
  if (settings.authTextMatch && !keywords) return;
  const text = [question.title, question.description, question.details?.description, question.details?.text]
    .filter(value => typeof value === "string").join("\n");
  const index = authorizationChoice(keywords ? text : question.title, question.options, keywords);
  if (index < 0) return;
  const buttons = [...card.querySelectorAll('button[role="radio"]')];
  if (buttons.length !== question.options.length ||
      buttons.some((b,i) => b.getAttribute("aria-label") !== question.options[i])) return;
  const button = buttons[index];
  const submit = card.querySelector("button[data-request-input-submit]");
  if (!submit || button.disabled || button.getAttribute("aria-disabled") === "true") return;
  return { id:JSON.stringify([id,question.id,text,question.options]), button, submit, buttons,
    draft:owner.draft, label:question.options[index] };
};
const answerAuthorization = card => {
  const target = readAuthorization(card);
  if (!target || target.draft || handledQuestions.has(target.id) || target.buttons.some(b => b.ariaChecked === "true")) return;
  handledQuestions.add(target.id);
  if (handledQuestions.size > 128) handledQuestions.delete(handledQuestions.values().next().value);
  target.button.click();
  setTimeout(() => {
    const next = readAuthorization(card);
    if (!next || next.id !== target.id || next.label !== target.label || (next.draft && next.draft !== next.label) ||
        next.button.ariaChecked !== "true" || next.submit.disabled || next.submit.ariaDisabled === "true") return;
    next.submit.click();
    branchStatus("已自动回复 · " + next.button.getAttribute("aria-label"));
  }, 100);
};
const checkAuthorization = () => {
  for (const card of document.querySelectorAll(authSelector)) answerAuthorization(card);
};
const removeAuthorizationReply = () => {
  authEnabled = false;
  clearTimeout(authTimer);
  authTimer = 0;
  authObserver?.disconnect();
};
const installAuthorizationReply = () => {
  const toggle = islandBoard.querySelector("[data-auto-authorize]");
  toggle.title = "按设置中的授权规则自动回答当前可见的单选问题";
  const apply = enabled => {
    removeAuthorizationReply();
    authEnabled = enabled;
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.textContent = enabled ? "自动授权开" : "自动授权关";
    const box = shadow.querySelector("[data-auth-enabled]");
    if (box) box.checked = enabled;
    if (typeof questionReplySettingsChanged === "function") questionReplySettingsChanged();
    if (!enabled) return;
    const schedule = () => {
      if (authTimer) return;
      authTimer = setTimeout(() => {
        authTimer = 0;
        checkAuthorization();
      },350);
    };
    authObserver = new MutationObserver(records => {
      if (records.some(r => r.attributeName === "data-sidebar-indicator" || r.target.closest?.(authSelector) ||
        [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches(authSelector) || n.querySelector(authSelector))) ||
        (r.type === "attributes" && r.target.matches('[data-app-shell-active-page="true"]')))) schedule();
    });
    authObserver.observe(document.body, {subtree:true, childList:true, attributes:true,
      attributeFilter:["data-app-shell-active-page","data-sidebar-indicator","aria-busy","inert"]});
    schedule();
  };
  toggle.addEventListener("click", () => {
    localStorage.setItem(authKey, authEnabled ? "0" : "1");
    apply(!authEnabled);
  });
  apply(localStorage.getItem(authKey) === "1");
};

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

  const foldIsland = () => {
    clearTimeout(islandTimer);
    shownNotice = null;
    island.removeAttribute("data-expanded");
    island.querySelector(".island-title").textContent = "";
    island.querySelector(".island-label").textContent = waiting.size ? waiting.size + " 待处理" : notices.length ? "最近动态" : "任务动态";
    island.dataset.kind = waiting.size ? "input" : notices[0]?.kind || "ready";
  };
  const showNotice = (item) => {
    clearTimeout(islandTimer);
    shownNotice = item;
    island.dataset.kind = item.kind;
    island.setAttribute("data-expanded", "");
    island.querySelector(".island-label").textContent = retryLabel(item.id,item.kind) || islandLabels[item.kind];
    island.querySelector(".island-title").textContent = item.title;
    islandTimer = setTimeout(() => pendingNotices.length ? showNotice(pendingNotices.shift()) : foldIsland(), 5500);
  };
  const observedInputs = new Set();
  const resolveQuestion = id => {
    observedInputs.delete(id);
    if (!waiting.delete(id)) return;
    const pending = n => n.id === id && (n.kind === "input" || n.kind === "approval");
    for (const list of [notices, pendingNotices]) {
      const index = list.findIndex(pending);
      if (index >= 0) list.splice(index, 1);
    }
    if (shownNotice && pending(shownNotice)) {
      if (pendingNotices.length) showNotice(pendingNotices.shift());
      else foldIsland();
    }
  };
  const renderIslandBoard = (rows) => {
    if (!island) return;
    rows ??= threadRows();
    const grid = islandBoard.querySelector(".island-groups");
    const active = new Map(rows.map(row => [row.id, row]));
    // A click only navigates. Require the native input -> working transition
    // before resolving a request whose RPC status notification was missed.
    for (const id of observedInputs) {
      const row = islandRow(id);
      if (row?.dataset.sidebarIndicator !== "working") continue;
      if (row.matches('[aria-current="page"]') && document.querySelector(
        '[data-app-shell-active-page="true"] :is([data-composer-request-card],[data-request-input-other-row])')) continue;
      resolveQuestion(id);
    }
    const card = (id, kind, title) => {
      const row = active.get(id);
      const label = retryLabel(id,kind) || islandLabels[kind] || "运行中";
      const name = islandRow(id)?.getAttribute("data-app-action-sidebar-thread-title") || title || "对话 " + id.slice(0, 8);
      const detail = [(row?.inferred ? "≈" : "") + modelShort(row?.responseModel || row?.model), row?.effort, row?.agentCount && row.agentCount + " 个子代理"].filter(Boolean).join(" · ");
      return `<button type="button" data-thread="${escapeHtml(id)}" data-kind="${kind}">
        <strong>${escapeHtml(name)}</strong><span>${label}</span><small>${escapeHtml(detail)}</small></button>`;
    };
    const group = (title, cards) => `<section class="island-group"><h3>${title} · ${cards.length}</h3><div class="island-grid">${cards.join("")}</div></section>`;
    for (const row of document.querySelectorAll('[data-app-action-sidebar-thread-row][data-sidebar-indicator="input"]')) {
      const id = sidebarThreadId(row);
      if (!id || usageSnapshot?.analytics?.childIds?.includes(id)) continue;
      observedInputs.add(id);
      if (!waiting.has(id)) waiting.set(id, "input");
    }
    const questions = new Map(waiting);
    const recent = new Map(notices.map(n => [n.id, n]));
    const failed = [], done = [];
    for (const n of notices) {
      if (questions.has(n.id)) continue;
      if (n.kind === "failed") failed.push(n);
      if (n.kind === "done") done.push(n);
    }
    for (const { id, finishedAt } of recentCompletions) {
      if (done.length >= 20) break;
      if (finishedAt <= readCompletions[id]) continue;
      if (!recent.has(id) && !active.has(id) && !questions.has(id) && islandRow(id)) done.push({ id, kind:"done" });
    }
    const running = rows.filter(r => !recent.has(r.id) && !questions.has(r.id));
    readableNotices = new Set([...done, ...failed].map(n => n.id));
    for (const [name, count] of [["running", running.length], ["done", done.length], ["input", questions.size], ["failed", failed.length]]) {
      const circle = island.querySelector('[data-count="' + name + '"]');
      if (circle.textContent !== String(count)) circle.textContent = String(count);
    }
    const summary = "进行中 " + running.length + "，完成 " + done.length + "，问题 " + questions.size + "，报错 " + failed.length;
    const trigger = island.querySelector(".island-trigger");
    if (trigger.title !== summary) trigger.title = summary;
    if (!island.hasAttribute("data-open")) return;
    const issues = [...questions].map(([id, kind]) => card(id, kind, recent.get(id)?.title));
    const noticeCard = n => card(n.id, n.kind, n.title);
    const html = group("进行中", running.map(r => card(r.id, "running", r.title)))
      + group("完成", done.map(noticeCard)) + group("问题", issues) + group("报错", failed.map(noticeCard));
    if (html === islandMarkup) return;
    islandMarkup = html;
    const focused = shadow.activeElement?.dataset.thread;
    grid.innerHTML = html;
    if (focused) grid.querySelector('[data-thread="' + CSS.escape(focused) + '"]')?.focus({ preventScroll:true });
  };
  let islandMarkup;
  let weeklyHint = null;
  const onTaskEvent = event => {
    if (event.origin !== window.location.origin || event.source !== window) return;
    const { type, method, params } = event.data || {};
    if (type === "mcp-notification" && method === "account/rateLimits/updated") {
      const limits = params?.rateLimits;
      const week = [limits?.primary, limits?.secondary].find(w => w?.windowDurationMins === 10080);
      if (limits?.limitId === "codex" && Number.isFinite(week?.usedPercent)) weeklyHint = 100 - week.usedPercent;
      return;
    }
    if (type !== "mcp-notification" || !["turn/completed", "thread/status/changed", "turn/started", "error", "item/completed"].includes(method)) return;
    const id = params?.threadId;
    if (method === "turn/started" && pendingComposerGoal &&
        (id === pendingComposerGoal.id || (!pendingComposerGoal.id && id === handoffCurrent()))) pendingComposerGoal = null;
    if (method === "item/completed" && (!waiting.has(id) || params.item?.type !== "userMessage")) return;
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) || usageSnapshot?.analytics?.childIds?.includes(id)) return;
    if (restartTicket?.id === id && (method === "turn/started" ||
        (method === "turn/completed" && (!restartTicket.stopping || params.turn?.status === "completed")))) cancelRestart();
    const row = islandRow(id);
    if (!row && threadId() !== id && !usageSnapshot?.analytics?.threads?.some(t => t.id === id) && !waiting.has(id)) return;
    if (event.isTrusted) trackRetry(id,method,params);
    let kind;
    if (method === "thread/status/changed") {
      const flags = params.status?.activeFlags || [];
      if (flags.includes("waitingOnApproval")) kind = "approval";
      else if (flags.includes("waitingOnUserInput")) kind = "input";
      else if (waiting.has(id) && (params.status?.type !== "active" || !Array.isArray(params.status.activeFlags))) return;
    } else if (method === "turn/completed") {
      if (params.turn?.status === "completed") kind = sseTimeout(params.turn.error) ? "failed" : "done";
      if (params.turn?.status === "failed") kind = "failed";
    } else if (method === "error") {
      if (params.willRetry !== false) return;
      kind = "failed";
    }
    if (!kind && method !== "turn/started" && !waiting.has(id)) return;
    if (kind && waiting.get(id) === kind) return;
    if (kind === "done" || kind === "failed") {
      const turn = params.turn?.id || params.turnId;
      if (turn && seenTurns.has(turn)) return;
      if (turn) seenTurns.add(turn);
      if (seenTurns.size > 128) seenTurns.delete(seenTurns.values().next().value);
    }
    resolveQuestion(id);
    const old = notices.findIndex(n => n.id === id);
    if (old >= 0) notices.splice(old, 1);
    const queued = pendingNotices.findIndex(n => n.id === id);
    if (queued >= 0) pendingNotices.splice(queued, 1);
    if (!shownNotice || shownNotice.id === id) {
      if (pendingNotices.length) showNotice(pendingNotices.shift());
      else foldIsland();
    }
    if (!kind) {
      renderIslandBoard();
      return;
    }
    if (kind === "input" || kind === "approval") {
      waiting.set(id, kind);
      if (row?.dataset.sidebarIndicator === "input") observedInputs.add(id);
    }
    const item = { id, kind, receivedAt: Date.now(), title: row?.getAttribute("data-app-action-sidebar-thread-title") || "对话 " + id.slice(0, 8) };
    notices.unshift(item);
    if (notices.length > 20) notices.pop();
    renderIslandBoard();
    if (!shownNotice) showNotice(item);
    else {
      pendingNotices.push(item);
      if (pendingNotices.length > 20) pendingNotices.shift();
    }
  };
  const setIslandOpen = open => {
    island.toggleAttribute("data-open", open);
    const trigger = island.querySelector(".island-trigger");
    trigger.setAttribute("aria-expanded", String(open));
    islandBoard.inert = !open;
    if (open) {
      islandBoard.querySelector("[role=status]").textContent = "";
      renderIslandBoard();
      islandBoard.scrollTop = 0;
      islandBoard.querySelector(".island-close").focus({ preventScroll:true });
    } else if (island.contains(shadow.activeElement)) trigger.focus({ preventScroll:true });
  };
  const outsideIsland = event => {
    if (island.hasAttribute("data-open") && !event.composedPath().includes(island)) setIslandOpen(false);
  };
  let islandStatusObserver, dotObserver, dotFrame, lastDotAt = 0, dotRoom;
  let dotMessages = [];
  const dotDestination = () => document.querySelector('button[data-sidebar-destination^="builtin:orbit:"]');
  // Read the native DM timeline, including messages virtualized out of the DOM.
// Never persist previews or fetch through a separate account/session.
let dotFeed, dotUnsubscribe, dotLoading = false;
let dotWatermark = Date.now();
const updateDotEffects = clock => {
  const latest = dotMessages[0];
  if (!latest) return;
  const fresh = latest.sent > dotWatermark;
  if (fresh) {
    dotWatermark = latest.sent;
    if (!island.hasAttribute("data-open") && dotDestination()?.ariaCurrent !== "page") {
      const item = {kind:"dot", id:"dot:" + latest.id, title:clock};
      if (!shownNotice || shownNotice.kind === "dot") showNotice(item);
      else {
        const queued = pendingNotices.findIndex(n => n.kind === "dot");
        if (queued < 0) pendingNotices.push(item);
        else pendingNotices[queued] = item;
      }
    }
    if (island.hasAttribute("data-open") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      islandBoard.querySelector(".dot-list button")?.animate(
        [{opacity:0, transform:"translateY(-6px)"},{opacity:1, transform:"none"}],260);
    }
  }
  if (dotDestination()?.ariaCurrent !== "page") return;
  const article = document.querySelector('[data-app-shell-active-page=true] ' + dotSelector +
    '[data-message-id="' + CSS.escape(latest.id) + '"]');
  const paragraph = article?.querySelector("[data-markdown-text-style] p:last-of-type");
  if (!paragraph || !paragraph.getClientRects().length) return;
  if (fresh && !confettiText.has(paragraph)) confettiText.set(paragraph, "");
  updateConfettiText(paragraph, true);
};
const releaseDotFeed = () => {
  dotUnsubscribe?.();
  dotUnsubscribe = dotFeed = null;
};
const readDotHistory = room => {
  if (!room) return dotMessages;
  const aeon = room.slice("builtin:orbit:".length);
  const articles = [...document.querySelectorAll(dotSelector)];
  const props = branchProps(articles.at(-1) || document.querySelector("[data-dot-composer]"),
    p => p.room?.aeon_id === aeon && p.timeline?.getSnapshot && p.timeline.subscribe);
  if (props && props.timeline !== dotFeed) {
    releaseDotFeed();
    dotFeed = props.timeline;
    dotUnsubscribe = dotFeed.subscribe(() => {
      if (!destroyed && !dotFrame) dotFrame = requestAnimationFrame(refreshDot);
    });
  }
  const recent = new Map(dotMessages.map(m => [m.id,m]));
  for (const article of articles) {
    const owner = branchProps(article,p => p.message?.senderAeonId);
    if (owner && owner.message.senderAeonId !== aeon) continue;
    const sent = Date.parse(article.querySelector("time[datetime]")?.dateTime);
    const id = article.dataset.messageId;
    if (!id || !Number.isFinite(sent)) continue;
    const text = article.querySelector("[data-markdown-text-style]")?.textContent.trim().slice(0,2000);
    recent.set(id,{id,sent,text:text || recent.get(id)?.text || "查看原消息"});
  }
  const snapshot = dotFeed?.getSnapshot();
  for (const m of snapshot?.messages || []) {
    if (m.senderAeonId !== aeon || !m.id) continue;
    if (m.deletedAt || m.deliveryError || snapshot.unconfirmedIds?.has(m.id)) {
      recent.delete(m.id);
      continue;
    }
    const sent = Date.parse(m.createdAt);
    if (!Number.isFinite(sent)) continue;
    const text = typeof m.text === "string" ? m.text.trim().slice(0,2000) : "";
    recent.set(m.id,{id:m.id,sent,text:text || recent.get(m.id)?.text || "查看原消息"});
  }
  return [...recent.values()].sort((a,b) => b.sent - a.sent).slice(0,10);
};
const loadDotHistory = async () => {
  refreshDot();
  if (dotLoading || dotFeed?.getSnapshot().loaded && dotMessages.length) return;
  const destination = dotDestination();
  const status = islandBoard.querySelector("[role=status]");
  if (!destination) {
    status.textContent = "未找到 Dot 入口";
    return;
  }
  const id = threadId();
  const returnTo = id && islandRow(id)?.querySelector("[data-interactive-row-button]");
  const open = destination.ariaCurrent !== "page";
  dotLoading = true;
  try {
    if (open) destination.click();
    status.textContent = "正在加载 Dot 消息…";
    const ready = await waitFor(() => destroyed || dotDestination()?.ariaCurrent === "page" &&
      (document.querySelector('[data-app-shell-active-page=true] ' + dotSelector) || dotFeed?.getSnapshot().loaded),8000);
    if (destroyed) return;
    refreshDot();
    status.textContent = ready && dotMessages.length ? "" : "未取得最新消息，可点击上方时间打开 Dot";
    if (open && returnTo && dotDestination()?.ariaCurrent === "page" &&
        island.hasAttribute("data-open") && !islandBoard.querySelector(".dot-list").hidden) {
      islandRow(id)?.querySelector("[data-interactive-row-button]")?.click();
    }
  } finally {
    dotLoading = false;
  }
};

  const renderDotList = () => {
    const list = islandBoard.querySelector(".dot-list");
    islandBoard.querySelector(".dot-column h3").textContent = "Dot · " + dotMessages.length;
    const focused = shadow.activeElement?.dataset.dotId;
    const html = dotMessages.map(m => `<button type="button" data-dot-id="${escapeHtml(m.id)}">
      <time>${escapeHtml(new Date(m.sent).toLocaleString())}</time><span>${escapeHtml(m.text)}</span></button>`).join("");
    if (html === list.lastMarkup) return;
    list.lastMarkup = html;
    list.innerHTML = html || '<button type="button" data-dot-toggle>加载最近消息</button>';
    if (focused) list.querySelector('[data-dot-id="' + CSS.escape(focused) + '"]')?.focus({preventScroll:true});
  };
  const showDotList = show => {
    islandBoard.scrollTop = 0;
    islandBoard.scrollLeft = show ? islandBoard.scrollWidth : 0;
    if (show || !dotMessages.length) void loadDotHistory();
  };
  const dotSelector = 'article[data-dot-message="true"]:not(.self)';
  const refreshDot = () => {
    dotFrame = 0;
    if (destroyed) return;
    const room = dotDestination()?.dataset.sidebarDestination;
    if (room && room !== dotRoom) {
      releaseDotFeed();
      dotRoom = room;
      dotMessages = [];
      dotWatermark = Date.now();
    }
    dotMessages = readDotHistory(room);
    lastDotAt = dotMessages[0]?.sent || 0;
    renderDotList();
    const date = new Date(lastDotAt);
    const pad = n => String(n).padStart(2,"0");
    const day = pad(date.getMonth()+1) + "/" + pad(date.getDate());
    const clock = pad(date.getHours()) + ":" + pad(date.getMinutes());
    updateDotEffects(clock);
    const short = date.toDateString() === new Date().toDateString() ? clock : day + " " + clock;
    const full = lastDotAt ? "Dot 上次发送 " + date.getFullYear() + "/" + day + " " + clock + ":" + pad(date.getSeconds()) : "暂无已加载的 Dot 消息";
    for (const node of shadow.querySelectorAll("[data-dot-sent]")) {
      const label = node.hasAttribute("data-full") ? full : "Dot " + (lastDotAt ? short : "—");
      if (node.textContent !== label) node.textContent = label;
      node.title = full + "（本地时间，按已加载消息）";
    }
  };
  const observeDot = () => {
    refreshDot();
    dotObserver = new MutationObserver(records => {
      if (dotFrame) return;
      for (const record of records) {
        if (record.target.closest?.(dotSelector) || [...record.addedNodes].some(n =>
          n.nodeType === 1 && (n.matches(dotSelector) || n.querySelector(dotSelector)))) {
          dotFrame = requestAnimationFrame(refreshDot);
          break;
        }
      }
    });
    dotObserver.observe(document.body, { childList:true, subtree:true, attributes:true, attributeFilter:["datetime","data-dot-message"] });
  };
  const installIsland = () => {
    island = shadow.querySelector(".task-island");
    if (!island) return;
    islandBoard = shadow.querySelector(".island-board");
    installAuthorizationReply();
    observeDot();
    islandStatusObserver = new MutationObserver(() => renderIslandBoard());
    islandStatusObserver.observe(document.body, { subtree:true, attributes:true, attributeFilter:["data-sidebar-indicator"] });
    const meter = shadow.querySelector(".usage-meter");
    const layout = () => {
      const edge = meter.getBoundingClientRect().left || shadow.querySelector(".launcher").getBoundingClientRect().left;
      const tiny = edge < 450;
      const left = Math.min(innerWidth / 2, edge - 164);
      island.toggleAttribute("data-tiny", tiny);
      island.style.left = (left < 416 ? innerWidth / 2 : left) + "px";
      island.style.top = left < 416 ? "40px" : "6px";
      island.style.setProperty("--island-expanded-top", edge - innerWidth / 2 >= 168 ? "1px" : "40px");
    };
    islandResize = new ResizeObserver(layout);
    islandResize.observe(meter);
    islandResize.observe(root);
    island.querySelector(".island-trigger").addEventListener("click", event => {
      setIslandOpen(true);
      showDotList(shownNotice?.kind === "dot" || !!event.target.closest("[data-dot-sent]"));
    });
    const visitDot = async id => {
      const destination = dotDestination();
      if (!destination) {
        setIslandOpen(true);
        islandBoard.querySelector("[role=status]").textContent = "当前侧栏没有 Dot 入口";
        return;
      }
      setIslandOpen(false);
      if (destination.ariaCurrent !== "page") destination.click();
      if (!id) return;
      const message = await waitFor(() => document.querySelector('[data-app-shell-active-page=true] article[data-dot-message][data-message-id="' + CSS.escape(id) + '"]'),3000);
      if (destroyed) return;
      if (message) {
        message.scrollIntoView({block:"center"});
        message.animate([{backgroundColor:"#ad83ff55"},{backgroundColor:"transparent"}],1100);
      } else if (dotDestination()?.ariaCurrent === "page") {
        setIslandOpen(true);
        islandBoard.querySelector("[role=status]").textContent = "已打开 Dot，原消息暂未加载";
      }
    };
    meter.querySelector("[data-dot-sent]").addEventListener("click", e => {
      e.stopPropagation();
      void visitDot();
    });
    island.querySelector(".island-close").addEventListener("click", () => setIslandOpen(false));
    document.addEventListener("pointerdown", outsideIsland, true);
    document.addEventListener("click", onSidebarVisit, true);
    islandBoard.addEventListener("click", async event => {
      if (event.target.closest("[data-dot-toggle]")) return showDotList(true);
      const dot = event.target.closest("[data-dot-id],[data-dot-sent]");
      if (dot) return visitDot(dot.dataset.dotId);
      const card = event.target.closest("[data-thread]");
      const id = card?.dataset.thread;
      if (!id) return;
      const target = islandRow(id)?.querySelector("[data-interactive-row-button]");
      const active = () => threadId() === id && dotDestination()?.ariaCurrent !== "page";
      if (!active()) target?.click();
      if (!active() && (!target || !await waitFor(active,700))) {
        if (destroyed || !island.hasAttribute("data-open")) return;
        const sidebar = document.querySelector('[data-ds-part="sidebar"]');
        let node = sidebar?.[Object.keys(sidebar || {}).find(k => k.startsWith("__reactFiber$"))];
        while (node && !node.memoizedProps?.value?.router?.navigate) node = node.return;
        const router = node?.memoizedProps.value.router;
        if (router && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
          try { await router.navigate("/local/" + id); }
          catch (error) { console.warn("[dream-skin] thread navigation failed",error); }
        }
        if (!await waitFor(active,2000)) {
          islandBoard.querySelector("[role=status]").textContent = "无法打开该对话，请检查它是否仍可用";
          return;
        }
      }
      if (destroyed) return;
      setIslandOpen(false);
      void readAfterNavigation(id);
    });
    island.addEventListener("keydown", e => {
      if (e.key === "Escape") { setIslandOpen(false); pendingNotices.length = 0; foldIsland(); }
    });
    window.addEventListener("message", onTaskEvent);
  };
  const dollars = n => Number.isFinite(n) ? "$" + n.toFixed(n < 1 ? 4 : 2) : "—";
  const threadRows = () => {
    const running = new Map((usageSnapshot?.analytics?.threads || []).map(t => [t.id, t]));
    for (const row of document.querySelectorAll("[data-app-action-sidebar-thread-row]")) {
      const id = sidebarThreadId(row);
      if (!id || usageSnapshot?.analytics?.childIds?.includes(id)) continue;
      if (row.getAttribute("data-sidebar-indicator") === "working") {
        running.set(id, { ...(running.get(id) || { id }), title: row.getAttribute("data-app-action-sidebar-thread-title") });
      } else running.delete(id);
    }
    return [...running.values()];
  };
  const etaText = () => {
    const week = usageSnapshot?.windows?.find(w => w.label === "7d");
    if (week?.remainingPercent === 0) return "已用尽";
    const seconds = usageSnapshot?.analytics?.etaSeconds;
    if (!Number.isFinite(seconds)) return "待估";
    if (week?.resetsAt && Date.now() / 1000 + seconds >= week.resetsAt) return "重置前够用";
    const m = Math.max(1, Math.round(seconds / 60));
    return "约" + (m >= 1440 ? Math.floor(m / 1440) + "天" + Math.floor(m % 1440 / 60) + "时"
      : m >= 60 ? Math.floor(m / 60) + "时" + m % 60 + "分" : m + "分");
  };
  let splitPane, splitObserver;
  const positionSplitGlass = () => {
    const rect = splitPane?.getBoundingClientRect();
    if (!rect?.width || rect.left < 1) {
      chromeGlassLayer?.removeAttribute("data-dream-split");
      return;
    }
    const left = Math.round(rect.left);
    const width = Math.round(rect.width);
    if (chromeGlassLayer.style.getPropertyValue("--dream-split-left") !== left + "px") {
      chromeGlassLayer.style.setProperty("--dream-split-left", left + "px");
    }
    if (chromeGlassLayer.style.getPropertyValue("--dream-split-width") !== width + "px") {
      chromeGlassLayer.style.setProperty("--dream-split-width", width + "px");
    }
    if (!chromeGlassLayer.hasAttribute("data-dream-split")) chromeGlassLayer.setAttribute("data-dream-split", "");
  };
  const syncSplitGlass = () => {
    const pane = document.querySelector('[data-app-shell-active-page="true"] aside[data-app-shell-focus-area="right-panel"]');
    if (pane !== splitPane) {
      splitObserver?.disconnect();
      splitPane = pane;
      if (pane) {
        splitObserver = new ResizeObserver(positionSplitGlass);
        splitObserver.observe(pane);
      }
      positionSplitGlass();
    }
  };
  const sidebarUsage = count => {
    syncSplitGlass();
    const profile = document.querySelector("[data-profile-scroll]")?.parentElement;
    if (profile !== profileShell) {
      profileShell?.removeAttribute("data-dream-profile-shell");
      profile?.setAttribute("data-dream-profile-shell", "");
      profileShell = profile;
    }
    const button = document.querySelector('[data-ds-part="sidebar"] button[aria-description*="%"] [data-transition-phase]')?.closest("button");

    if (button !== allowanceButton) {
      allowanceButton?.removeAttribute("data-dream-allowance");
      allowanceButton = button;
    }
    if (!button) return;
    const value = button.getAttribute("aria-description").match(/(\d{1,3}(?:\.\d+)?)\s*%/)?.[1];
    const summary = `${value ?? "—"}% · ${count} 并发\n${etaText()}`;
    if (button.getAttribute("data-dream-allowance") !== summary) button.setAttribute("data-dream-allowance", summary);
  };
  let goReference;
  const isGo = m => m.model.startsWith("opencode-go/");
  const subscriptionTable = selected => {
    const plan = usageSnapshot?.subscription;
    if (!plan) return "";
    const days = usageSnapshot?.history?.days || [];
    const accounts = usageSnapshot?.openCode || [];
    const isAstra = m => /^(codex\/)?gpt-6\.3-astra$/.test(m.model);
    const gpt = days.find(d => d.day === plan.day)?.models
      .filter(m => /^(codex\/)?gpt-/.test(m.model)) || [];
    const reference = plan.astra;
    const unitCost = plan.chat / plan.units;
    const apiTotal = list => list.every(m => Number.isFinite(m.usd)) && list.reduce((s,m) => s + m.usd,0);
    const gptUsd = apiTotal(gpt);
    const row = (title, list, factor, baseline) => {
      const sum = field => list.reduce((s,m) => s + m[field],0);
      const usd = apiTotal(list);
      const tokens = sum("total");
      const budget = baseline ? baseline.cost * tokens / baseline.tokens : factor * usd;
      const usable = budget > 0 && usd > 0;
      const rate = (amount,qty) => usable && qty > 0 ? "¥" + (budget * amount / usd * 1e6 / qty).toFixed(4) : "—";
      const overall = baseline ? "¥" + Number((baseline.cost * 1e6 / baseline.tokens).toFixed(5)) : rate(usd,sum("total"));
      return `<tr><th>${title}</th><td>${rate(sum("inputUsd"),sum("input")-sum("cachedInput")-sum("cacheWrite"))}</td>
        <td>${rate(sum("outputUsd"),sum("output"))}</td><td>${rate(sum("cachedUsd"),sum("cachedInput"))}</td>
        <td>${rate(sum("writeUsd"),sum("cacheWrite"))}</td><td>${overall}</td>
        <td>${budget > 0 ? "¥" + budget.toFixed(budget < .01 ? 4 : 2) : "—"}</td></tr>`;
    };
    return `<section class="usage-item pricing"><strong>订阅折算 · 元 / 百万 Token</strong>
      <table><thead><tr><th>订阅</th><th>普通输入</th><th>输出</th><th>缓存命中</th><th>缓存写入</th><th>综合</th><th>区间成本</th></tr></thead>
      <tbody>${row("OpenCode Go",selected.filter(isGo),null,goReference)}
      ${row("ChatGPT · Astra",selected.filter(isAstra),gptUsd ? unitCost / gptUsd : null,reference)}</tbody></table>
      <div class="basis">${usageSnapshot.history?.partial ? "部分历史记录不完整。" : ""}按各类 API 估价占比分摊，推理计入输出。无样本或价格未知显示 —。</div>
      <div class="basis">OpenCode 每账号 ¥${plan.go}${accounts.length ? " · " + accounts.length + " 个合计 ¥" + accounts.length * plan.go : ""}。${goReference ? "每账号预计 " + numeric(Math.round(goReference.tokens)) + " Token。" + goReference.note : "未设置参考用量"}</div>
      <div class="basis">${reference
        ? `Astra 综合单价按 ${escapeHtml(reference.day)} 的 ¥${reference.cost} ÷ ${numeric(reference.tokens)} Token 折算。区间成本按所选日期的 Token 总量计算，分类单价按区间内的 API 估价占比分摊。`
        : `ChatGPT 暂按 ¥${plan.chat} 覆盖 ${plan.units} 份 ${escapeHtml(plan.day)} 的全部 GPT 用量估算。`}</div></section>`;
  };
  const quotaTrendHtml = () => {
    const history = usageSnapshot?.history;
    const rows = history?.weeks;
    const heading = "<strong>Codex · 周额度趋势（仅 GPT）</strong>";
    if (!rows?.length) return heading + '<div class="basis">' +
      (history?.loading ? "正在读取历史对话…" : "暂无带周额度记录的对话") + "</div>";
    const peak = Math.max(...rows.map(row => row.estimatedUsd || 0));
    const liveReset = usageSnapshot.windows?.find(w => w.label === "7d")?.resetsAt;
    const cards = rows.map((row,index) => {
      const date = new Date(row.reset * 1000);
      const active = Math.abs(liveReset - row.reset) <= 3600 && row.reset * 1000 > Date.now();
      const label = date.toLocaleDateString("zh-CN",{month:"2-digit",day:"2-digit"});
      const previous = rows[index + 1]?.estimatedUsd;
      const delta = previous && row.estimatedUsd ? (row.estimatedUsd / previous - 1) * 100 : null;
      const change = delta == null ? "" : " · 较上期 " + (delta > 0 ? "+" : "") + delta.toFixed(1) + "%";
      const width = peak && row.estimatedUsd ? 100 * row.estimatedUsd / peak : 0;
      return `<section class="usage-item" title="${escapeHtml(date.toLocaleString())} 重置">
        <div class="thread-heading"><b>${active ? "本期 · " : ""}${label} 重置</b><b>整周估算 ${dollars(row.estimatedUsd)}</b></div>
        <div class="usage-track"><i style="width:${width}%"></i></div>
        <div>已用 ${+row.used.toFixed(2)}% · API ≈ ${dollars(row.usd)}${change}</div>
      </section>`;
    });
    return heading + '<div class="basis">' + (history.loading ? "正在更新。 " : "") +
      (history.partial ? "部分日志不完整，估算可能偏低。 " : "") +
      '按本机记录的重置时间分组，整周估算为等效 API 费用除以已用比例。横条按最高估值缩放，多账号的周期可能重叠。</div>' +
      cards.slice(0,3).join("") + (cards.length > 3
        ? '<details><summary>更早的 ' + (cards.length - 3) + ' 期</summary>' + cards.slice(3).join("") + '</details>' : "");
  };
  const usageBreakdown = rows => {
    const a = usageSnapshot?.analytics;
    const week = usageView === "week";
    const tabs = `<div class="usage-tabs"><button data-usage="threads" aria-pressed="${!week}">并发 ${rows.length}</button>
      <button data-usage="week" aria-pressed="${week}">周额度与 OpenCode</button></div>`;
    if (!week) {
      const total = rows.reduce((sum, row) => sum + (row.total || 0), 0);
      const levels = ["minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
      const cards = rows.map(row => {
        const rank = levels.indexOf(row.effort) + 1;
        const modelName = (row.inferred ? "≈" : "") + ((row.responseModel || row.model)?.split("/").at(-1) || "等待模型记录");
        const percent = total && Number.isFinite(row.total) ? row.total / total * 100 : null;
        return `<section class="usage-item thread-card" data-level="${rank}">
          <div class="thread-heading"><strong>${escapeHtml(row.title || "对话 " + row.id.slice(0, 8))}</strong>
          ${row.partial ? "<small>部分记录</small>" : ""}</div>
          <div class="model-line"><span class="model" title="${escapeHtml(modelName)}">${escapeHtml(modelName)}</span>
          <span class="level">${rank ? levels[rank-1] : "未记录"}</span></div>
          <div class="thread-heading"><b>${numeric(row.total)} Token</b><b>${percent === null ? "—" : percent.toFixed(1) + "%"}</b></div>
          <div class="usage-track"><i style="width:${percent || 0}%"></i></div>
          <div class="counters"><span>输入 ${numeric(row.input)}</span><span>缓存 ${numeric(row.cachedInput)}</span>
          <span>输出 ${numeric(row.output)}</span><span>推理 ${numeric(row.reasoning)}</span></div>
          <div class="thread-heading"><strong>API ≈ ${dollars(row.usd)}</strong><span>子代理 ${row.agentCount || 0}</span></div>
        </section>`;
      }).join("");
      return tabs + `<div class="basis">占比按并发对话本轮已记录的 Token 计算。缓存计入输入，推理计入输出。</div>
        <div class="thread-grid">${cards || "当前没有运行中的对话"}</div>`;
    }
    const sample = a?.sample;
    const basis = a?.complete ? "按本周已用比例外推" : sample
      ? `按最近 ${((sample.end - sample.start) / 3600000).toFixed(1)} 小时消耗的 ${sample.quotaPercent.toFixed(1)}% 外推，记录不全可能低估`
      : "暂无足够的周额度变化样本";
    const oc = usageSnapshot?.openCode;
    const check = usageSnapshot?.weeklyProbe;
    const checkMessage = {
      baseline:"已监测周额度", sending:"正在发送临时消息", decreased:"临时消息已完成，额度已下降",
      completed:check?.probeInfo?.replied ? "临时对话已回复 OK，额度百分比未下降" : "临时消息已完成，暂未确认百分比下降",
      failed:check?.probeInfo?.retryAt ? "临时消息失败，将自动重试" : "临时消息未确认成功，已停止重试",
      unavailable:"暂时无法核对周额度",
    }[check?.result];
    return tabs + quotaTrendHtml() + `<strong>OpenCode Go · 剩余额度</strong>`
      + (oc?.length ? oc.map((row,i) => `<div class="oc-row"><b>账户 ${i+1}</b>
        ${row.windows.map(w => `<span title="${w.resetsAt ? escapeHtml(new Date(w.resetsAt).toLocaleString()) + " 重置" : ""}">${escapeHtml(w.label)} ${w.remaining}%</span>`).join("") || "查询失败，请检查密钥或网络"}</div>`).join("") : oc ? "尚未配置账户" : "暂未取得额度")
      + '<div class="basis">在 DreamSkin 的「设置与维护」中管理 OpenCode Go 密钥。</div>'
      + `<strong>Codex · 周额度预计${etaText().startsWith("约") ? etaText() + "后耗尽" : etaText()}</strong>
        ${checkMessage ? '<div class="basis">' + checkMessage + (Number.isFinite(check.remaining) ? ' · 剩余 ' + check.remaining + '%' : '') + '</div>' : ''}
        <div class="basis">${basis}。只统计 GPT 模型，API 为美元等效估值，不是账单。</div>`
      + (a?.models || []).map(m => `<section class="usage-item"><b>${escapeHtml(m.model === "unknown" ? "未识别模型" : m.model)}</b>
        <div>已记录　${numeric(m.total)} Token　${dollars(m.usd)}</div>
        <div>整周约　${numeric(m.estimatedTokens)} Token　${dollars(m.estimatedUsd)}</div></section>`).join("");
  };
  const renderUsage = () => {
    reconcileTurnMeter();
    if (!shadow) return;
    const rows = threadRows();
    renderIslandBoard(rows);
    sidebarUsage(rows.length);
    const compact = shadow.querySelector(".usage-compact");
    const detail = shadow.querySelector(".usage-detail");
    const meter = shadow.querySelector(".usage-meter");
    if (meter) meter.hidden = !settings.usageVisible;
    if (compact) {
      if (island) refreshDot();
      const total = usageSnapshot?.tokens?.total;
      compact.innerHTML = `<button data-usage="threads">并发 ${rows.length}</button>
        <button data-usage="week" title="周额度预计耗尽时间，按最近最多 6 小时消耗估算">周余 ${etaText()}</button>
        ${usageWindowsHtml(true)}
        <span class="usage-token-compact" title="今日 Token">T ${Number.isFinite(total) ? formatTokens(total) : "—"}</span>`;
    }
    const chart = shadow.querySelector(".history-host");
    if (chart) {
      chart.hidden = usageView !== "week";
      if (!chart.hidden && panelOpen && !chart.closest("article").hidden) renderHistory(chart,usageSnapshot?.history);
    }
    if (detail) {
      const tokens = usageSnapshot?.tokens;
      const expanded = detail.querySelector("details[open]");
      detail.innerHTML = `${usageBreakdown(rows)}${usageWindowsHtml(false)}
        <div class="token-summary">
          <span>今日 Token</span><b>${tokens ? formatTokens(tokens.total) : "—"}</b>
          <small>${tokens ? `输入 ${formatTokens(tokens.input)} · 缓存 ${formatTokens(tokens.cachedInput)} · 输出 ${formatTokens(tokens.output)}` : "等待今日 Codex 用量快照"}</small>
        </div>`;
      if (expanded) detail.querySelector("details")?.setAttribute("open","");
    }
  };
  const renderWallpaperStatus = () => {
    if (!shadow) return;
    const target = shadow.querySelector("[data-wallpaper-status]");
    if (target) target.textContent = settings.wallpaper.name || "当前主题壁纸";
  };

  let capabilityBusy = false;
  let capabilitySignature = "";
  const capabilityEditor = () => document.querySelector(
      '[data-ds-part="composer"] textarea, [data-ds-part="composer"] [contenteditable="true"], ' +
      '.composer-surface-chrome textarea, .composer-surface-chrome [contenteditable="true"]',
    );
  const capabilityEditorText = (editor) => String(
    "value" in editor ? editor.value : editor.textContent || "",
  );
  const capabilityComposerRoot = (editor) => editor.closest?.('[data-ds-part="composer"]') ||
    editor.closest?.('.composer-surface-chrome') ||
    document.querySelector('[data-ds-part="composer"]')?.closest?.('[class*="composer"]') ||
    document.querySelector('.composer-surface-chrome') || editor.parentElement || document;
  const capabilityDraftPresent = (editor, root) => Boolean(
    capabilityEditorText(editor).trim() ||
    editor.querySelector?.('img,[contenteditable=false]') ||
    root?.querySelector?.('[data-attachment-id],[data-composer-attachment],[data-file-attachment]'),
  );
  const capabilitySendButton = (root) => {
    const scopes = [
      root,
      document.querySelector('[data-app-shell-active-page="true"]'),
      document.querySelector('[data-ds-part="home"]'),
      document,
    ];
    for (const scope of new Set(scopes.filter(Boolean))) {
      const button = [...(scope.querySelectorAll?.("button") || [])].find((candidate) => {
        const label = String(candidate.getAttribute?.("aria-label") || candidate.textContent || "").trim();
        return /^(发送|发送消息|Send|Send message)$/i.test(label) &&
          !candidate.disabled && candidate.getAttribute?.("aria-disabled") !== "true" &&
          (Number(candidate.offsetWidth) > 0 || candidate.getClientRects?.().length > 0);
      });
      if (button) return button;
    }
  };
  const allCapabilityCards = () => [
    ...CAPABILITY_DEFAULTS.map((card) => ({ ...card, custom: false })),
    ...settings.customCapabilities.map((card) => ({ ...card, custom: true })),
  ];
  const enabledCapabilityCards = () => {
    const enabled = new Set(settings.capabilityIds);
    return allCapabilityCards().filter((card) => enabled.has(card.id));
  };
  const writeComposerPrompt = (prompt, existingEditor = null) => {
    const editor = existingEditor || capabilityEditor();
    if (!editor) return false;
    editor.focus?.();
    if (!("value" in editor)) {
      const selection = window.getSelection?.();
      const range = document.createRange?.();
      if (selection && range) {
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
        if (document.execCommand?.("insertText", false, prompt)) return editor;
      }
      editor.textContent = prompt;
    } else {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(editor), "value")?.set;
      if (setter) setter.call(editor, prompt);
      else editor.value = prompt;
    }
    const EventConstructor = globalThis.InputEvent || globalThis.Event;
    if (typeof EventConstructor === "function") {
      editor.dispatchEvent?.(new EventConstructor("input", {
        bubbles: true, inputType: "insertText", data: prompt,
      }));
    }
    return editor;
  };

  const activateCapabilityCard = async (card, button) => {
    if (capabilityBusy) return;
    const editor = capabilityEditor();
    if (!editor) {
      branchStatus("未找到输入框，请先打开新聊天页面");
      return;
    }
    const root = capabilityComposerRoot(editor);
    if (settings.capabilityAutoSend && capabilityDraftPresent(editor, root)) {
      branchStatus("输入框已有草稿或附件，未发送，请先清空或关闭一键发送");
      return;
    }
    capabilityBusy = true;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      writeComposerPrompt(card.prompt, editor);
      if (!settings.capabilityAutoSend) return;
      const send = await waitFor(() => {
        if (destroyed || editor.isConnected === false) return null;
        return capabilitySendButton(root);
      }, 3000);
      if (!send || destroyed || editor.isConnected === false) {
        branchStatus(`已填入「${card.label}」，但未找到可用的发送按钮`);
        return;
      }
      const beforeThread = threadId();
      send.click();
      const accepted = await waitFor(() => destroyed || editor.isConnected === false ||
        !capabilityEditorText(editor).trim() || threadId() !== beforeThread, 4000);
      branchStatus(accepted ? `已发送「${card.label}」` : `已点击发送「${card.label}」，请检查新对话`);
    } catch (error) {
      console.warn("[dream-skin] capability card failed", error);
      branchStatus(`「${card.label}」未发送，请检查输入框状态`);
    } finally {
      capabilityBusy = false;
      if (button.isConnected) {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
    }
  };

  const reconcileCapabilityCards = (force = false) => {
    const home = document.querySelector?.('[data-ds-part="home"]');
    const source = home?.querySelector?.('[data-feature="game-source"]');
    const hostNode = source?.parentElement || home;
    const currentSuggestions = new Set(home?.querySelectorAll?.('[class~="group/home-suggestions"]') || []);
    for (const node of hiddenSuggestions) {
      if (!currentSuggestions.has(node)) {
        node.removeAttribute("data-dream-native-suggestions");
        hiddenSuggestions.delete(node);
      }
    }
    for (const node of currentSuggestions) {
      if (node.getAttribute("data-dream-native-suggestions") !== "hidden") {
        node.setAttribute("data-dream-native-suggestions", "hidden");
      }
      hiddenSuggestions.add(node);
    }
    if (!hostNode) {
      document.getElementById(CAPABILITY_GRID_ID)?.remove();
      capabilitySignature = "";
      return;
    }
    const cards = enabledCapabilityCards();
    const signature = JSON.stringify([settings.capabilityAutoSend, cards]);
    let grid = document.getElementById(CAPABILITY_GRID_ID);
    if (!grid || grid.parentElement !== hostNode) {
      grid?.remove();
      grid = document.createElement("div");
      grid.id = CAPABILITY_GRID_ID;
      grid.setAttribute("role", "list");
      hostNode.appendChild(grid);
      capabilitySignature = "";
    }
    if (!force && grid.children.length && signature === capabilitySignature) return;
    capabilitySignature = signature;
    grid.replaceChildren();
    if (!cards.length) {
      const empty = document.createElement("p");
      empty.setAttribute("data-dream-capability-empty", "");
      empty.style.cssText = "grid-column:1/-1;margin:0;padding:22px;text-align:center;color:var(--ds-muted);";
      empty.textContent = "尚未启用快捷卡片，请在 DreamSkin 的「卡片」设置中添加。";
      grid.appendChild(empty);
      return;
    }
    for (const definition of cards) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-dream-capability-card", definition.id);
      button.setAttribute("data-capability-id", definition.id);
      button.setAttribute("role", "listitem");
      button.setAttribute("aria-label",
        `${definition.label}：${settings.capabilityAutoSend ? "一键发送" : "写入输入框"}`);
      const action = settings.capabilityAutoSend ? "点击一键发送 →" : "点击写入输入框 →";
      button.innerHTML = `<strong>${escapeHtml(definition.label)}</strong><small>${action}</small>`;
      button.addEventListener("click", () => void activateCapabilityCard(definition, button));
      grid.appendChild(button);
    }
  };

  const renderCapabilitySettings = () => {
    if (!shadow) return;
    const list = shadow.querySelector("[data-capability-settings]");
    if (!list) return;
    const enabled = new Set(settings.capabilityIds);
    list.innerHTML = allCapabilityCards().map((card) => `
      <div class="capability-setting-row" data-capability-setting="${escapeHtml(card.id)}">
        <input type="checkbox" data-capability-enabled="${escapeHtml(card.id)}" ${enabled.has(card.id) ? "checked" : ""}>
        <span><b>${escapeHtml(card.label)}</b><small>${card.custom ? "自定义" : "内置"}</small></span>
        ${card.custom
          ? `<button type="button" data-action="capability-delete" data-capability-delete="${escapeHtml(card.id)}" aria-label="删除卡片 ${escapeHtml(card.label)}">删除</button>`
          : ""}
      </div>`).join("");
    const count = shadow.querySelector("[data-capability-count]");
    if (count) count.textContent = `${enabled.size} 张已启用 · ${settings.customCapabilities.length}/${CAPABILITY_LIMITS.custom} 张自定义`;
    const autoSend = shadow.querySelector('[data-setting="capabilityAutoSend"]');
    if (autoSend) autoSend.checked = settings.capabilityAutoSend;
  };


  const panelMarkup = () => {
    const catalog = Array.isArray(runtime.wallpaperEngine?.catalog)
      ? runtime.wallpaperEngine.catalog : [];
    const effectOptions = [
      ["inherit", "继承"], ["gaussian", "高斯模糊"], ["liquid", "液态玻璃"],
      ["blur", "普通模糊"], ["clear", "透明"],
    ];
    const fontPresets = [
      ["inherit", "继承"], ['"Microsoft YaHei UI", "Microsoft YaHei", sans-serif', "微软雅黑"],
      ['"SimSun", serif', "宋体"], ['"Segoe UI Variable", "Segoe UI", sans-serif', "Segoe UI"],
      ['"Cascadia Mono", "Consolas", monospace', "Cascadia Mono"],
    ];
    return `
      <section class="task-island" aria-label="任务动态">
        <button type="button" class="island-trigger" aria-live="polite" aria-atomic="true" aria-expanded="false" aria-controls="task-board" title="查看任务动态">
          <span class="island-counts">
            <span data-count="running" title="进行中">0</span>
            <span data-count="done" title="完成">0</span>
            <span data-count="input" title="问题">0</span>
            <span data-count="failed" title="报错">0</span>
            <span data-dot-sent></span>
          </span>
          <span class="island-quotas">
            <span data-island-quota="chatgpt" title="ChatGPT 额度">GPT --</span>
            <span data-island-quota="opencode" title="OpenCode 月额度">OC 月 --</span>
          </span>
          <span class="island-signal" aria-hidden="true"></span>
          <span class="island-label">任务动态</span><span class="island-title"></span>
        </button>
        <div id="task-board" class="island-board" inert>
          <header>任务动态<button type="button" data-auto-authorize aria-pressed="false">自动授权关</button>
            <button type="button" data-dot-sent data-full></button><button type="button" class="island-close" aria-label="收起任务动态">×</button></header>
          <div role="status"></div><div class="island-columns"><div class="island-groups"></div>
            <section class="quota-column"><h3>额度</h3><div class="quota-list" data-dream-quota-list></div></section>
            <section class="dot-column"><h3>Dot</h3><div class="dot-list"></div></section></div>
        </div>
      </section>
      <button class="launcher" type="button" aria-label="打开 DreamSkin 控制中心" title="DreamSkin 控制中心">
        <span class="launcher-mark">${runtime.dreamSkinIconUrl
          ? `<img src="${escapeHtml(runtime.dreamSkinIconUrl)}" alt="">` : "叶"}</span><span>DreamSkin</span>
      </button>
      <div class="usage-meter" title="点击打开额度详情">
        <button type="button" data-dot-sent></button>
        <div class="usage-compact"></div>
      </div>
      <section class="panel" aria-label="DreamSkin 控制中心" hidden>
        <header>
          <strong>DreamSkin 控制中心</strong>
          <button type="button" data-action="close" aria-label="关闭">×</button>
        </header>
        <nav>
          <button type="button" data-tab="wallpaper" aria-selected="true">壁纸</button>
          <button type="button" data-tab="glass">玻璃</button>
          <button type="button" data-tab="type">字体</button>
          <button type="button" data-tab="performance">性能</button>
          <button type="button" data-tab="capabilities">卡片</button>
          <button type="button" data-tab="usage">额度</button>
        </nav>
        <main>
          <article data-page="wallpaper">
            <div class="section-title"><span>当前壁纸</span><b data-wallpaper-status>${escapeHtml(settings.wallpaper.name)}</b></div>
            <div class="button-row">
              <button type="button" data-action="wallpaper-default">恢复默认壁纸</button>
              <label class="file-button">导入图片 / MP4<input data-input="wallpaper-file" type="file" accept="image/*,video/mp4,video/webm,video/quicktime"></label>
            </div>
            <label>Wallpaper Engine 壁纸
              <select data-setting="wallpaper-engine">
                <option value="">已识别 ${catalog.length} 个项目 · 请选择</option>
                ${catalog.map((item) => {
                  const resolution = item.resolution?.width && item.resolution?.height
                    ? ` · ${item.resolution.width}×${item.resolution.height}` : "";
                  const status = item.usable === false
                    ? `${item.type}（仅低清预览，已禁用）`
                    : item.playable ? item.type : `${item.type}（使用预览）`;
                  return `<option value="${escapeHtml(item.id)}" ${item.usable === false ? "disabled" : ""}>${escapeHtml(item.title)} · ${escapeHtml(status + resolution)}</option>`;
                }).join("")}
              </select>
            </label>
            <div class="settings-grid">
              <label><span>画面适配</span><select data-wallpaper-setting="fit">
                ${[["smart", "智能适配（推荐）"], ["cover", "铺满画面"], ["contain", "完整显示"]]
                  .map(([value, label]) => `<option value="${value}" ${settings.wallpaper.fit === value ? "selected" : ""}>${label}</option>`).join("")}
              </select></label>
              <label><span>清晰度增强</span><input type="range" min="80" max="130" step="5"
                value="${clamp(Number(settings.wallpaper.clarity) || 100, 80, 130)}"
                data-wallpaper-setting="clarity"></label>
            </div>
            <div class="section-title"><span>壁纸延伸范围</span></div>
            <div class="range-grid">
              ${WALLPAPER_RANGES.map((range) => `<label class="check"><input type="checkbox" data-wallpaper-range="${range}" ${settings.wallpaperRanges[range] === false ? "" : "checked"}><span>${RANGE_LABELS[range]}</span></label>`).join("")}
            </div>
            <div class="split">
              <label class="check"><input type="checkbox" data-setting="autoAccent" ${settings.autoAccent ? "checked" : ""}><span>自动提取主题色</span></label>
              <label>自定义主题色<input type="color" data-setting="customAccent" value="${escapeHtml(settings.customAccent)}" ${settings.autoAccent ? "disabled" : ""}></label>
            </div>
            <div class="split">
              <label class="check"><input type="checkbox" data-setting="ripples" ${settings.ripples ? "checked" : ""}><span>鼠标水波纹</span></label>
              <label class="check"><input type="checkbox" data-setting="leaves" ${settings.leaves ? "checked" : ""}><span>落叶</span></label>
            </div>
          </article>
          <article data-page="glass" hidden>
            <div class="settings-grid">
              ${EFFECT_RANGES.map((range) => `<label><span>${RANGE_LABELS[range]}</span><select data-effect-range="${range}">${effectOptions.map(([value, label]) => `<option value="${value}" ${settings.effects[range] === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>`).join("")}
            </div>
            <label class="check"><input type="checkbox" data-setting="glassMotion" ${settings.glassMotion ? "checked" : ""}><span>卡片与输入框跟随鼠标倾斜</span></label>
          </article>
          <article data-page="type" hidden>
            <div class="button-row">
              <button type="button" data-action="font-yahei">一键全局微软雅黑</button>
              <label class="file-button">导入字体<input data-input="font-file" type="file" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"></label>
            </div>
            <div class="settings-grid type-grid">
              ${FONT_RANGES.map((range) => `<div class="type-row"><b>${RANGE_LABELS[range]}</b><select data-font-range="${range}">${fontPresets.map(([value, label]) => `<option value="${escapeHtml(value)}" ${settings.fonts[range] === value ? "selected" : ""}>${label}</option>`).join("")}<option value="__imported__">已导入字体</option></select><label class="color-field"><input type="color" data-color-range="${range}" value="${settings.colors[range] === "inherit" ? "#111111" : escapeHtml(settings.colors[range])}"><span>颜色</span></label><button type="button" data-color-reset="${range}">继承</button></div>`).join("")}
            </div>
          </article>
          <article data-page="performance" hidden>
            <div class="settings-grid">
      <label class="check"><input type="checkbox" data-auth-enabled ${authEnabled ? "checked" : ""}><span>自动授权</span></label>
      <label class="check"><input type="checkbox" data-setting="authTextMatch" ${settings.authTextMatch ? "checked" : ""}><span>命中关键词就提交第一项</span></label>
      <label>授权关键词<input type="text" maxlength="120" data-setting="authKeywords" value="${escapeHtml(settings.authKeywords)}"></label>
              <label class="check"><input type="checkbox" data-setting="longChatHandoff" ${settings.longChatHandoff ? "checked" : ""}><span>长对话自动转接并归档</span></label>
              <label>对话消息达到<select data-setting="handoffMessages">${handoffCounts.map(n => `<option value="${n}" ${Number(settings.handoffMessages) === n ? "selected" : ""}>${n.toLocaleString("zh-CN")} 条</option>`).join("")}</select></label>
            </div>
            <strong data-handoff-size></strong>
            <div class="capability-note">用户和助手每条消息各计一次，不计工具调用、系统消息或文件大小。当前对话运行中达到阈值后，沿用原名、模型和档位转接，确认接收后归档原对话。</div>
            <div class="settings-grid">
              <label><span>动画帧率</span><select data-performance="animationFps">${["system", "165", "120", "90", "60", "30"].map((value) => `<option value="${value}" ${String(settings.performance.animationFps) === value ? "selected" : ""}>${value === "system" ? "跟随屏幕 / 不限帧" : `${value} FPS`}</option>`).join("")}</select></label>
              <label><span>特效分辨率</span><select data-performance="effectResolution">${[["1", "100% 极致"], [".75", "75% 平衡"], [".5", "50% 节能"]].map(([value, label]) => `<option value="${value}" ${String(settings.performance.effectResolution) === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
            </div>
            ${[["antialias", "Canvas 抗锯齿"], ["pauseHidden", "后台暂停可选动画"], ["domOptimization", "限制 DOM 扫描与合并更新"], ["gpuHints", "启用 GPU 合成提示"]].map(([key, label]) => `<label class="check"><input type="checkbox" data-performance="${key}" ${settings.performance[key] ? "checked" : ""}><span>${label}</span></label>`).join("")}
          </article>
          <article data-page="capabilities" hidden>
            <label class="check"><input type="checkbox" data-setting="capabilityAutoSend" ${settings.capabilityAutoSend ? "checked" : ""}><span>点击卡片后一键发送（默认开启）</span></label>
            <div class="capability-note">关闭后只把内容写入输入框。输入框已有草稿或附件时不会自动发送或覆盖。</div>
            <div class="section-title"><span>新聊天快捷卡片</span><b data-capability-count></b></div>
            <div class="capability-settings" data-capability-settings></div>
            <section class="capability-editor">
              <strong>添加自定义卡片</strong>
              <label><span>卡片名称</span><input type="text" data-capability-label maxlength="${CAPABILITY_LIMITS.label}" placeholder="例如：整理本周待办"></label>
              <label><span>点击后发送的内容</span><textarea data-capability-prompt maxlength="${CAPABILITY_LIMITS.prompt}" rows="4" placeholder="输入希望 Codex 执行的任务"></textarea></label>
              <button type="button" data-action="capability-add">添加卡片</button>
              <small data-capability-edit-status role="status"></small>
            </section>
          </article>
          <article data-page="usage" hidden>
            <label class="check"><input type="checkbox" data-setting="usageVisible" ${settings.usageVisible ? "checked" : ""}><span>在顶栏显示额度摘要</span></label>
            ${tokenUnitControls()}
            <div class="history-host"></div><div class="usage-detail"></div>
          </article>
        </main>
        <footer>
          <span data-control-status></span>
          <div class="footer-actions">
            <button type="button" data-action="reset">恢复默认</button>
            ${runtime.control?.pauseBinding
              ? '<button type="button" class="danger" data-action="pause-skin">立即取消皮肤</button>'
              : ""}
          </div>
        </footer>
      </section>`;
  };

  // This component is embedded inside the control-center installation closure.
// Keep its host element mounted while new history snapshots are delivered.
const historyCharts = new WeakMap();

// A quota snapshot and token counter must cover the same interval. Never
// divide a partial month of local logs by the entire account's consumption.
const estimateGoRate = (plan, accounts, history, isGo) => {
  const base = { cost:plan.go, tokens:plan.goTokens, note:"按订阅基准估算，等待同周期额度变化。" };
  const windows = accounts.map(a => a.windows.find(w => w.label === "月"));
  if (!history || !windows.length || windows.some(w => !w?.resetsAt || w.resetsAt <= Date.now())) return base;
  const key = "codex-dream-skin/go-rate/v1";
  const cycle = windows.map(w => w.resetsAt).join(",");
  const remaining = windows.map(w => w.remaining);
  const total = history.days.reduce((sum,day) => sum + day.models.reduce((n,m) => n + (isGo(m) ? m.total : 0),0),0);
  const saved = safeJson(localStorage.getItem(key),null);
  const same = saved?.cycle === cycle && saved.base === plan.goTokens && Array.isArray(saved.remaining) &&
    saved.remaining.length === remaining.length && saved.remaining.every(Number.isFinite) && Number.isSafeInteger(saved.total);
  const save = sample => {
    try { localStorage.setItem(key,JSON.stringify(sample)); }
    catch { console.warn("[dream-skin] unable to save quota reference"); }
  };
  if (!history.loading && (!same || total < saved.total || remaining.some((r,i) => r > saved.remaining[i]))) {
    save({cycle,remaining,total,base:plan.goTokens});
    return base;
  }
  if (!same) return base;
  const used = remaining.reduce((sum,r,i) => sum + saved.remaining[i] - r,0);
  if (!history.loading && used > 0 && total > saved.total && used !== saved.used) {
    saved.used = used;
    saved.delta = total - saved.total;
    save(saved);
  }
  if (!(saved.used > 0 && Number.isSafeInteger(saved.delta) && saved.delta > 0)) return base;
  // Replace the observed fraction of the reference capacity with real usage.
  const fraction = saved.used / (100 * accounts.length);
  return { cost:plan.go, tokens:plan.goTokens * (1 - fraction) + saved.delta / accounts.length,
    note:"已按同期新增 " + numeric(saved.delta) + " Token 和合计消耗 " +
      saved.used.toFixed(1) + " 个百分点动态校准，未观测部分按订阅基准估算。" };
};

const tokenUnitKey = "dream-skin.token-unit";
const tokenUnits = new Map([["自动",1],["M",1e6],["B",1e9],["亿",1e8]]);
const savedUnit = localStorage.getItem(tokenUnitKey);
let tokenUnit = tokenUnits.has(savedUnit) ? savedUnit : "自动";
const tokenUnitControls = () => `<div class="ds-token-unit">
  <span>Token 单位</span><div class="ds-history-modes" role="group" aria-label="Token 显示单位">
  ${[...tokenUnits].map(([unit,scale]) => `<button type="button" data-token-unit="${unit}"
    title="${scale === 1 ? "按数量自动显示" : "1" + unit + " = " + scale.toLocaleString("en-US") + " Token"}"
    aria-pressed="${tokenUnit === unit}">${unit}</button>`).join("")}</div></div>`;
const selectTokenUnit = button => {
  const unit = button.dataset.tokenUnit;
  if (!tokenUnits.has(unit) || unit === tokenUnit) return;
  tokenUnit = unit;
  for (const option of button.parentElement.querySelectorAll("[data-token-unit]")) {
    option.setAttribute("aria-pressed", String(option === button));
  }
  renderUsage();
  try { localStorage.setItem(tokenUnitKey,unit); }
  catch { branchStatus("Token 单位已切换，本次未能保存偏好"); }
};
const formatTokens = value => {
  if (!Number.isFinite(value)) return "—";
  if (tokenUnit !== "自动") {
    const scaled = value / tokenUnits.get(tokenUnit);
    // Preserve small counts without showing zero or scientific notation.
    const places = scaled > 0 && scaled < 1 ? Math.min(9, 2 - Math.floor(Math.log10(scaled))) : 3;
    return scaled.toFixed(places).replace(/\.?0+$/, "") + tokenUnit;
  }
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return String(value);
};
const numeric = n => tokenUnit === "自动" && Number.isFinite(n)
  ? Math.round(n).toLocaleString("en-US") : formatTokens(n);

const renderHistory = (container, history) => {
  let chart = historyCharts.get(container);
  if (!chart) {
    chart = createHistoryChart(container);
    historyCharts.set(container, chart);
  }
  chart.update(history);
};

const createHistoryChart = (container) => {
  container.innerHTML = `
    <section class="ds-history" aria-label="每日 Token 用量">
      <div class="ds-history-head">
        <div><small>本地使用记录</small><h3>每日 Token 用量</h3></div>
        <div class="ds-history-modes" role="group" aria-label="选择用量时间范围">
          <button type="button" data-history-mode="week">周</button>
          <button type="button" data-history-mode="month">月</button>
          <button type="button" data-history-mode="custom">自选</button>
        </div>
      </div>
      <div class="ds-history-nav">
        <button type="button" data-history-step="-1" aria-label="上一周">‹</button>
        <strong data-history-range></strong>
        <button type="button" data-history-step="1" aria-label="下一周">›</button>
      </div>
      <div class="ds-history-custom" hidden>
        <label>开始<input type="date" data-history-start></label>
        <label>结束<input type="date" data-history-end></label>
      </div>
      <p class="ds-history-error" data-history-error role="status" hidden></p>
      <div class="ds-history-summary">
        <div><strong data-history-total>—</strong><span> Token</span></div>
        <div class="ds-history-cost" data-history-cost>API ≈ —</div>
      </div>
      <div class="ds-history-meta"><span data-history-status></span><span data-history-peak></span></div>
      <div class="ds-history-scroll" tabindex="0" aria-label="按日期排列的用量柱图，可横向滚动">
        <div class="ds-history-columns" data-history-columns></div>
      </div>
      <div class="ds-history-legend" aria-label="柱图分类">
        <span><i class="hc-input"></i>普通输入</span><span><i class="hc-cached"></i>缓存命中</span>
        <span><i class="hc-write"></i>缓存写入</span><span><i class="hc-output"></i>普通输出</span>
        <span><i class="hc-reasoning"></i>推理</span>
      </div>
      <div class="ds-history-detail" data-history-detail role="region" aria-label="当日模型用量明细" aria-live="polite"></div>
      <p class="ds-history-note">缓存命中与写入计入输入，推理计入输出。费用按标准 API 价格估算，不代表实际账单。</p>
    </section>
    <div data-history-pricing></div>`;

  const query = (selector) => container.querySelector(selector);
  const modes = [...container.querySelectorAll("[data-history-mode]")];
  const previous = query('[data-history-step="-1"]');
  const next = query('[data-history-step="1"]');
  const rangeLabel = query("[data-history-range]");
  const pricing = query("[data-history-pricing]");
  const custom = query(".ds-history-custom");
  const startInput = query("[data-history-start]");
  const endInput = query("[data-history-end]");
  const error = query("[data-history-error]");
  const totalLabel = query("[data-history-total]");
  const costLabel = query("[data-history-cost]");
  const status = query("[data-history-status]");
  const peak = query("[data-history-peak]");
  const scroll = query(".ds-history-scroll");
  const columns = query("[data-history-columns]");
  const detail = query("[data-history-detail]");
  const dayMs = 86400000;
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const fields = ["input", "cachedInput", "cacheWrite", "output", "reasoning", "total"];
  const prices = ["usd", "inputUsd", "cachedUsd", "writeUsd", "outputUsd"];

  const dateKey = (time) => {
    const date = new Date(time);
    return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  };
  const parseDay = (key) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key || "")) return null;
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return dateKey(date.getTime()) === key ? date.getTime() : null;
  };
  const today = () => {
    const date = new Date();
    return parseDay(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`);
  };
  const weekStart = (time) => time - ((new Date(time).getUTCDay() + 6) % 7) * dayMs;
  const monthStart = (time, offset = 0) => {
    const date = new Date(time);
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date.getTime();
  };
  const count = numeric;
  const money = (value) => {
    if (!Number.isFinite(value)) return "—";
    if (value > 0 && value < 0.0001) return "< $0.0001";
    return `$${value.toFixed(value < 1 ? 4 : 2)}`;
  };
  const sumRows = (rows) => {
    const result = {};
    for (const field of fields) {
      result[field] = rows.reduce((sum, row) => sum + (Number.isFinite(row[field]) ? row[field] : 0), 0);
    }
    for (const field of prices) {
      result[field] = rows.length && rows.every((row) => Number.isFinite(row[field]))
        ? rows.reduce((sum, row) => sum + row[field], 0) : null;
    }
    return result;
  };
  const parts = (row) => [
    Math.max(0, row.input - row.cachedInput - row.cacheWrite),
    row.cachedInput, row.cacheWrite, Math.max(0, row.output - row.reasoning), row.reasoning,
  ];
  const state = {
    mode: "week", anchor: today(), start: dateKey(weekStart(today())),
    end: dateKey(weekStart(today()) + 6 * dayMs), selected: null,
    data: null, days: new Map(), bars: new Map(),
  };
  startInput.value = state.start;
  endInput.value = state.end;

  const getRange = () => {
    if (state.mode === "custom") {
      const start = parseDay(startInput.value);
      const end = parseDay(endInput.value);
      if (start === null || end === null || start > end) return null;
      return [start, end];
    }
    if (state.mode === "week") {
      const start = weekStart(state.anchor);
      return [start, start + 6 * dayMs];
    }
    const start = monthStart(state.anchor);
    return [start, monthStart(start, 1) - dayMs];
  };

  const addText = (parent, tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    parent.appendChild(element);
    return element;
  };
  const renderDetail = () => {
    const entry = state.days.get(state.selected);
    detail.replaceChildren();
    if (!entry || !entry.models.length) {
      addText(detail, "p", "ds-history-empty", state.selected ? `${state.selected} 暂无用量记录` : "悬停或聚焦柱形查看当日明细");
      return;
    }
    const heading = addText(detail, "div", "ds-history-detail-head", "");
    addText(heading, "strong", "", state.selected);
    addText(heading, "span", "", `${count(entry.totals.total)} Token · API ≈ ${money(entry.totals.usd)}`);
    for (const row of entry.models) {
      const model = addText(detail, "div", "ds-history-model", "");
      const modelHead = addText(model, "div", "ds-history-model-head", "");
      const name = typeof row.model === "string" && row.model !== "unknown" ? row.model : "未识别模型";
      addText(modelHead, "strong", "", name);
      addText(modelHead, "span", "", `${count(row.total)} Token · ${money(row.usd)}`);
      const rows = [
        ["输入（含缓存）", row.input, null, false],
        ["普通输入", Math.max(0, row.input - row.cachedInput - row.cacheWrite), row.inputUsd, true],
        ["缓存命中", row.cachedInput, row.cachedUsd, true],
        ["缓存写入", row.cacheWrite, row.writeUsd, true],
        ["输出（含推理）", row.output, row.outputUsd, true],
        ["普通输出", Math.max(0, row.output - row.reasoning), null, false],
        ["其中推理", row.reasoning, null, false],
      ];
      const facts = addText(model, "div", "ds-history-facts", "");
      for (const [label, value, price, priced] of rows) {
        const fact = addText(facts, "div", "", "");
        addText(fact, "span", "", label);
        addText(fact, "b", "", `${count(value)}${priced ? ` · ${money(price)}` : ""}`);
      }
    }
  };
  const selectDay = (key) => {
    if (!state.days.has(key) || state.selected === key) return;
    state.bars.get(state.selected)?.setAttribute("aria-pressed", "false");
    state.selected = key;
    state.bars.get(key)?.setAttribute("aria-pressed", "true");
    renderDetail();
  };
  const makeBar = (key) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ds-history-day";
    button.dataset.historyDay = key;
    const bars = addText(button, "span", "ds-history-stack", "");
    for (const className of ["hc-input", "hc-cached", "hc-write", "hc-output", "hc-reasoning"]) {
      addText(bars, "span", className, "");
    }
    const date = new Date(parseDay(key));
    addText(button, "span", "ds-history-day-label", `${date.getUTCMonth() + 1}/${date.getUTCDate()}`);
    addText(button, "small", "ds-history-weekday", weekdays[date.getUTCDay()]);
    return button;
  };
  const render = (resetScroll = false) => {
    const range = getRange();
    error.hidden = Boolean(range);
    error.textContent = range ? "" : "请选择有效的起止日期，结束日期不能早于开始日期。";
    for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.historyMode === state.mode));
    custom.hidden = state.mode !== "custom";
    previous.hidden = next.hidden = state.mode === "custom";
    pricing.hidden = !range;
    if (!range) return;
    const [start, end] = range;
    rangeLabel.textContent = `${dateKey(start)}  —  ${dateKey(end)}`;
    if (state.mode !== "custom") {
      const label = state.mode === "week" ? "周" : "月";
      previous.setAttribute("aria-label", `上一${label}`);
      next.setAttribute("aria-label", `下一${label}`);
      next.disabled = state.mode === "week" ? weekStart(state.anchor) >= weekStart(today()) : monthStart(state.anchor) >= monthStart(today());
    }
    const firstKey = dateKey(start), lastKey = dateKey(end);
    const grouped = new Map();
    for (const day of state.data?.days || []) {
      if (day.day < firstKey || day.day > lastKey || parseDay(day.day) === null || !Array.isArray(day.models)) continue;
      if (!grouped.has(day.day)) grouped.set(day.day, []);
      grouped.get(day.day).push(...day.models);
    }
    const sparse = (end - start) / dayMs > 366;
    const keys = sparse ? [...grouped.keys()].sort() : [];
    if (!sparse) for (let time = start; time <= end; time += dayMs) keys.push(dateKey(time));
    state.days = new Map(keys.map((key) => {
      const models = grouped.get(key) || [];
      return [key, { models, totals: sumRows(models) }];
    }));
    const allRows = [...grouped.values()].flat();
    pricing.innerHTML = subscriptionTable(allRows);
    const totals = sumRows(allRows);
    const max = Math.max(0, ...[...state.days.values()].map((day) => parts(day.totals).reduce((a, b) => a + b, 0)));
    totalLabel.textContent = allRows.length ? count(totals.total) : "—";
    costLabel.textContent = `API ≈ ${money(totals.usd)}`;
    peak.textContent = max ? `日峰值 ${formatTokens(max)} Token` : "";
    const messages = [];
    if (state.data?.loading) messages.push("正在读取历史记录");
    if (state.data?.partial) messages.push("记录不完整，用量可能偏低");
    if (!allRows.length && !state.data?.loading) messages.push("此范围暂无记录");
    if (allRows.length && totals.usd === null) messages.push("部分模型价格未知");
    if (sparse) messages.push("长日期范围仅显示有记录的日期");
    status.textContent = messages.join(" · ");

    const keySet = new Set(keys);
    for (const [key, button] of state.bars) {
      if (!keySet.has(key)) {
        button.remove();
        state.bars.delete(key);
      }
    }
    for (let index = 0; index < keys.length; index++) {
      const key = keys[index];
      let button = state.bars.get(key);
      if (!button) {
        button = makeBar(key);
        state.bars.set(key, button);
      }
      if (columns.children[index] !== button) columns.insertBefore(button, columns.children[index] || null);
      const entry = state.days.get(key);
      const values = parts(entry.totals);
      button.dataset.empty = String(!values.some(Boolean));
      const spans = button.querySelector(".ds-history-stack").children;
      values.forEach((value, position) => { spans[position].style.height = max ? `${value / max * 100}%` : "0%"; });
      button.setAttribute("aria-label", `${key}，${count(entry.totals.total)} Token，API 估算 ${money(entry.totals.usd)}`);
    }
    if (!state.days.has(state.selected)) {
      const todayKey = dateKey(today());
      state.selected = state.days.has(todayKey) ? todayKey : ([...keys].reverse().find((key) => grouped.has(key)) || keys[0] || null);
    }
    for (const [key, button] of state.bars) button.setAttribute("aria-pressed", String(key === state.selected));
    renderDetail();
    if (resetScroll) scroll.scrollLeft = 0;
  };

  for (const button of modes) button.addEventListener("click", () => {
    if (state.mode === button.dataset.historyMode) return;
    state.mode = button.dataset.historyMode;
    render(true);
  });
  for (const button of [previous, next]) button.addEventListener("click", () => {
    const step = Number(button.dataset.historyStep);
    state.anchor = state.mode === "week" ? state.anchor + step * 7 * dayMs : monthStart(state.anchor, step);
    render(true);
  });
  for (const input of [startInput, endInput]) input.addEventListener("change", () => render(true));
  columns.addEventListener("pointerover", (event) => {
    const button = event.target.closest("[data-history-day]");
    if (button) selectDay(button.dataset.historyDay);
  });
  columns.addEventListener("focusin", (event) => {
    const button = event.target.closest("[data-history-day]");
    if (button) selectDay(button.dataset.historyDay);
  });
  columns.addEventListener("click", (event) => {
    const button = event.target.closest("[data-history-day]");
    if (button) selectDay(button.dataset.historyDay);
  });
  return { update(data) { state.data = data; render(); } };
};

const historyCss = `
  .ds-history { min-width:0; padding:14px; border:1px solid rgba(45,75,65,.12); border-radius:14px; color:#1b302b; background:rgba(245,252,247,.64); font-variant-numeric:tabular-nums; }
  .ds-history[hidden],.ds-history [hidden] { display:none !important; }
  .ds-history-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
  .ds-history-head small { display:block; color:#536f62; font-size:10px; font-weight:650; letter-spacing:.05em; }
  .ds-history-head h3 { margin:3px 0 0; font-size:16px; line-height:22px; }
  .ds-token-unit { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:13px; }
  .ds-history-modes { display:flex; flex:none; padding:3px; border-radius:12px; background:rgba(65,112,89,.1); }
  .ds-history-modes button,.ds-history-nav button { border:0; color:inherit; cursor:pointer; }
  .ds-history-modes button { min-width:43px; height:29px; padding:0 9px; border-radius:9px; background:transparent; font-size:12px; font-weight:600; }
  .ds-history-modes button[aria-pressed="true"] { color:#173e2d; background:#fff; box-shadow:0 1px 4px rgba(28,67,49,.13); }
  .ds-history button:focus-visible,.ds-history input:focus-visible,.ds-history-scroll:focus-visible { outline:2px solid #287b58; outline-offset:2px; }
  .ds-history-nav { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:12px; }
  .ds-history-nav strong { font-size:12px; text-align:center; }
  .ds-history-nav button { width:30px; height:30px; flex:none; border-radius:9px; background:rgba(61,105,82,.09); font-size:23px; line-height:1; }
  .ds-history-nav button:hover:not(:disabled) { background:rgba(61,105,82,.17); }
  .ds-history-nav button:disabled { opacity:.35; cursor:default; }
  .ds-history-custom { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
  .ds-history-custom label { display:flex; flex:1 1 150px; align-items:center; gap:6px; min-width:0; font-size:11px; color:#526b60; }
  .ds-history-custom input { min-width:0; width:100%; height:32px; padding:0 6px; border:1px solid rgba(51,92,70,.22); border-radius:8px; background:rgba(255,255,255,.68); color:#1b302b; font-size:12px; }
  .ds-history-error { margin:7px 0 0; color:#a13737; font-size:11px; }
  .ds-history-summary { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 10px; margin-top:12px; }
  .ds-history-summary strong { font-size:22px; line-height:1.2; letter-spacing:-.03em; }
  .ds-history-summary span,.ds-history-cost { font-size:12px; color:#526b60; }
  .ds-history-cost { font-weight:650; }
  .ds-history-meta { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px; min-height:20px; margin-top:5px; color:#5a7167; font-size:10px; }
  .ds-history-scroll { max-width:100%; overflow-x:auto; overflow-y:hidden; overscroll-behavior-x:contain; scrollbar-width:thin; }
  .ds-history-columns { display:flex; align-items:stretch; gap:8px; width:max-content; min-width:100%; padding:2px 4px 5px; background:repeating-linear-gradient(to top,transparent 0,transparent 31px,rgba(53,88,71,.10) 32px,transparent 33px) 0 0/100% 132px no-repeat; }
  .ds-history-day { display:flex; flex-direction:column; align-items:center; flex:0 0 50px; width:50px; padding:2px 2px 4px; border:0; border-radius:9px; color:#314d3e; background:transparent; cursor:pointer; }
  .ds-history-day:hover,.ds-history-day[aria-pressed="true"] { background:rgba(63,120,88,.1); }
  .ds-history-stack { display:flex; flex-direction:column-reverse; justify-content:flex-start; align-items:stretch; width:27px; height:126px; border-bottom:1px solid rgba(42,84,60,.22); }
  .ds-history-stack span { display:block; flex:none; min-height:0; }
  .ds-history-day[data-empty="true"] .ds-history-stack { background:linear-gradient(to top,rgba(78,116,91,.2) 0 2px,transparent 2px); }
  .ds-history-day-label { margin-top:5px; font-size:11px; font-weight:650; }
  .ds-history-weekday { margin-top:2px; color:#6a8073; font-size:10px; }
  .ds-history .hc-input { background:#477bbe; }.ds-history .hc-cached { background:#49a27c; }.ds-history .hc-write { background:#c28b35; }.ds-history .hc-output { background:#8d72b6; }.ds-history .hc-reasoning { background:#c8697c; }
  .ds-history-legend { display:flex; flex-wrap:wrap; gap:5px 11px; margin:10px 0; color:#526b60; font-size:10px; }
  .ds-history-legend span { display:inline-flex; align-items:center; gap:4px; white-space:nowrap; }
  .ds-history-legend i { display:inline-block; width:8px; height:8px; border-radius:3px; }
  .ds-history-detail { padding:10px 11px; border-radius:11px; background:rgba(255,255,255,.62); font-size:11px; }
  .ds-history-detail-head,.ds-history-model-head { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 10px; }
  .ds-history-detail-head span,.ds-history-model-head span { color:#5b7265; }
  .ds-history-model { margin-top:8px; padding-top:8px; border-top:1px solid rgba(43,84,60,.1); }
  .ds-history-model-head strong { min-width:0; overflow-wrap:anywhere; }
  .ds-history-facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr)); gap:4px 12px; margin-top:7px; }
  .ds-history-facts div { display:flex; flex-wrap:wrap; justify-content:space-between; gap:3px; }.ds-history-facts span { color:#62796d; }.ds-history-facts b { font-weight:600; }
  .ds-history-empty,.ds-history-note { margin:0; color:#60766a; font-size:11px; line-height:1.5; }
  .ds-history-note { margin-top:9px; }
`;

  const controlCss = `
    ${historyCss}
    .panel:has([data-page="usage"]:not([hidden])) { width:min(650px,calc(100vw - 28px)); }
    .history-host,.usage-detail,.pricing { min-width:0; overflow-x:auto; }
    .pricing table { width:100%; white-space:nowrap; text-align:right; margin:6px 0; font-size:11px; }
    .pricing th:first-child { text-align:left; }
    .effort-capsule[data-note]::before { content:attr(data-note); position:absolute; bottom:28px; left:50%; translate:-50% 0; white-space:nowrap; background:#fffffff5; color:#111; border-radius:9px; padding:4px 8px; font-size:11px; pointer-events:none; }
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      z-index: 2147483600;
      display: block;
      overflow: visible;
      pointer-events: none;
      color: #111;
      font-family: "Microsoft YaHei UI","Microsoft YaHei","Segoe UI",sans-serif;
    }
    *,*::before,*::after { box-sizing: border-box; }
    button,input,select,textarea { font: inherit; color: inherit; }
    .launcher,.usage-meter,.panel,.panel * {
      -webkit-app-region: no-drag !important;
      app-region: no-drag !important;
    }
    .launcher,.usage-meter,.panel { pointer-events: auto; }
    .task-island {
      position:fixed; left:50%; top:6px; translate:-50% 0; z-index:721;
      width:min(500px,98vw); height:25px; border-radius:20px; overflow:hidden;
      background:rgb(225 246 236 / .52); color:#142d29; pointer-events:auto;
      backdrop-filter:var(--dream-filter-sidebar,blur(26px) saturate(1.24));
      box-shadow:0 2px 9px #142e2226,inset 0 1px #fff7;
      font:600 12px/1.35 "Segoe UI","Microsoft YaHei UI",sans-serif;
      -webkit-app-region:no-drag; app-region:no-drag; --signal:#00865d;
    }
    .island-trigger {
      display:flex; align-items:center; justify-content:center; gap:6px;
      width:100%; height:100%; padding:0 10px; border:none; background:none;
      cursor:pointer; white-space:nowrap;
    }
    .island-counts { display:flex; gap:4px; flex:none; }
    .island-quotas { display:flex; gap:4px; min-width:0; flex:none; }
    .island-quotas [data-island-quota] {
      height:19px; display:flex; align-items:center; padding:0 6px; border-radius:10px;
      font:700 10px/1 "Segoe UI","Microsoft YaHei UI",sans-serif; font-variant-numeric:tabular-nums;
      border:1px solid #2c7a5a55; background:#ffffff80; color:#165b46; white-space:nowrap;
    }
    .island-quotas [data-island-quota="chatgpt"][data-state="exhausted"] { color:#a60d35; border-color:#f1496066; background:#fff1f3cc; }
    .island-quotas [data-island-quota="opencode"][data-state="partial"] { color:#8a4600; border-color:#f38b1266; }
    .island-quotas [data-island-quota][data-state="unavailable"] { opacity:.65; }
    .task-island[data-expanded] .island-quotas { display:none; }
    .island-counts span {
      height:20px; display:flex; align-items:center; gap:2px; padding:0 4px; border-radius:10px;
      font:700 11px/1 "Segoe UI",sans-serif; font-variant-numeric:tabular-nums;
      border:1.6px solid var(--ring); background:#fff9; box-shadow:0 0 4px color-mix(in srgb,var(--ring) 28%,transparent);
    }
    .island-counts span::before { content:attr(title); font-weight:600; }
    [data-count="running"] { --ring:#397df6; color:#1447ae; }
    [data-count="done"] { --ring:#00a46b; color:#006641; }
    [data-count="input"] { --ring:#f38b12; color:#8a4600; }
    [data-count="failed"] { --ring:#f14960; color:#a60d35; }
    .task-island[data-expanded] .island-counts,
    .task-island:not([data-expanded]) :is(.island-label,.island-signal) { display:none; }
    [data-dot-sent] { --ring:#8c62d5; color:#593195; font:600 11px/1.3 "Segoe UI",sans-serif; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .island-counts [data-dot-sent]::before,.usage-meter [data-dot-sent]::before {
      content:""; display:inline-block; width:6px; height:6px; border-radius:50%; background:var(--ring); margin-right:3px;
    }
    .usage-meter:not([hidden]) { display:flex; align-items:center; gap:7px; }
    .usage-meter [data-dot-sent],.island-board header [data-dot-sent],.island-board header [data-dot-toggle] {
      cursor:pointer; padding:3px 6px; border:none; border-radius:10px; background:#ffffff65; font-size:11px;
    }
    .island-board header { flex-wrap:wrap; gap:5px; }
    .island-board header [data-auto-authorize] { padding:5px 10px; font:600 12px system-ui; }
    .island-board header [data-auto-authorize][aria-pressed=true] { background:#cbf5e2; color:#075940; }
    .dot-list button { display:grid; width:100%; text-align:left; gap:6px; padding:14px; min-height:100px; margin-bottom:9px; }
    .dot-list time { color:#593195; font:600 12px system-ui; }
    @media screen and (forced-colors:none) {
      .task-island[data-open] .dot-list span, .task-island[data-kind="dot"] .island-title {
        background-image:linear-gradient(90deg,var(--nahida-ink,#ce1748,#008044,#174de1,#8621d2),var(--nahida-start,#ce1748));
        background-size:240px 100%; background-clip:text; -webkit-text-fill-color:transparent;
        text-shadow:0 0 2px var(--nahida-halo);
      }
    }
    @media (prefers-reduced-motion:no-preference) and (forced-colors:none) {
      .task-island[data-open] .dot-list span { animation:effort-ink-flow 3s steps(90) infinite; }
    }
    .dot-list span { font:14px/1.55 system-ui; overflow-wrap:anywhere; white-space:pre-wrap; display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; }
    @media (max-width:900px) { .usage-meter:not([hidden]) { display:none; } }
    @media (max-width:520px) { .task-island { width:98vw; } .island-quotas [data-island-quota] { padding:0 4px; font-size:9px; } }
    @media (max-width:540px) { .island-counts span { padding:0 2px; font-size:10px; } }
    .task-island[data-open] {
      width:min(1240px,96vw); height:min(600px,78dvh); left:50% !important; top:40px !important;
      border-radius:20px; box-shadow:0 16px 52px #09272038,inset 0 1px #fff9;
    }
    .task-island[data-open] .island-trigger { display:none; }
    .island-board {
      width:min(1240px,96vw); height:min(600px,78dvh); overflow:auto; padding:16px 20px 22px;
      position:absolute; top:0; left:50%; translate:-50% 0;
    }
    .island-board[inert] { visibility:hidden; }
    .island-board header { display:flex; align-items:center; justify-content:space-between; font-size:16px; font-weight:650; }
    .island-board button { cursor:pointer; border:0; border-radius:14px; background:#ffffff74; }
    .island-board header .island-close { width:28px; height:28px; font-size:19px; }
    .island-board h3,.island-board p,.island-board [role=status] { margin:12px 2px 7px; font-size:12px; }
    .island-board [role=status]:empty { display:none; }
    .island-columns { display:grid; grid-template-columns:repeat(4,minmax(150px,1fr)) minmax(180px,.9fr) minmax(200px,1.15fr); gap:10px; }
    .island-groups { display:contents; }
    .quota-column { min-width:0; }
    .quota-column h3 { color:#096753; }
    .quota-list { display:grid; gap:9px; }
    .island-board .quota-row { display:grid; gap:5px; padding:13px; border-radius:14px; background:#ffffff74; }
    .island-board .quota-row span { font-size:12px; color:#435b54; }
    .island-board .quota-row b { font-size:17px; color:#0d5a46; font-variant-numeric:tabular-nums; }
    .island-board .quota-row small { font-size:11px; line-height:1.45; color:#435b54; overflow-wrap:anywhere; }
    .dot-column { min-width:0; }
    .dot-column h3 { color:#593195; }
    .island-group { min-width:0; }
    .island-grid { display:grid; gap:9px; }
    .island-grid button { display:grid; grid-template-columns:minmax(0,1fr); gap:6px; padding:14px; min-height:100px; align-content:center; text-align:left; }
    .island-grid strong,.island-grid small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .island-grid strong { font-size:15px; white-space:normal; overflow-wrap:anywhere; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; }
    .island-grid small { grid-column:1/-1; color:#435b54; font-size:12px; }
    .island-grid small:empty { display:none; }
    .island-grid span { font-size:12px; color:#096753; }
    .island-grid [data-kind="running"] span { color:#2354ab; }
    .island-grid :is([data-kind="input"],[data-kind="approval"]) span { color:#a65300; }
    .island-grid [data-kind="failed"] span { color:#b01442; }
    .island-board button:hover { background:#ffffffe0; }
    .task-island[data-kind="failed"] { --signal:#b01442; }
    .task-island:is([data-kind="input"],[data-kind="approval"]) { --signal:#a43b00; }
    .island-signal { flex:none; width:7px; height:7px; background:var(--signal); box-shadow:0 0 8px var(--signal); border-radius:50%; }
    .island-title { display:none; overflow:hidden; text-overflow:ellipsis; font-weight:400; }
    .task-island[data-expanded]:not([data-open]) { width:min(318px,92vw); height:35px; top:var(--island-expanded-top, 1px) !important; left:50% !important; }
    .task-island[data-expanded] .island-label { color:var(--signal); }
    .task-island[data-expanded] .island-title { display:block; }
    @media (prefers-reduced-motion:no-preference) {
      .task-island[data-open] .island-board { animation:island-enter .24s .12s ease-out both; }
      .task-island { transition:width .42s cubic-bezier(.2,.85,.24,1.08),height .42s cubic-bezier(.2,.85,.24,1.08),top .32s ease,left .36s ease,border-radius .34s ease; }
      .task-island[data-expanded] .island-title { animation:island-enter .28s ease-out both; }
      @keyframes island-enter { from { opacity:0; transform:translateY(5px); } }
    }
    .launcher { position:fixed; top:7px; right:132px; z-index:720; height:28px; padding:0 10px 0 5px; border:0; border-radius:10px; display:flex; align-items:center; gap:6px; background:transparent; -webkit-backdrop-filter:blur(26px) saturate(1.24); backdrop-filter:blur(26px) saturate(1.24); box-shadow:none; cursor:pointer; touch-action:manipulation; user-select:none; }
    .launcher:hover { background:rgba(255,255,255,.28); }
    .launcher-mark { width:20px; height:20px; display:grid; place-items:center; overflow:hidden; border-radius:7px; color:#17351c; background:transparent; font-size:12px; font-weight:700; }
    .launcher-mark img { display:block; width:100%; height:100%; object-fit:cover; }
    .turn-meter { position:fixed; transform:translate(-50%,-50%); pointer-events:auto;
      color:var(--ds-text, var(--color-text-secondary, currentColor)); font:500 11px/18px system-ui,sans-serif;
      font-variant-numeric:tabular-nums; white-space:pre; overflow:hidden; text-overflow:ellipsis;
      cursor:help; user-select:none; z-index:718; }
    .effort-capsule { position:fixed; transform:translate(-50%,-50%); z-index:718; height:22px; padding:1px;
      display:flex; align-items:stretch; border-radius:999px; pointer-events:auto;
      background:rgba(255,255,255,.34); box-shadow:inset 0 1px rgba(255,255,255,.72),0 2px 9px rgba(9,39,32,.14);
      -webkit-backdrop-filter:blur(14px) saturate(1.25); backdrop-filter:blur(14px) saturate(1.25);
      cursor:pointer; user-select:none; touch-action:none; }
    .effort-capsule[hidden] { display:none; }
    .effort-capsule[data-shell="dark"] {
      background:rgba(255,255,255,.75); box-shadow:inset 0 1px rgba(255,255,255,.2),0 2px 10px rgba(0,0,0,.24); }
    .effort-label { position:relative; z-index:2; flex:1 1 0; min-width:0; display:grid; place-items:center;
      font:600 1em/1 system-ui,sans-serif; letter-spacing:.02em; white-space:nowrap;
      color:#000; }
    .effort-capsule[data-shell="dark"] .effort-label { color:#000; }
    .effort-label[data-active] { color:transparent; font-weight:700;
      background-image:linear-gradient(90deg,#18b58b,#39c8ef,#8067ff,#f05baf,#ffab45,#83d445,#18b58b);
      background-size:240px 100%; background-clip:text; -webkit-background-clip:text;
      -webkit-text-fill-color:transparent; animation:effort-ink-flow 3.2s linear infinite; }
    .effort-thumb { position:absolute; left:1px; top:1px; bottom:1px; z-index:1; border-radius:999px;
      overflow:visible; pointer-events:none; will-change:transform;
      transition:transform .46s linear(0,.23 8%,.67 18%,.96 29%,1.055 41%,1.023 57%,.992 73%,1),width .22s ease; }
    .effort-capsule[data-dragging="true"] .effort-thumb { transition:none; }
    .effort-thumb-ring { position:absolute; inset:0; display:block; width:100%; height:100%;
      overflow:visible; }
    @keyframes effort-ink-flow { to { background-position:-240px 50%; } }
    @media (prefers-reduced-motion: reduce) { .effort-label[data-active] { animation:none; } }
    .usage-meter { position:fixed; top:7px; right:266px; z-index:719; width:max-content; height:28px; padding:3px 8px; border:0; border-radius:10px; color:#111; background:transparent; -webkit-backdrop-filter:blur(26px) saturate(1.24); backdrop-filter:blur(26px) saturate(1.24); box-shadow:none; cursor:pointer; }
    .usage-compact button,.usage-tabs button { border:0; border-radius:8px; background:transparent; font-size:11px; font-weight:600; cursor:pointer; padding:4px 6px; white-space:nowrap; }
    .usage-compact button:hover,.usage-tabs button[aria-pressed="true"],.usage-window[data-usage]:hover { background:rgba(255,255,255,.46); }
    .panel:has([data-page="usage"]:not([hidden]) .thread-grid) { width:min(960px,calc(100vw - 28px)); }
    .thread-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,258px),1fr)); gap:10px; }
    .thread-card { --tone:#697380; display:grid; gap:5px; min-width:0; background:rgba(255,255,255,.6); border:1px solid rgba(255,255,255,.45); }
    .thread-card[data-level="1"] { --tone:#ccf3df; }
    .thread-card[data-level="2"] { --tone:#8be0be; }
    .thread-card[data-level="3"] { --tone:#4fbac2; }
    .thread-card[data-level="4"] { --tone:#176d9b; }
    .thread-card[data-level="5"] { --tone:#424994; }
    .thread-card[data-level="6"] { --tone:#462670; }
    .thread-card[data-level="7"] { --tone:#301648; }
    .thread-card[data-level="8"] { --tone:#1f102f; }
    .thread-heading,.counters { display:flex; justify-content:space-between; align-items:center; gap:6px; }
    .thread-heading strong { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .thread-heading small { flex:none; }
    .model-line { display:flex; align-items:center; gap:7px; min-width:0; }
    .thread-card .model { color:#344655; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .thread-card .usage-track i,.level { background:var(--tone); }
    .level { color:white; font-weight:650; padding:1px 9px; font-size:11px; border-radius:12px; flex:none; }
    .thread-card:is([data-level="1"],[data-level="2"],[data-level="3"]) .level { color:#0d3137; }
    .counters { display:grid; grid-template-columns:1fr 1fr; gap:1px 5px; font-size:11px; }
    .usage-tabs { display:flex; gap:6px; }
    .usage-tabs button { font-size:12px; padding:6px 10px; }
    .usage-item,.oc-row { background:rgba(255,255,255,.3); border-radius:12px; padding:10px 12px; font-size:12px; line-height:1.7; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
    .oc-row { display:flex; gap:6px; justify-content:space-between; flex-wrap:wrap; }
    .basis { font-size:11px; line-height:1.6; opacity:.76; }
    .usage-compact { display:flex; align-items:center; gap:7px; height:100%; }
    .usage-window { display:grid; grid-template-columns:28px 1fr 36px; align-items:center; gap:7px; min-height:29px; font-size:12px; }
    .usage-window.compact { grid-template-columns:22px 48px 28px; gap:4px; min-height:18px; font-size:10px; }
    .usage-window span { font-weight:650; }
    .usage-window b { text-align:right; font-variant-numeric:tabular-nums; }
    .usage-track { height:5px; overflow:hidden; border-radius:99px; background:rgba(17,17,17,.12); }
    .usage-track i { display:block; height:100%; border-radius:inherit; background:linear-gradient(90deg,#47b95c,#a4db58); }
    .usage-token-compact { margin-left:auto; padding-left:7px; border-left:1px solid rgba(17,17,17,.16); font-size:10px; font-weight:650; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .usage-unavailable { color:rgba(17,17,17,.62); font-size:11px; white-space:nowrap; }
    .panel { position:fixed; z-index:1600; top:45px; right:14px; bottom:14px; width:min(430px,calc(100vw - 28px)); min-width:0; max-width:calc(100vw - 28px); overflow:hidden; border:1px solid rgba(255,255,255,.5); border-radius:24px; color:#111; background:rgba(255,255,255,.08); -webkit-backdrop-filter:blur(34px) saturate(1.48); backdrop-filter:blur(34px) saturate(1.48); box-shadow:inset 0 1px rgba(255,255,255,.72),0 22px 70px rgba(22,45,31,.2); transform-origin:top right; animation:panel-in .2s cubic-bezier(.2,.8,.2,1); }
    @keyframes panel-in { from { opacity:0; transform:translateY(-5px) scale(.985); } }
    @media (prefers-reduced-motion:no-preference) {
      .panel { transition: width 220ms cubic-bezier(.2,.75,.25,1); }
    }
    .panel>header { height:54px; padding:14px 16px 12px 20px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid rgba(17,17,17,.1); background:rgba(255,255,255,.12); }
    .panel>header strong { font-size:17px; font-weight:700; }
    .panel>header button { width:32px; height:32px; border:0; border-radius:10px; background:transparent; font-size:24px; cursor:pointer; }
    .panel>header button:hover { background:rgba(17,17,17,.08); }
    nav { height:46px; padding:6px 10px; display:flex; gap:3px; border-bottom:1px solid rgba(17,17,17,.08); }
    nav button { flex:1; border:0; border-radius:10px; background:transparent; font-size:12px; cursor:pointer; }
    nav button[aria-selected="true"] { background:rgba(255,255,255,.36); box-shadow:inset 0 1px rgba(255,255,255,.62); font-weight:650; }
    main { position:absolute; inset:100px 0 45px; min-width:0; max-width:100%; overflow-x:hidden; overflow-y:auto; padding:16px 18px 28px; scrollbar-width:thin; }
    article { display:grid; width:100%; min-width:0; max-width:100%; gap:14px; overflow-x:hidden; }
    article[hidden] { display:none !important; }
    .section-title { display:flex; min-width:0; max-width:100%; align-items:baseline; justify-content:space-between; gap:12px; }
    .section-title>* { min-width:0; max-width:100%; }
    .section-title span { font-size:13px; font-weight:700; }
    .section-title b { color:rgba(17,17,17,.58); font-size:11px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    label { display:grid; gap:6px; color:rgba(17,17,17,.72); font-size:11px; }
    select,input[type="color"] { width:100%; min-width:0; max-width:100%; height:34px; border:1px solid rgba(17,17,17,.12); border-radius:10px; background:rgba(255,255,255,.26); padding:0 10px; outline:none; text-overflow:ellipsis; }
    select:focus,input:focus { border-color:rgba(61,151,78,.52); box-shadow:0 0 0 3px rgba(83,180,102,.12); }
    input[type="color"] { padding:4px; }
    .button-row,.split { display:flex; min-width:0; max-width:100%; gap:10px; align-items:center; }
    .button-row>* { min-width:0; max-width:100%; flex:1; }
    .split>* { min-width:0; max-width:100%; flex:1; }
    .button-row button,.file-button,footer button,.type-row>button { min-height:35px; border:1px solid rgba(17,17,17,.1); border-radius:11px; background:rgba(255,255,255,.26); display:grid; place-items:center; padding:0 10px; cursor:pointer; font-size:12px; }
    .button-row button:hover,.file-button:hover,footer button:hover,.type-row>button:hover { background:rgba(255,255,255,.44); }
    .file-button input { display:none; }
    .range-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
    .check { min-height:34px; display:flex; align-items:center; gap:8px; padding:7px 9px; border-radius:10px; background:rgba(255,255,255,.16); color:#111; cursor:pointer; }
    .check input { accent-color:#56b865; }
    .settings-grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
    .settings-grid label { min-width:0; }
    .settings-grid label>span { font-weight:650; color:#111; }
    input[type="text"],textarea { width:100%; min-width:0; max-width:100%; border:1px solid rgba(17,17,17,.12); border-radius:10px; background:rgba(255,255,255,.26); padding:8px 10px; outline:none; }
    input[type="text"] { height:34px; }
    textarea { min-height:76px; resize:vertical; line-height:1.5; }
    input[type="text"]:focus,textarea:focus { border-color:rgba(61,151,78,.52); box-shadow:0 0 0 3px rgba(83,180,102,.12); }
    .capability-note { color:rgba(17,17,17,.64); font-size:11px; line-height:1.55; }
    .capability-settings { display:grid; gap:7px; }
    .capability-setting-row { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:9px; padding:8px 9px; border-radius:11px; background:rgba(255,255,255,.16); }
    .capability-setting-row input { accent-color:#56b865; }
    .capability-setting-row span { display:grid; min-width:0; gap:2px; }
    .capability-setting-row b { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12px; }
    .capability-setting-row small { color:rgba(17,17,17,.55); font-size:10px; }
    .capability-setting-row button,.capability-editor>button { min-height:28px; border:1px solid rgba(17,17,17,.1); border-radius:9px; background:rgba(255,255,255,.3); padding:0 9px; cursor:pointer; font-size:11px; }
    .capability-setting-row button:hover,.capability-editor>button:hover { background:rgba(255,255,255,.5); }
    .capability-editor { display:grid; gap:9px; padding:12px; border-radius:14px; background:rgba(255,255,255,.14); }
    .capability-editor strong { font-size:12px; }
    .capability-editor small { min-height:15px; color:rgba(17,17,17,.62); font-size:10px; }
    .type-grid { display:block; }
    .type-row { display:grid; grid-template-columns:58px 1fr 54px 44px; align-items:center; gap:7px; min-height:48px; border-bottom:1px solid rgba(17,17,17,.08); }
    .type-row b { font-size:11px; }
    .type-row select { min-width:0; }
    .color-field { display:flex; align-items:center; gap:4px; }
    .color-field input { width:28px; height:28px; padding:3px; }
    .color-field span { font-size:10px; }
    .type-row>button { min-height:28px; padding:0 5px; font-size:10px; }
    .usage-detail { display:grid; gap:8px; padding:12px; border-radius:14px; background:rgba(255,255,255,.18); }
    .token-summary { display:grid; grid-template-columns:1fr auto; gap:4px; padding-top:7px; border-top:1px solid rgba(17,17,17,.1); font-size:12px; }
    .token-summary small { grid-column:1/-1; color:rgba(17,17,17,.58); }
    footer { position:absolute; inset:auto 0 0; min-height:45px; padding:7px 14px 7px 20px; display:flex; align-items:center; justify-content:space-between; gap:10px; border-top:1px solid rgba(17,17,17,.08); background:rgba(255,255,255,.12); color:rgba(17,17,17,.5); font-size:10px; }
    footer [data-control-status] { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .footer-actions { display:flex; flex:0 0 auto; gap:7px; }
    footer button { min-height:28px; }
    footer button.danger { border-color:rgba(183,39,39,.28); background:rgba(255,226,226,.48); color:#7f1717; font-weight:650; }
    footer button.danger:hover { background:rgba(255,210,210,.68); }
    footer button:disabled { cursor:wait; opacity:.62; }
    @media (max-width:1070px) { .usage-token-compact { display:none; } .usage-window.compact { grid-template-columns:18px 26px 25px; } }
    @media (max-width:900px) { .usage-meter { display:none; } .launcher { right:118px; } }
    @media (prefers-reduced-motion:reduce) { .panel { animation:none; } }
  `;

  let tabFade;
  const showTab = (name) => {
    const content = panel.querySelector("main");
    const pages = content.querySelectorAll("[data-page]");
    if (shadow.querySelector('[data-tab][aria-selected="true"]')?.dataset.tab === name) return;
    for (const button of shadow.querySelectorAll("[data-tab]")) {
      button.setAttribute("aria-selected", button.dataset.tab === name ? "true" : "false");
    }
    const swap = () => {
      for (const page of pages) page.hidden = page.dataset.page !== name;
      content.scrollTop = 0;
      if (name === "usage") renderUsage();
    };
    const opacity = getComputedStyle(content).opacity;
    tabFade?.cancel();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
    tabFade = content.animate([{ opacity }, { opacity: 0 }], { duration: 90, easing: "ease-in" });
    tabFade.onfinish = event => {
      if (event.target !== tabFade) return;
      swap();
      tabFade = content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });
    };
  };
  const setPanelOpen = (open) => {
    panelOpen = Boolean(open);
    if (panel) panel.hidden = !panelOpen;
    if (panelOpen) refreshHandoffSize(usageSnapshot?.turn);
    else if (usageSnapshot?.turn?.id === threadId()) considerLongChat(threadId(), usageSnapshot?.turn);
    host?.setAttribute("data-open", panelOpen ? "true" : "false");
  };

  const installImportedFont = async () => {
    const record = await dbGet("font").catch(() => null);
    if (!record?.blob) return false;
    if (importedFontUrl) URL.revokeObjectURL(importedFontUrl);
    importedFontUrl = URL.createObjectURL(record.blob);
    const face = new FontFace("DreamSkin Imported", `url("${importedFontUrl}")`);
    await face.load();
    document.fonts.add(face);
    return true;
  };

  const onShadowClick = async (event) => {
    const button = event.target.closest("button,[data-tab],.usage-meter");
    if (!button) return;
    if (button.classList.contains("launcher")) return setPanelOpen(!panelOpen);
    if (button.hasAttribute("data-token-unit")) return selectTokenUnit(button);
    const usageTarget = event.target.closest("[data-usage]");
    if (usageTarget) {
      usageView = usageTarget.dataset.usage;
      setPanelOpen(true);
      showTab("usage");
      renderUsage();
      panel.querySelector("main").scrollTop = 0;
      return;
    }
    if (button.classList.contains("usage-meter")) {
      setPanelOpen(true);
      return showTab("usage");
    }
    if (button.dataset.tab) return showTab(button.dataset.tab);
    const action = button.dataset.action;
    if (action === "close") return setPanelOpen(false);
    if (action === "capability-add") {
      const labelInput = panel.querySelector("[data-capability-label]");
      const promptInput = panel.querySelector("[data-capability-prompt]");
      const editStatus = panel.querySelector("[data-capability-edit-status]");
      const label = String(labelInput?.value || "").trim();
      const prompt = String(promptInput?.value || "").trim();
      const say = (message) => { if (editStatus) editStatus.textContent = message; };
      if (!label || !prompt) return say("请填写卡片名称和发送内容");
      if (label.length > CAPABILITY_LIMITS.label || prompt.length > CAPABILITY_LIMITS.prompt) {
        return say("卡片名称或发送内容超过长度限制");
      }
      if (settings.customCapabilities.length >= CAPABILITY_LIMITS.custom) {
        return say(`最多添加 ${CAPABILITY_LIMITS.custom} 张自定义卡片`);
      }
      if (enabledCapabilityCards().length >= CAPABILITY_LIMITS.active) {
        return say(`最多启用 ${CAPABILITY_LIMITS.active} 张卡片`);
      }
      let id;
      do {
        id = "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      } while (allCapabilityCards().some((card) => card.id === id));
      settings.customCapabilities.push({ id, label, prompt });
      settings.capabilityIds.push(id);
      persist();
      if (labelInput) labelInput.value = "";
      if (promptInput) promptInput.value = "";
      renderCapabilitySettings();
      reconcileCapabilityCards(true);
      say(`已添加「${label}」`);
      return;
    }
    if (action === "capability-delete") {
      const id = button.dataset.capabilityDelete;
      if (!settings.customCapabilities.some((card) => card.id === id)) return;
      settings.customCapabilities = settings.customCapabilities.filter((card) => card.id !== id);
      settings.capabilityIds = settings.capabilityIds.filter((candidate) => candidate !== id);
      persist();
      renderCapabilitySettings();
      reconcileCapabilityCards(true);
      const editStatus = panel.querySelector("[data-capability-edit-status]");
      if (editStatus) editStatus.textContent = "已删除自定义卡片";
      return;
    }
    if (action === "pause-skin") {
      const status = shadow.querySelector("[data-control-status]");
      const bindingName = runtime.control?.pauseBinding;
      if (!bindingName || typeof globalThis[bindingName] !== "function") {
        if (status) status.textContent = "控制通道不可用，请使用系统托盘或菜单栏紧急取消";
        return;
      }
      button.disabled = true;
      if (status) status.textContent = "正在取消皮肤，无需重启…";
      try {
        globalThis[bindingName]();
      } catch {
        button.disabled = false;
        if (status) status.textContent = "取消失败，请使用系统托盘或菜单栏紧急取消";
      }
    } else if (action === "wallpaper-default") {
      settings.customized = true;
      settings.wallpaper = structuredClone(defaultSettings.wallpaper);
      persist();
      applyRangeSettings();
      await configureMediaNode();
    } else if (action === "font-yahei") {
      settings.customized = true;
      for (const range of FONT_RANGES) settings.fonts[range] = '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
      persist();
      applyRangeSettings();
      for (const select of shadow.querySelectorAll("[data-font-range]")) select.value = settings.fonts[select.dataset.fontRange];
    } else if (action === "reset") {
      settings = structuredClone(defaultSettings);
      persist();
      applyRangeSettings();
      await configureMediaNode();
      renderCapabilitySettings();
      reconcileCapabilityCards(true);
      setPanelOpen(false);
    } else if (button.dataset.colorReset) {
      settings.customized = true;
      const range = button.dataset.colorReset;
      settings.colors[range] = "inherit";
      persist();
      applyRangeSettings();
    }
  };

  const onShadowChange = async (event) => {
    const input = event.target;
    if (input.dataset.input === "wallpaper-file" && input.files?.[0]) {
      const file = input.files[0];
      if (!(file.type.startsWith("image/") || file.type.startsWith("video/")) || file.size > 2 * 1024 * 1024 * 1024) return;
      await dbPut("wallpaper", { blob: file, name: file.name, type: file.type });
      settings.customized = true;
      settings.wallpaper = {
        source: "imported", id: null, name: file.name,
        fit: "smart", clarity: 100, fitModeVersion: 1,
      };
      persist();
      applyRangeSettings();
      await configureMediaNode();
      input.value = "";
      return;
    }
    if (input.dataset.input === "font-file" && input.files?.[0]) {
      const file = input.files[0];
      if (file.size < 1 || file.size > 64 * 1024 * 1024) return;
      await dbPut("font", { blob: file, name: file.name, type: file.type });
      if (await installImportedFont()) {
        settings.customized = true;
        for (const range of FONT_RANGES) settings.fonts[range] = '"DreamSkin Imported"';
        persist();
        applyRangeSettings();
      }
      input.value = "";
      return;
    }
    if (input.dataset.setting === "wallpaper-engine" && input.value) {
      const item = runtime.wallpaperEngine?.catalog?.find((candidate) => candidate.id === input.value);
      if (!item || item.usable === false) {
        input.value = "";
        return;
      }
      settings.customized = true;
      settings.wallpaper = {
        source: "wallpaper-engine", id: item.id, name: item.title,
        fit: "smart", clarity: 100, fitModeVersion: 1,
      };
      persist();
      applyRangeSettings();
      await configureMediaNode();
      return;
    }
    if (input.dataset.wallpaperSetting) {
      settings.customized = true;
      const key = input.dataset.wallpaperSetting;
      settings.wallpaper[key] = key === "clarity" ? Number(input.value) : input.value;
      settings.wallpaper.fitModeVersion = 1;
      persist();
      applyRangeSettings();
      await configureMediaNode();
      return;
    }
    if (input.hasAttribute("data-auth-enabled")) {
      if (input.checked !== authEnabled) islandBoard.querySelector("[data-auto-authorize]").click();
      return;
    }
    if (input.dataset.setting) {
      const key = input.dataset.setting;
      settings[key] = input.type === "checkbox" ? input.checked : input.value;
      if (key === "authTextMatch" || key === "authKeywords") {
        persist();
        if (authEnabled) checkAuthorization();
        return;
      }
      if (key === "longChatHandoff" || key === "handoffMessages") {
        persist();
        return;
      }
      if (key === "capabilityAutoSend") {
        persist();
        reconcileCapabilityCards(true);
        return;
      }
      settings.customized = true;
      if (key === "autoAccent") {
        const color = shadow.querySelector('[data-setting="customAccent"]');
        if (color) color.disabled = settings.autoAccent;
        if (settings.autoAccent) await configureMediaNode();
      }
      persist();
      applyRangeSettings();
      return;
    }
    if (input.dataset.capabilityEnabled) {
      const id = input.dataset.capabilityEnabled;
      if (!allCapabilityCards().some((card) => card.id === id)) return;
      if (input.checked && !settings.capabilityIds.includes(id) &&
          settings.capabilityIds.length >= CAPABILITY_LIMITS.active) {
        input.checked = false;
        const editStatus = panel.querySelector("[data-capability-edit-status]");
        if (editStatus) editStatus.textContent = `最多启用 ${CAPABILITY_LIMITS.active} 张卡片`;
        return;
      }
      settings.capabilityIds = input.checked
        ? [...new Set([...settings.capabilityIds, id])]
        : settings.capabilityIds.filter((candidate) => candidate !== id);
      persist();
      renderCapabilitySettings();
      reconcileCapabilityCards(true);
      return;
    }
    if (input.dataset.wallpaperRange) {
      settings.customized = true;
      settings.wallpaperRanges[input.dataset.wallpaperRange] = input.checked;
      persist();
      applyRangeSettings();
      return;
    }
    if (input.dataset.effectRange) {
      settings.customized = true;
      settings.effects[input.dataset.effectRange] = input.value;
      persist();
      applyRangeSettings();
      return;
    }
    if (input.dataset.fontRange) {
      settings.customized = true;
      const range = input.dataset.fontRange;
      if (input.value === "__imported__") {
        if (await installImportedFont()) settings.fonts[range] = '"DreamSkin Imported"';
      } else settings.fonts[range] = input.value;
      persist();
      applyRangeSettings();
      return;
    }
    if (input.dataset.colorRange) {
      settings.customized = true;
      settings.colors[input.dataset.colorRange] = input.value;
      persist();
      applyRangeSettings();
      return;
    }
    if (input.dataset.performance) {
      settings.customized = true;
      const key = input.dataset.performance;
      settings.performance[key] = input.type === "checkbox" ? input.checked
        : key === "effectResolution" ? Number(input.value) : input.value;
      persist();
      applyRangeSettings();
    }
  };

  const glassSelector = [
    '[data-ds-part="composer"]',
    '[data-dream-capability-card]', '[data-ds-part="tool-card"]',
    '[class*="rounded-xl"][class*="border"]', '[class*="rounded-2xl"][class*="border"]',
  ].join(",");
  let pointerSample;
  const resetActiveGlass = () => {
    if (!activeGlass) return;
    activeGlass.removeAttribute("data-dream-glass-active");
    for (const key of ["tilt-x", "tilt-y", "shift-x", "shift-y"]) {
      activeGlass.style.removeProperty("--dream-" + key);
    }
    activeGlass = null;
  };
  const clearPointer = () => {
    if (pointerFrame) cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    pointerSample = null;
    resetActiveGlass();
  };
  const paintPointer = () => {
    pointerFrame = 0;
    const { target, clientX, clientY } = pointerSample;
    pointerSample = null;
    const candidate = target?.closest?.('[data-ds-part="composer"]') || target?.closest?.(glassSelector);
    if (!candidate || host?.contains(candidate) || candidate.closest(
      '[data-user-message-bubble],[data-markdown-text-style],[role="menu"],[data-radix-popper-content-wrapper]'
    )) return resetActiveGlass();
    if (candidate.closest?.('[role="dialog"],[role="alertdialog"],[aria-modal="true"]')) {
      return resetActiveGlass();
    }
    const rect = candidate.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 34 || rect.width > innerWidth * .82 || rect.height > innerHeight * .72) {
      return resetActiveGlass();
    }
    if (candidate !== activeGlass) {
      resetActiveGlass();
      activeGlass = candidate;
      activeGlass.setAttribute("data-dream-glass-active", "");
    }
    const x = clamp((clientX - rect.left) / rect.width, 0, 1) * 2 - 1;
    const y = clamp((clientY - rect.top) / rect.height, 0, 1) * 2 - 1;
    candidate.style.setProperty("--dream-tilt-x", `${(-4 * y).toFixed(2)}deg`);
    candidate.style.setProperty("--dream-tilt-y", `${(5 * x).toFixed(2)}deg`);
    candidate.style.setProperty("--dream-shift-x", `${(8 * x).toFixed(2)}px`);
    candidate.style.setProperty("--dream-shift-y", `${(5 * y).toFixed(2)}px`);
  };
  const updateGlassPointer = (event) => {
    if (!settings.glassMotion || event.pointerType === "touch" ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return clearPointer();
    pointerSample = event;
    if (!pointerFrame) pointerFrame = requestAnimationFrame(paintPointer);
  };

  const onPointerMove = (event) => {
    updateGlassPointer(event);
    if (!settings.ripples || event.pointerType === "touch") return;
    const current = performance.now();
    if (current - lastRippleAt < 52) return;
    lastRippleAt = current;
    const point = mediaPoint(event.clientX, event.clientY);
    ripples.push({
      x: point.x, y: point.y, scale: point.scale,
      life: 0, duration: 70, start: 3 * point.scale, max: 74 * point.scale,
    });
    if (ripples.length > 20) ripples.shift();
    ensureAnimation();
  };

  const dragOverlaySelector = ".fixed.inset-0.cursor-grabbing[aria-hidden='true']";
  const releaseStaleDragOverlays = () => {
    if (primaryPointerDown && activeResizeGesture) return;
    document.querySelectorAll(dragOverlaySelector).forEach((node) => {
      node.setAttribute("data-dream-skin-stale-drag-overlay", "true");
    });
  };
  const scheduleDragOverlayRelease = () => {
    if (dragOverlayReleaseTimer) clearTimeout(dragOverlayReleaseTimer);
    dragOverlayReleaseTimer = setTimeout(() => {
      dragOverlayReleaseTimer = 0;
      releaseStaleDragOverlays();
    }, 80);
  };
  const onDragOverlayMutations = (records) => {
    const blockerChanged = records.some((record) => {
      if (record.type === "attributes") {
        return record.target.matches?.(dragOverlaySelector) &&
          !record.target.hasAttribute("data-dream-skin-stale-drag-overlay");
      }
      return [...record.addedNodes].some((node) =>
        node.nodeType === Node.ELEMENT_NODE &&
        (node.matches?.(dragOverlaySelector) || node.querySelector?.(dragOverlaySelector)));
    });
    if (!blockerChanged) return;
    if (primaryPointerDown && !activeResizeGesture) releaseStaleDragOverlays();
    else scheduleDragOverlayRelease();
  };
  const isResizeGestureTarget = (node) => {
    for (let current = node; current && current !== document.body; current = current.parentElement) {
      if (current.matches?.('[role="separator"],[data-panel-resize-handle-id],[class*="resize-handle"]')) {
        return true;
      }
      if (/(?:col|row|ew|ns)-resize/.test(getComputedStyle(current).cursor)) return true;
    }
    return false;
  };
  const onPrimaryPointerDown = (event) => {
    if (event.isPrimary === false || event.button !== 0) return;
    primaryPointerDown = true;
    activeResizeGesture = isResizeGestureTarget(event.target);
    if (dragOverlayReleaseTimer) {
      clearTimeout(dragOverlayReleaseTimer);
      dragOverlayReleaseTimer = 0;
    }
    if (!activeResizeGesture) releaseStaleDragOverlays();
  };
  const onPrimaryPointerRelease = (event) => {
    if (event?.type === "blur") onVisibility();
    if (event?.type === "blur" || event?.type === "pointercancel") clearPointer();
    if (event?.isPrimary === false) return;
    primaryPointerDown = false;
    activeResizeGesture = false;
    scheduleDragOverlayRelease();
  };
  const onPointerOut = (event) => {
    if (!event.relatedTarget) clearPointer();
  };
  const onVisibility = () => {
    const idle = document.hidden || document.hasFocus?.() === false;
    if (idle) setAttr("data-dream-idle", "true");
    else root.removeAttribute("data-dream-idle");
    if (idle || root.hasAttribute("data-dream-viewing-image")) {
      clearPointer();
      cancelAnimationFrame(typingTimer);
      typingTimer = null;
      typingEffects.clear();
      advanceTyping();
      for (const piece of confettiNodes) piece.remove();
      confettiNodes.clear();
      if (animationFrame) cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      videoNode?.pause();
    } else {
      videoNode?.play().catch(() => {});
      renderUsage();
      ensureAnimation();
    }
  };

  const browserHost = (webview) => {
    let node = webview?.parentElement;
    while (node?.parentElement && node.parentElement !== document.body) node = node.parentElement;
    return node?.parentElement === document.body && node.id !== "root" ? node : null;
  };
  const browserActive = (webview) => {
    let node = webview;
    while (node && node !== document.body) {
      const style = node.style;
      if (style && (style.visibility === "hidden" || style.display === "none" ||
        style.pointerEvents === "none" || style.opacity === "0")) return false;
      node = node.parentElement;
    }
    return node === document.body;
  };
  const syncBrowserHosts = () => {
    const hosts = new Map();
    for (const webview of document.querySelectorAll("webview")) {
      const hostNode = browserHost(webview);
      if (hostNode) hosts.set(hostNode, Boolean(hosts.get(hostNode) || browserActive(webview)));
    }
    for (const node of document.querySelectorAll('[data-dream-browser-host]')) {
      if (!hosts.has(node)) node.removeAttribute("data-dream-browser-host");
    }
    for (const [node, active] of hosts) {
      const value = active ? "active" : "inactive";
      if (node.getAttribute("data-dream-browser-host") !== value) {
        node.setAttribute("data-dream-browser-host", value);
      }
    }
  };
  const browserMutationRelevant = (record) => {
    const relevantNode = (node) => Boolean(node?.nodeType === 1 &&
      node !== document.body && node !== document.documentElement && node.id !== "root" &&
      (node.tagName === "WEBVIEW" || node.hasAttribute?.("data-dream-browser-host") ||
        node.closest?.('[data-dream-browser-host]') || node.querySelector?.("webview")));
    if (relevantNode(record.target)) return true;
    return record.type === "childList" &&
      [...record.addedNodes, ...record.removedNodes].some(relevantNode);
  };
  const onBrowserResize = () => {
    setAttr("data-dream-browser-reflow", "true");
    if (browserReflowTimer) clearTimeout(browserReflowTimer);
    browserReflowTimer = setTimeout(() => {
      browserReflowTimer = 0;
      syncBrowserHosts();
      root.removeAttribute("data-dream-browser-reflow");
    }, 180);
  };

  const install = async () => {
    if (destroyed || !document.body) return;
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(MEDIA_ID)?.remove();
    document.getElementById(CHROME_GLASS_ID)?.remove();
    mediaLayer = document.createElement("div");
    mediaLayer.id = MEDIA_ID;
    mediaLayer.innerHTML = '<canvas data-dream-particles="ripples"></canvas><canvas data-dream-particles="leaves"></canvas>';
    document.body.prepend(mediaLayer);
    rippleCanvas = mediaLayer.querySelector('[data-dream-particles="ripples"]');
    leafCanvas = mediaLayer.querySelector('[data-dream-particles="leaves"]');
    chromeGlassLayer = document.createElement("div");
    chromeGlassLayer.id = CHROME_GLASS_ID;
    chromeGlassLayer.setAttribute("aria-hidden", "true");
    chromeGlassLayer.innerHTML = `<svg width="0" height="0"><defs>
      <linearGradient id="dream-week-spectrum" x2="1" y2="1">
        <stop stop-color="#00c899"/><stop offset=".28" stop-color="#038ff5"/>
        <stop offset=".55" stop-color="#9c38fe"/><stop offset=".78" stop-color="#ff3586"/>
        <stop offset="1" stop-color="#ff9e16"/>
      </linearGradient></defs></svg>`;
    mediaLayer.after(chromeGlassLayer);
    host = document.createElement("div");
    host.id = HOST_ID;
    host.setAttribute("data-dream-skin-ui", "true");
    document.body.appendChild(host);
    shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${controlCss}</style>${panelMarkup()}`;
    panel = shadow.querySelector(".panel");
    renderCapabilitySettings();
    installIsland();
    installNewChat();
    shadow.addEventListener("click", onShadowClick);
    shadow.addEventListener("keydown", event => {
      if (event.target.matches('[data-usage][role="button"]') && ["Enter", " "].includes(event.key)) {
        event.preventDefault();
        event.target.click();
      }
    });
    shadow.addEventListener("change", onShadowChange);
    resizeObserver = new ResizeObserver(sizeCanvases);
    resizeObserver.observe(document.documentElement);
    observeInk();
    syncBrowserHosts();
    const viewerSelector = ".codex-dialog [data-image-text-overflow], .codex-dialog [data-viewer-toolbar-drag-handle]";
    const syncViewer = () => {
      const viewing = !!document.querySelector(viewerSelector);
      if (viewing === root.hasAttribute("data-dream-viewing-image")) return;
      if (viewing) setAttr("data-dream-viewing-image", "true");
      else root.removeAttribute("data-dream-viewing-image");
      onVisibility();
    };
    syncViewer();
    browserObserver = new MutationObserver((records) => {
      if (records.some(r => r.type === "childList" &&
        [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1 &&
          (n.matches(".codex-dialog, .codex-dialog-overlay, [data-image-text-overflow], [data-viewer-toolbar-drag-handle]") ||
           n.querySelector(".codex-dialog, [data-image-text-overflow]"))))) syncViewer();
      if (records.some(browserMutationRelevant)) syncBrowserHosts();
    });
    browserObserver.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"],
    });
    window.addEventListener("resize", onBrowserResize);
    dragOverlayObserver = new MutationObserver(onDragOverlayMutations);
    dragOverlayObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-dream-skin-stale-drag-overlay"],
    });
    document.addEventListener("pointerdown", onPrimaryPointerDown, true);
    document.addEventListener("pointerup", onPrimaryPointerRelease, true);
    document.addEventListener("pointercancel", onPrimaryPointerRelease, true);
    window.addEventListener("blur", onPrimaryPointerRelease);
    window.addEventListener("focus", onVisibility);
    onVisibility();
    document.addEventListener("pointermove", onPointerMove, { passive: true, capture: true });
    document.addEventListener("pointerout", onPointerOut, { passive: true, capture: true });
    document.addEventListener("visibilitychange", onVisibility);
    await installImportedFont().catch(() => false);
    if (destroyed) return;
    applyRangeSettings();
    await configureMediaNode();
    if (destroyed) return;
    renderUsage();
    quotaIsolationStart();
    scheduleDragOverlayRelease();
    reconcileCapabilityCards();
    scheduleTurnSync();
  };

  const updateTurn = (id, turn) => {
    if (destroyed || id !== threadId()) return;
    usageSnapshot = { ...usageSnapshot, turn: turn && { ...turn, id } };
    if (panelOpen) refreshHandoffSize(usageSnapshot.turn);
    considerLongChat(id, turn);
    if (turnMeter && accessButton?.isConnected && modelButton?.isConnected) positionTurnMeter();
    else reconcileTurnMeter();
  };
  const updateUsage = (next) => {
    if (next && typeof next === "object") {
      if (next.subscription?.goTokens) goReference = estimateGoRate(next.subscription,next.openCode || [],next.history,isGo);
      if (Array.isArray(next.analytics?.completed)) recentCompletions = next.analytics.completed;
      usageSnapshot = next;
      runtime.usage = next;
      if (panelOpen) refreshHandoffSize(next.turn);
      if (next.turn?.id && next.turn.id === threadId()) considerLongChat(next.turn.id, next.turn);
    }
    if (!document.hidden && !root.hasAttribute("data-dream-idle") && !root.hasAttribute("data-dream-viewing-image")) renderUsage();
    else if (!document.hidden) renderIslandBoard();
    renderIslandQuotas();
  };
  globalThis.__CODEX_DREAM_SKIN_UPDATE_USAGE__ = updateUsage;

  const cleanup = () => {
    quotaIsolationCleanup();
    removeComposerActions();
    removeAuthorizationReply();
    clearTimeout(islandTimer);
    islandResize?.disconnect();
    dotObserver?.disconnect();
    releaseDotFeed();
    if (dotFrame) cancelAnimationFrame(dotFrame);
    islandStatusObserver?.disconnect();
    if (island) document.removeEventListener("pointerdown", outsideIsland, true);
    if (island) document.removeEventListener("click", onSidebarVisit, true);
    window.removeEventListener("message", onTaskEvent);
    clearRetries();
    removeNewChat();
    tabFade?.cancel();
    tabFade = null;
    if (destroyed) return;
    destroyed = true;
    mediaGeneration += 1;
    if (typeof document.removeEventListener === "function") {
      if (bodyReadyHandler) document.removeEventListener("DOMContentLoaded", bodyReadyHandler);
      document.removeEventListener("pointerdown", onPrimaryPointerDown, true);
      document.removeEventListener("pointerup", onPrimaryPointerRelease, true);
      document.removeEventListener("pointercancel", onPrimaryPointerRelease, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("visibilitychange", onVisibility);
    }
    window.removeEventListener("blur", onPrimaryPointerRelease);
    window.removeEventListener("focus", onVisibility);
    root.removeAttribute("data-dream-idle");
    window.removeEventListener("resize", onBrowserResize);
    if (browserReflowTimer) clearTimeout(browserReflowTimer);
    root.removeAttribute("data-dream-viewing-image");
    allowanceButton?.removeAttribute("data-dream-allowance");
    profileShell?.removeAttribute("data-dream-profile-shell");
    splitObserver?.disconnect();
    clearInk();
    turnResize?.disconnect();
    modelObserver?.disconnect();
    clearTimeout(turnSyncTimer);
    cancelRestart();
    clearTimeout(noticeTimer);
    effortCapsule = null;
    effortThumb = null;
    effortLabels = [];
    window.removeEventListener("scroll", positionTurnMeter, true);
    window.removeEventListener("resize", positionTurnMeter);
    browserObserver?.disconnect();
    root.removeAttribute("data-dream-browser-reflow");
    for (const node of document.querySelectorAll('[data-dream-browser-host]')) {
      node.removeAttribute("data-dream-browser-host");
    }
    if (dragOverlayReleaseTimer) clearTimeout(dragOverlayReleaseTimer);
    if (animationFrame) cancelAnimationFrame(animationFrame);
    if (pointerFrame) cancelAnimationFrame(pointerFrame);
    resizeObserver?.disconnect();
    dragOverlayObserver?.disconnect();
    resetActiveGlass();
    host?.remove();
    mediaLayer?.remove();
    chromeGlassLayer?.remove();
    chromeGlassLayer = null;
    wallpaperBackdropNode = null;
    document.getElementById(CAPABILITY_GRID_ID)?.remove();
    for (const nativeGroup of hiddenSuggestions) {
      nativeGroup.removeAttribute("data-dream-native-suggestions");
    }
    hiddenSuggestions.clear();
    if (importedWallpaperUrl) URL.revokeObjectURL(importedWallpaperUrl);
    if (importedFontUrl) URL.revokeObjectURL(importedFontUrl);
    if (globalThis.__CODEX_DREAM_SKIN_UPDATE_USAGE__ === updateUsage) {
      delete globalThis.__CODEX_DREAM_SKIN_UPDATE_USAGE__;
    }
    for (const attribute of [...root.attributes]) {
      if (attribute.name.startsWith("data-dream-effect-") ||
          attribute.name.startsWith("data-dream-wallpaper-") ||
          attribute.name.startsWith("data-dream-font-") ||
          attribute.name.startsWith("data-dream-color-") ||
          ["data-dream-auto-accent", "data-dream-ripples", "data-dream-leaves",
            "data-dream-glass-motion", "data-dream-dom-optimization", "data-dream-gpu-hints",
            "data-dream-antialias", "data-dream-control-customized",
            "data-dream-wallpaper-source"].includes(attribute.name)) {
        root.removeAttribute(attribute.name);
      }
    }
    for (const property of [...root.style]) {
      if (property.startsWith("--dream-font-") || property.startsWith("--dream-color-") ||
          property === "--dream-effect-resolution" || property === "--ds-user-accent") {
        root.style.removeProperty(property);
      }
    }
  };

  const start = () => {
    install().catch((error) => console.warn("[dream-skin] control center unavailable", error));
  };
  if (document.body) start();
  else if (typeof document.addEventListener === "function") {
    bodyReadyHandler = start;
    document.addEventListener("DOMContentLoaded", bodyReadyHandler, { once: true });
  }
  return {
    cleanup,
    updateUsage,
    updateTurn,
    weeklyHint: () => weeklyHint,
    apply: applyRangeSettings,
    threadId,
    reconcile() {
      observeInk();
      sidebarUsage(threadRows().length);
      reconcileCapabilityCards();
      reconcileTurnMeter();
    },
    open: () => setPanelOpen(true),
    close: () => setPanelOpen(false),
    isOpen: () => panelOpen,
    host: () => host,
    settings: () => structuredClone(settings),
  };
};

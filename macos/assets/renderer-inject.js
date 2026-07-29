((cssText, artDataUrl, rawConfig) => {
  const STATE_KEY = "__CODEX_DREAM_SKIN_STATE__";
  const VERSION = __DREAM_SKIN_VERSION_JSON__;
  const STYLE_REVISION = __DREAM_SKIN_STYLE_REVISION_JSON__;
  const PAYLOAD_REVISION = __DREAM_SKIN_PAYLOAD_REVISION_JSON__;
  const STYLE_ID = "codex-dream-skin-style";
  const CHROME_ID = "codex-dream-skin-chrome";
  const ROOT_CLASSES = [
    "codex-dream-skin",
    "dream-theme-light",
    "dream-theme-dark",
    "dream-art-wide",
    "dream-art-standard",
    "dream-focus-left",
    "dream-focus-center",
    "dream-focus-right",
    "dream-safe-left",
    "dream-safe-center",
    "dream-safe-right",
    "dream-safe-none",
    "dream-task-ambient",
    "dream-task-banner",
    "dream-task-off",
    "dream-effect-background-blur",
    "dream-conversation-active",
    "dream-conversation-idle",
    "dream-liquid-pointer",
    "dream-motion-enabled",
    "dream-motion-enter",
    "dream-motion-transition",
    "dream-motion-conversation",
    "dream-browser-active",
    "dream-browser-reflow",
  ];
  const ROOT_PROPERTIES = [
    "--dream-art",
    "--dream-art-position",
    "--dream-focus-x",
    "--dream-focus-y",
    "--dream-accent",
    "--dream-accent-ink",
    "--dream-image-luma",
    "--dream-background-blur",
    "--dream-motion-duration",
    "--dream-sidebar-width",
  ];
  const HOME_UTILITY_CLASS = "dream-home-utility";
  const GLASS_SURFACE_CLASS = "dream-glass-surface";
  const GLASS_INTERACTIVE_CLASS = "dream-glass-interactive";
  const INNER_GLASS_ATTR = "data-dream-skin-inner-glass";
  const ROUTE_PANE_CLASS = "dream-route-pane";
  const CAPABILITY_CARD_CLASS = "dream-capability-card";
  const CAPABILITY_GRID_ID = "codex-dream-capability-grid";
  const NATIVE_SUGGESTIONS_SELECTOR = '[class~="group/home-suggestions"]';
  const NATIVE_SUGGESTIONS_HIDDEN_ATTR = "data-dream-native-suggestions";
  const FAST_MODE_BANNER_CLASS = "dream-fast-mode-banner";
  const BROWSER_SURFACE_CLASSES = [
    "dream-browser-surface",
    "dream-browser-surface-empty",
    "dream-browser-surface-stale",
    "dream-browser-surface-active",
  ];
  const BROWSER_LAYER_HOST_CLASS = "dream-browser-layer-host";
  const BROWSER_LAYER_ACTIVE_CLASS = "dream-browser-layer-active";
  const CAPABILITY_CARDS = [
    {
      label: "极致优化 UI 和动效",
      prompt: "请从 UI 视觉层级、交互反馈、响应式布局、无障碍与动效细节出发，对当前项目进行极致优化。",
    },
    {
      label: "极致减小软件体积",
      prompt: "请系统分析当前项目的依赖、资源、构建产物与重复实现，在不损失功能的前提下极致减小软件体积。",
    },
    {
      label: "极致提升性能",
      prompt: "请定位当前项目的启动、渲染、计算、IO 与内存瓶颈，并以可验证指标为依据进行极致性能优化。",
    },
    {
      label: "极致提高安全性",
      prompt: "请全面审查当前项目的输入、权限、凭据、依赖、通信与数据边界，并进行极致安全加固与验证。",
    },
  ];
  const MENU_TRANSLATIONS = new Map([
    ["Undo", "撤销"],
    ["Redo", "重做"],
    ["Cut", "剪切"],
    ["Copy", "复制"],
    ["Paste", "粘贴"],
    ["Delete", "删除"],
    ["Select All", "全选"],
    ["Settings...", "设置…"],
    ["Settings…", "设置…"],
    ["New Task", "新建任务"],
    ["New Window", "新建窗口"],
    ["Open...", "打开…"],
    ["Open…", "打开…"],
    ["Open Folder...", "打开文件夹…"],
    ["Open Folder…", "打开文件夹…"],
    ["Open Recent", "最近打开"],
    ["Close Tab", "关闭标签页"],
    ["Close Window", "关闭窗口"],
    ["Exit", "退出"],
    ["Reload", "重新加载"],
    ["Force Reload", "强制重新加载"],
    ["Actual Size", "实际大小"],
    ["Zoom In", "放大"],
    ["Zoom Out", "缩小"],
    ["Toggle Full Screen", "切换全屏"],
    ["Toggle Developer Tools", "切换开发者工具"],
    ["Learn More", "了解更多"],
    ["Documentation", "文档"],
    ["Release Notes", "发行说明"],
    ["Report Issue", "报告问题"],
    ["Check for Updates", "检查更新"],
    ["About Codex", "关于 Codex"],
  ]);
  const MOTION_CLASSES = ["dream-motion-enter", "dream-motion-transition", "dream-motion-conversation"];
  const GLASS_POINTER_PROPERTIES = [
    "--dream-pointer-x",
    "--dream-pointer-y",
    "--dream-tilt-x",
    "--dream-tilt-y",
    "--dream-shift-x",
    "--dream-shift-y",
  ];
  const DRAWER_SURFACE_SELECTOR =
    'main.main-surface aside:has([role="tabpanel"]) > div > div.absolute[class*="bg-token-main-surface-primary"]';
  const FIXED_GLASS_SELECTOR = [
    'main.main-surface > header.app-header-tint',
    '[class~="group/application-menu-top-bar"]',
    ".composer-surface-chrome",
    ".dream-home-utility",
    DRAWER_SURFACE_SELECTOR,
  ].join(", ");
  const GLASS_SELECTORS = [
    ".composer-surface-chrome",
    `.${HOME_UTILITY_CLASS}`,
    '[role="menu"]',
    "[data-radix-popper-content-wrapper] > *",
    '[class*="bg-token-dropdown-background"][class*="rounded"]',
    '[class*="bg-token-main-surface-primary"][class*="rounded"]',
    '[class*="bg-token-main-surface-secondary"][class*="rounded"]',
    '[class*="bg-token-side-bar-background"][class*="rounded"]',
    '[class*="bg-token-input-background"][class*="rounded"]',
    '[class*="elevation-prominent"][class*="rounded"]',
    'main.main-surface :is(section, fieldset, div)[class*="rounded"][class*="border"]',
    DRAWER_SURFACE_SELECTOR,
    `#${CAPABILITY_GRID_ID} .${CAPABILITY_CARD_CLASS}`,
  ];
  const installToken = {};
  let samplingNativeShell = false;
  let observer = null;
  let motionClassTimer = null;
  let lastRouteMode = null;
  let lastConversationActive = null;
  let activeGlassSurface = null;
  let pendingPointerEvent = null;
  let pointerFrame = null;
  let pointerHandlersInstalled = false;
  let capabilityHandlerInstalled = false;
  window.__CODEX_DREAM_SKIN_DISABLED__ = false;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number(value)));
  const luminance = (red, green, blue) => {
    const linear = [red, green, blue].map((value) => {
      const channel = value / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  };
  const defaultProfile = {
    appearance: "dark",
    accent: [108, 131, 142],
    focusX: .5,
    focusY: .5,
    aspect: 1.6,
    luma: .32,
    safeArea: "center",
  };

  const normalizeConfig = (value) => {
    const config = value && typeof value === "object" ? value : {};
    const art = config.art && typeof config.art === "object" ? config.art : {};
    const effects = config.effects && typeof config.effects === "object" ? config.effects : {};
    const motion = config.motion && typeof config.motion === "object" ? config.motion : {};
    const hasNumber = (candidate) =>
      (typeof candidate === "number" || (typeof candidate === "string" && candidate.trim() !== "")) &&
      Number.isFinite(Number(candidate));
    const requestedAccent = typeof config?.palette?.accent === "string"
      ? config.palette.accent.trim()
      : "";
    const safeAccent = /^(?:#[\da-f]{3,8}|(?:rgb|hsl|oklch|oklab)\([^;{}]{1,96}\))$/i.test(requestedAccent)
      ? requestedAccent
      : null;
    const appearance = ["auto", "light", "dark"].includes(config.appearance)
      ? config.appearance
      : "auto";
    const safeArea = ["auto", "left", "right", "center", "none"].includes(art.safeArea)
      ? art.safeArea
      : "auto";
    const taskMode = ["auto", "ambient", "banner", "off"].includes(art.taskMode)
      ? art.taskMode
      : "auto";
    const metadataRatio = Number(config?.artMetadata?.ratio);
    return {
      appearance,
      safeArea,
      taskMode,
      focusX: hasNumber(art.focusX) ? clamp(art.focusX) : null,
      focusY: hasNumber(art.focusY) ? clamp(art.focusY) : null,
      accent: safeAccent,
      initialAspect: Number.isFinite(metadataRatio) && metadataRatio > 0 ? metadataRatio : null,
      backgroundBlur: hasNumber(effects.backgroundBlur)
        ? clamp(effects.backgroundBlur, 0, 32)
        : 0,
      motionEnabled: motion.enabled === true,
      motionDuration: hasNumber(motion.durationMs)
        ? clamp(motion.durationMs, 180, 900)
        : 420,
    };
  };

  const previous = window[STATE_KEY];
  if (typeof previous?.cleanup === "function") previous.cleanup();
  else {
    if (previous?.observer) previous.observer.disconnect();
    if (previous?.timer) clearInterval(previous.timer);
    if (previous?.scheduler?.timeout) clearTimeout(previous.scheduler.timeout);
    if (previous?.motionClassTimer) clearTimeout(previous.motionClassTimer);
    if (previous?.artUrl) URL.revokeObjectURL(previous.artUrl);
  }
  window.__CODEX_DREAM_SKIN_DISABLED__ = false;
  const artUrl = (() => {
    const comma = artDataUrl.indexOf(",");
    const binary = atob(artDataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const mime = /^data:([^;,]+)/.exec(artDataUrl)?.[1] || "image/png";
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  })();
  const config = normalizeConfig(rawConfig);
  let profile = {
    ...defaultProfile,
    aspect: config.initialAspect ?? defaultProfile.aspect,
  };
  const existingStyle = document.getElementById(STYLE_ID);
  if (existingStyle) {
    existingStyle.textContent = cssText;
    existingStyle.dataset.dreamVersion = "4";
  }

  const analyzeArt = () => new Promise((resolve) => {
    if (typeof Image !== "function") {
      resolve(defaultProfile);
      return;
    }
    const image = new Image();
    image.onload = () => {
      try {
        const width = 48;
        const height = Math.max(12, Math.round(width * image.naturalHeight / image.naturalWidth));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext?.("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas is unavailable");
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        let count = 0;
        let totalRed = 0;
        let totalGreen = 0;
        let totalBlue = 0;
        let totalBrightness = 0;
        const samples = [];
        const sampleMap = new Array(width * height);
        for (let offset = 0; offset < pixels.length; offset += 4) {
          if (pixels[offset + 3] < 96) continue;
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          const light = (.2126 * red + .7152 * green + .0722 * blue) / 255;
          const sample = { red, green, blue, light, index: offset / 4 };
          samples.push(sample);
          sampleMap[sample.index] = sample;
          totalRed += red;
          totalGreen += green;
          totalBlue += blue;
          totalBrightness += light;
          count += 1;
        }
        if (!count) throw new Error("Image contains no opaque pixels");
        const average = [totalRed / count, totalGreen / count, totalBlue / count];
        const averageBrightness = totalBrightness / count;
        const information = (start, end) => {
          let total = 0;
          let totalSquared = 0;
          let edges = 0;
          let edgeCount = 0;
          let sampleCount = 0;
          for (let y = 0; y < height; y += 1) {
            for (let x = start; x < end; x += 1) {
              const sample = sampleMap[y * width + x];
              if (!sample) continue;
              total += sample.light;
              totalSquared += sample.light * sample.light;
              sampleCount += 1;
              const previousSample = x > start ? sampleMap[y * width + x - 1] : null;
              const above = y > 0 ? sampleMap[(y - 1) * width + x] : null;
              if (previousSample) { edges += Math.abs(sample.light - previousSample.light); edgeCount += 1; }
              if (above) { edges += Math.abs(sample.light - above.light); edgeCount += 1; }
            }
          }
          const mean = sampleCount ? total / sampleCount : 0;
          const variance = sampleCount ? Math.max(0, totalSquared / sampleCount - mean * mean) : 1;
          return Math.sqrt(variance) * .58 + (edgeCount ? edges / edgeCount : 1) * .42;
        };
        const zoneWidth = Math.max(1, Math.floor(width * .38));
        const leftInformation = information(0, zoneWidth);
        const rightInformation = information(width - zoneWidth, width);
        let safeArea = "center";
        if (leftInformation < rightInformation * .86) safeArea = "left";
        else if (rightInformation < leftInformation * .86) safeArea = "right";
        let focusWeight = 0;
        let focusX = 0;
        let focusY = 0;
        let accentWeight = 0;
        let accent = [0, 0, 0];
        for (const sample of samples) {
          const x = sample.index % width;
          const y = Math.floor(sample.index / width);
          const difference = Math.sqrt(
            (sample.red - average[0]) ** 2 +
            (sample.green - average[1]) ** 2 +
            (sample.blue - average[2]) ** 2,
          ) / 441.7;
          const saliency = .03 + difference ** 1.35;
          focusX += (x / Math.max(1, width - 1)) * saliency;
          focusY += (y / Math.max(1, height - 1)) * saliency;
          focusWeight += saliency;
          const max = Math.max(sample.red, sample.green, sample.blue);
          const min = Math.min(sample.red, sample.green, sample.blue);
          const saturation = max ? (max - min) / max : 0;
          const usableLight = 1 - Math.min(1, Math.abs(sample.light - .46) / .54);
          const weight = saturation ** 2 * (.15 + usableLight);
          accent[0] += sample.red * weight;
          accent[1] += sample.green * weight;
          accent[2] += sample.blue * weight;
          accentWeight += weight;
        }
        const resolvedAccent = accentWeight > 1
          ? accent.map((channel) => Math.round(channel / accentWeight))
          : average.map((channel) => Math.round(channel));
        let resolvedFocusX = clamp(focusX / focusWeight);
        if (safeArea === "left") resolvedFocusX = Math.max(.64, resolvedFocusX);
        if (safeArea === "right") resolvedFocusX = Math.min(.36, resolvedFocusX);
        resolve({
          appearance: averageBrightness >= .58 ? "light" : "dark",
          accent: resolvedAccent,
          focusX: resolvedFocusX,
          focusY: clamp(focusY / focusWeight),
          aspect: image.naturalWidth / Math.max(1, image.naturalHeight),
          luma: clamp(averageBrightness),
          safeArea,
        });
      } catch {
        resolve(defaultProfile);
      }
    };
    image.onerror = () => resolve(defaultProfile);
    image.src = artUrl;
  });

  const detectShellAppearance = () => {
    const root = document.documentElement;
    const body = document.body;
    const classes = `${root?.className || ""} ${body?.className || ""}`
      .toLowerCase()
      .replace(/\bdream-theme-(?:dark|light)\b/g, "");
    if (/\b(dark|electron-dark|theme-dark|appearance-dark)\b/.test(classes)) return "dark";
    if (/\b(light|electron-light|theme-light|appearance-light)\b/.test(classes)) return "light";

    const dataTheme = (
      root?.getAttribute?.("data-theme") ||
      root?.getAttribute?.("data-appearance") ||
      root?.getAttribute?.("data-color-mode") ||
      body?.getAttribute?.("data-theme") ||
      body?.getAttribute?.("data-appearance") ||
      ""
    ).toLowerCase();
    if (dataTheme.includes("dark")) return "dark";
    if (dataTheme.includes("light")) return "light";

    try {
      const hadSkin = root?.classList?.contains?.("codex-dream-skin");
      const savedSkinClasses = hadSkin
        ? ROOT_CLASSES.filter((className) => root.classList.contains(className))
        : [];
      samplingNativeShell = true;
      if (hadSkin) root.classList.remove(...ROOT_CLASSES);
      try {
        const colorScheme = getComputedStyle(root).colorScheme || "";
        if (colorScheme.includes("dark") && !colorScheme.includes("light")) return "dark";
        if (colorScheme.includes("light") && !colorScheme.includes("dark")) return "light";
      } finally {
        if (hadSkin) root.classList.add(...savedSkinClasses);
        observer?.takeRecords?.();
        samplingNativeShell = false;
      }
    } catch {
      samplingNativeShell = false;
    }
    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {}
    return "light";
  };

  const clearBrowserSurfaceClasses = (root, clearLayerHosts = false) => {
    root?.classList.remove("dream-browser-active");
    const selector = BROWSER_SURFACE_CLASSES.map((className) => `.${className}`).join(",");
    document.querySelectorAll(selector).forEach((node) => {
      node.classList.remove(...BROWSER_SURFACE_CLASSES);
    });
    if (clearLayerHosts) {
      document.querySelectorAll(`.${BROWSER_LAYER_HOST_CLASS}`).forEach((node) => {
        node.classList.remove(BROWSER_LAYER_HOST_CLASS, BROWSER_LAYER_ACTIVE_CLASS);
      });
    }
  };

  const browserLayerHost = (webview) => {
    let host = webview?.parentElement;
    while (host?.parentElement && host.parentElement !== document.body) host = host.parentElement;
    return host?.parentElement === document.body ? host : null;
  };

  const browserLayerActive = (webview) => {
    let node = webview;
    while (node && node !== document.body) {
      const style = node.style;
      if (style && (
        style.visibility === "hidden" ||
        style.display === "none" ||
        style.pointerEvents === "none" ||
        style.opacity === "0"
      )) return false;
      node = node.parentElement;
    }
    return node === document.body;
  };

  const syncBrowserLayerHosts = () => {
    const current = new Set();
    for (const webview of document.querySelectorAll("webview")) {
      const host = browserLayerHost(webview);
      if (!host?.classList) continue;
      const active = browserLayerActive(webview);
      if (!host.classList.contains(BROWSER_LAYER_HOST_CLASS)) {
        host.classList.add(BROWSER_LAYER_HOST_CLASS);
      }
      if (host.classList.contains(BROWSER_LAYER_ACTIVE_CLASS) !== active) {
        host.classList.toggle(BROWSER_LAYER_ACTIVE_CLASS, active);
      }
      current.add(host);
    }
    for (const host of document.querySelectorAll(`.${BROWSER_LAYER_HOST_CLASS}`)) {
      if (current.has(host)) continue;
      if (host.classList.contains(BROWSER_LAYER_HOST_CLASS)) {
        host.classList.remove(BROWSER_LAYER_HOST_CLASS);
      }
      if (host.classList.contains(BROWSER_LAYER_ACTIVE_CLASS)) {
        host.classList.remove(BROWSER_LAYER_ACTIVE_CLASS);
      }
    }
  };

  const nodeContainsWebview = (node) => Boolean(node?.nodeType === 1 && (
    node.tagName === "WEBVIEW" || node.querySelector?.("webview")
  ));

  const browserMutationTarget = (node) => {
    if (!node || node.nodeType !== 1) return false;
    if (node === document.documentElement || node === document.body || node.id === "root") return false;
    if (node.tagName === "WEBVIEW" ||
      node.classList?.contains(BROWSER_LAYER_HOST_CLASS) ||
      node.closest?.(`.${BROWSER_LAYER_HOST_CLASS}`)) return true;
    return Boolean(node.querySelector?.("webview"));
  };

  const browserMutationRelevant = (record) => {
    if (record.type === "attributes") return browserMutationTarget(record.target);
    if (record.type !== "childList") return false;
    if (browserMutationTarget(record.target)) return true;
    return [...(record.addedNodes || []), ...(record.removedNodes || [])].some(nodeContainsWebview);
  };

  const clearSkinDom = () => {
    const root = document.documentElement;
    root?.classList.remove(...ROOT_CLASSES);
    root?.removeAttribute("data-dream-skin");
    for (const property of ROOT_PROPERTIES) root?.style.removeProperty(property);
    document.querySelectorAll(".dream-home").forEach((node) => node.classList.remove("dream-home"));
    document.querySelectorAll(".dream-task").forEach((node) => node.classList.remove("dream-task"));
    document.querySelectorAll(".dream-home-shell").forEach((node) => node.classList.remove("dream-home-shell"));
    document.querySelectorAll(`.${HOME_UTILITY_CLASS}`).forEach((node) => node.classList.remove(HOME_UTILITY_CLASS));
    document.querySelectorAll(`.${ROUTE_PANE_CLASS}`).forEach((node) => node.classList.remove(ROUTE_PANE_CLASS));
    document.querySelectorAll(`.${GLASS_SURFACE_CLASS}`).forEach((node) => {
      node.classList.remove(GLASS_SURFACE_CLASS, GLASS_INTERACTIVE_CLASS, "dream-glass-hover");
      for (const property of GLASS_POINTER_PROPERTIES) node.style?.removeProperty?.(property);
    });
    document.querySelectorAll(`[${INNER_GLASS_ATTR}="true"]`).forEach((node) => {
      node.removeAttribute(INNER_GLASS_ATTR);
      for (const property of [
        "background-color",
        "background-image",
        "-webkit-backdrop-filter",
        "backdrop-filter",
        "box-shadow",
        "border-color",
      ]) {
        node.style?.removeProperty?.(property);
      }
    });
    document.querySelectorAll(`.${CAPABILITY_CARD_CLASS}`).forEach((node) => {
      node.classList.remove(CAPABILITY_CARD_CLASS);
      delete node.dataset?.dreamLabel;
      delete node.dataset?.dreamPrompt;
    });
    document.querySelectorAll(`[${NATIVE_SUGGESTIONS_HIDDEN_ATTR}="hidden"]`).forEach((node) => {
      node.removeAttribute(NATIVE_SUGGESTIONS_HIDDEN_ATTR);
      node.style?.removeProperty?.("display");
    });
    document.querySelectorAll(`.${FAST_MODE_BANNER_CLASS}`).forEach((node) => {
      node.classList.remove(FAST_MODE_BANNER_CLASS);
    });
    clearBrowserSurfaceClasses(root, true);
    document.getElementById(CAPABILITY_GRID_ID)?.remove();
    document.querySelectorAll("[data-dream-original-menu-text]").forEach((node) => {
      node.textContent = node.dataset.dreamOriginalMenuText;
      delete node.dataset.dreamOriginalMenuText;
    });
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(CHROME_ID)?.remove();
  };

  const applyProfile = (root) => {
    const focusX = config.focusX ?? profile.focusX;
    const focusY = config.focusY ?? profile.focusY;
    const appearance = config.appearance === "auto" ? detectShellAppearance() : config.appearance;
    const focus = focusX < .4 ? "left" : focusX > .6 ? "right" : "center";
    const safeArea = config.safeArea === "auto" ? (profile.safeArea ||
      (focus === "left" ? "right" : focus === "right" ? "left" : "center")) : config.safeArea;
    const taskMode = config.taskMode === "auto"
      ? profile.aspect >= 2.25 ? "banner" : "ambient"
      : config.taskMode;
    const accent = config.accent || `rgb(${profile.accent.join(" ")})`;
    const accentInk = luminance(...profile.accent) > .42 ? "rgb(26 24 28)" : "rgb(250 248 251)";
    root.classList.toggle("dream-theme-light", appearance === "light");
    root.classList.toggle("dream-theme-dark", appearance === "dark");
    root.classList.toggle("dream-art-wide", profile.aspect >= 1.75);
    root.classList.toggle("dream-art-standard", profile.aspect < 1.75);
    root.classList.toggle("dream-effect-background-blur", config.backgroundBlur > 0);
    root.classList.toggle("dream-motion-enabled", config.motionEnabled);
    for (const value of ["left", "center", "right"]) {
      root.classList.toggle(`dream-focus-${value}`, focus === value);
    }
    for (const value of ["left", "center", "right", "none"]) {
      root.classList.toggle(`dream-safe-${value}`, safeArea === value);
    }
    for (const value of ["ambient", "banner", "off"]) {
      root.classList.toggle(`dream-task-${value}`, taskMode === value);
    }
    root.style.setProperty("--dream-art", `url("${artUrl}")`);
    root.style.setProperty("--dream-art-position", `${Math.round(focusX * 100)}% ${Math.round(focusY * 100)}%`);
    root.style.setProperty("--dream-focus-x", String(focusX));
    root.style.setProperty("--dream-focus-y", String(focusY));
    root.style.setProperty("--dream-accent", accent);
    root.style.setProperty("--dream-accent-ink", accentInk);
    root.style.setProperty("--dream-image-luma", profile.luma.toFixed(3));
    root.style.setProperty("--dream-background-blur", `${config.backgroundBlur}px`);
    root.style.setProperty("--dream-motion-duration", `${config.motionDuration}ms`);
  };

  const pulseMotionClass = (root, className) => {
    if (!config.motionEnabled || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    root.classList.remove(...MOTION_CLASSES);
    void root.offsetWidth;
    root.classList.add(className);
    if (motionClassTimer) clearTimeout(motionClassTimer);
    motionClassTimer = setTimeout(() => root.classList.remove(className), config.motionDuration + 80);
  };

  const resetGlassPointer = (node) => {
    if (!node) return;
    node.classList?.remove?.("dream-glass-hover");
    for (const property of GLASS_POINTER_PROPERTIES) node.style?.removeProperty?.(property);
  };

  const setActiveGlassSurface = (node) => {
    if (activeGlassSurface === node) return;
    resetGlassPointer(activeGlassSurface);
    activeGlassSurface = node;
  };

  const paintGlassPointer = () => {
    pointerFrame = null;
    const event = pendingPointerEvent;
    pendingPointerEvent = null;
    if (!event) return;
    const candidate = event.target?.closest?.(`.${GLASS_INTERACTIVE_CLASS}`) || null;
    if (!candidate) {
      setActiveGlassSurface(null);
      return;
    }
    const rect = candidate.getBoundingClientRect?.();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    setActiveGlassSurface(candidate);
    const x = clamp((event.clientX - rect.left) / rect.width);
    const y = clamp((event.clientY - rect.top) / rect.height);
    candidate.classList.add("dream-glass-hover");
    candidate.style?.setProperty?.("--dream-pointer-x", `${(x * 100).toFixed(2)}%`);
    candidate.style?.setProperty?.("--dream-pointer-y", `${(y * 100).toFixed(2)}%`);
    candidate.style?.setProperty?.("--dream-tilt-x", `${((.5 - y) * 2.4).toFixed(3)}deg`);
    candidate.style?.setProperty?.("--dream-tilt-y", `${((x - .5) * 2.8).toFixed(3)}deg`);
    candidate.style?.setProperty?.("--dream-shift-x", `${((x - .5) * 5).toFixed(3)}px`);
    candidate.style?.setProperty?.("--dream-shift-y", `${((y - .5) * 4).toFixed(3)}px`);
  };

  const onGlassPointerMove = (event) => {
    pendingPointerEvent = event;
    if (pointerFrame !== null) return;
    const requestFrame = window.requestAnimationFrame || ((callback) => callback());
    pointerFrame = requestFrame(paintGlassPointer);
  };

  const onGlassPointerOut = (event) => {
    if (!activeGlassSurface || activeGlassSurface.contains?.(event.relatedTarget)) return;
    setActiveGlassSurface(null);
  };

  const installPointerEffects = (root) => {
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
    const enabled = config.motionEnabled && !reducedMotion && !coarsePointer &&
      typeof document.addEventListener === "function";
    root.classList.toggle("dream-liquid-pointer", enabled);
    if (!enabled) {
      uninstallPointerEffects();
      return;
    }
    if (pointerHandlersInstalled) return;
    document.addEventListener("pointermove", onGlassPointerMove, { passive: true });
    document.addEventListener("pointerout", onGlassPointerOut, { passive: true });
    pointerHandlersInstalled = true;
  };

  const uninstallPointerEffects = () => {
    if (pointerFrame !== null && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(pointerFrame);
    }
    pointerFrame = null;
    pendingPointerEvent = null;
    setActiveGlassSurface(null);
    if (!pointerHandlersInstalled) return;
    document.removeEventListener?.("pointermove", onGlassPointerMove);
    document.removeEventListener?.("pointerout", onGlassPointerOut);
    pointerHandlersInstalled = false;
  };

  const writeCapabilityPrompt = (editor, prompt) => {
    editor.focus?.();
    let inserted = false;
    try {
      const selection = window.getSelection?.();
      const range = document.createRange?.();
      if (selection && range) {
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      inserted = document.execCommand?.("insertText", false, prompt) === true;
    } catch {}
    if (inserted) return true;
    try {
      editor.textContent = prompt;
      const InputEventConstructor = window.InputEvent || window.Event;
      if (typeof InputEventConstructor === "function") {
        editor.dispatchEvent?.(new InputEventConstructor("input", {
          bubbles: true,
          inputType: "insertText",
          data: prompt,
        }));
      }
      return true;
    } catch {
      return false;
    }
  };

  const onCapabilityClick = (event) => {
    const card = event.target?.closest?.(`.${CAPABILITY_CARD_CLASS}`);
    if (!card?.dataset?.dreamPrompt) return;
    const editor = document.querySelector(
      '.composer-surface-chrome .ProseMirror, .composer-surface-chrome [contenteditable="true"]',
    );
    if (!editor || !writeCapabilityPrompt(editor, card.dataset.dreamPrompt)) return;
    event.preventDefault?.();
    event.stopPropagation?.();
  };

  const installCapabilityActions = () => {
    if (capabilityHandlerInstalled || typeof document.addEventListener !== "function") return;
    document.addEventListener("click", onCapabilityClick, true);
    capabilityHandlerInstalled = true;
  };

  const uninstallCapabilityActions = () => {
    if (!capabilityHandlerInstalled) return;
    document.removeEventListener?.("click", onCapabilityClick, true);
    capabilityHandlerInstalled = false;
  };

  const hideNativeSuggestions = (scope) => {
    if (!scope) return;
    const candidates = [];
    if (scope.matches?.(NATIVE_SUGGESTIONS_SELECTOR)) candidates.push(scope);
    candidates.push(...(scope.querySelectorAll?.(NATIVE_SUGGESTIONS_SELECTOR) || []));
    for (const candidate of candidates) {
      candidate.setAttribute(NATIVE_SUGGESTIONS_HIDDEN_ATTR, "hidden");
      // Apply the invariant immediately in the MutationObserver callback. The
      // stylesheet may be temporarily detached while Codex replaces its shell.
      candidate.style?.setProperty?.("display", "none", "important");
    }
  };

  const markCapabilityCards = (home) => {
    const source = document.querySelector('[data-feature="game-source"]');
    hideNativeSuggestions(home);
    if (!source?.parentElement) {
      document.getElementById(CAPABILITY_GRID_ID)?.remove();
      return;
    }
    let grid = document.getElementById(CAPABILITY_GRID_ID);
    if (!grid || grid.parentElement !== source.parentElement) {
      grid?.remove();
      grid = document.createElement("div");
      grid.id = CAPABILITY_GRID_ID;
      grid.className = "dream-capability-grid";
      grid.setAttribute("role", "list");
      source.parentElement.appendChild(grid);
    }
    while (grid.children.length > CAPABILITY_CARDS.length) grid.lastElementChild?.remove();
    while (grid.children.length < CAPABILITY_CARDS.length) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `${CAPABILITY_CARD_CLASS} ${GLASS_SURFACE_CLASS} ${GLASS_INTERACTIVE_CLASS}`;
      card.setAttribute("role", "listitem");
      grid.appendChild(card);
    }
    const cards = [...grid.children];
    cards.forEach((card, index) => {
      const capability = CAPABILITY_CARDS[index];
      card.classList.add(CAPABILITY_CARD_CLASS, GLASS_SURFACE_CLASS, GLASS_INTERACTIVE_CLASS);
      card.dataset.dreamLabel = capability.label;
      card.dataset.dreamPrompt = capability.prompt;
      card.setAttribute?.("aria-label", `${capability.label}：写入优化目标`);
    });
    installCapabilityActions();
  };

  const localizeApplicationMenus = () => {
    const menus = document.querySelectorAll('[role="menu"], [data-radix-menu-content]');
    for (const menu of menus) {
      const candidates = [menu, ...menu.querySelectorAll("span, div, button")];
      for (const candidate of candidates) {
        if (candidate.children?.length) continue;
        const original = candidate.dataset?.dreamOriginalMenuText;
        const source = original || candidate.textContent?.trim?.() || "";
        const translated = MENU_TRANSLATIONS.get(source);
        if (!translated) continue;
        if (!original) candidate.dataset.dreamOriginalMenuText = source;
        if (candidate.textContent !== translated) candidate.textContent = translated;
      }
    }
  };

  const markFastModeBanner = () => {
    const surfaces = new Set();
    for (const button of document.querySelectorAll("button")) {
      if (!button.textContent?.includes("立即启用")) continue;
      let candidate = button.parentElement;
      while (candidate && candidate !== document.body) {
        const text = candidate.textContent || "";
        const rect = candidate.getBoundingClientRect?.();
        if (text.includes("启用快速模式") && rect?.width >= 320 && rect?.height >= 48 && rect?.height <= 180) {
          candidate.classList?.add(FAST_MODE_BANNER_CLASS);
          surfaces.add(candidate);
          break;
        }
        candidate = candidate.parentElement;
      }
    }
    for (const candidate of document.querySelectorAll(`.${FAST_MODE_BANNER_CLASS}`)) {
      if (!surfaces.has(candidate)) candidate.classList.remove(FAST_MODE_BANNER_CLASS);
    }
  };

  const markGlassCandidate = (candidate, surfaces = null) => {
    if (!candidate?.classList) return false;
    if (candidate.closest?.('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) {
      candidate.classList.remove(GLASS_SURFACE_CLASS, GLASS_INTERACTIVE_CLASS, "dream-glass-hover");
      return false;
    }
    const rect = candidate.getBoundingClientRect?.();
    const fixedChrome = candidate.matches?.(FIXED_GLASS_SELECTOR);
    if (!fixedChrome && rect && (rect.width < 140 || rect.height < 36)) return false;
    surfaces?.add(candidate);
    candidate.classList.add(GLASS_SURFACE_CLASS);
    candidate.classList.toggle(GLASS_INTERACTIVE_CLASS, !fixedChrome);
    return true;
  };

  const markGlassSurfaces = () => {
    const surfaces = new Set();
    for (const selector of GLASS_SELECTORS) {
      for (const candidate of document.querySelectorAll(selector)) {
        markGlassCandidate(candidate, surfaces);
      }
    }
    for (const candidate of document.querySelectorAll(`.${GLASS_SURFACE_CLASS}`)) {
      if (surfaces.has(candidate)) continue;
      resetGlassPointer(candidate);
      candidate.classList.remove(GLASS_SURFACE_CLASS, GLASS_INTERACTIVE_CLASS);
    }
    for (const candidate of surfaces) {
      markGlassCandidate(candidate);
    }
  };

  const clearNestedPanelGlass = () => {
    const current = new Set();
    const enforceTransparent = (node) => {
      if (!node?.style) return;
      current.add(node);
      node.setAttribute(INNER_GLASS_ATTR, "true");
      node.style.setProperty("background-color", "transparent", "important");
      node.style.setProperty("background-image", "none", "important");
      node.style.setProperty("-webkit-backdrop-filter", "none", "important");
      node.style.setProperty("backdrop-filter", "none", "important");
      node.style.setProperty("box-shadow", "none", "important");
      node.style.setProperty("border-color", "transparent", "important");
    };

    for (const aside of document.querySelectorAll(
      "main.main-surface aside:not(.app-shell-left-panel)",
    )) {
      const rect = aside.getBoundingClientRect?.();
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      for (const node of aside.querySelectorAll(".dream-glass-surface, .h-toolbar")) {
        enforceTransparent(node);
      }
    }

    for (const chrome of document.querySelectorAll(
      'aside.app-shell-left-panel, [class~="group/application-menu-top-bar"]',
    )) {
      enforceTransparent(chrome);
    }

    for (const terminal of document.querySelectorAll(
      'main.main-surface div[class~="bg-token-main-surface-primary"]:has(.xterm)',
    )) {
      const toolbar = terminal.querySelector(".h-toolbar-pane");
      if (toolbar) enforceTransparent(toolbar);
    }

    for (const node of document.querySelectorAll(`[${INNER_GLASS_ATTR}="true"]`)) {
      if (current.has(node)) continue;
      node.removeAttribute(INNER_GLASS_ATTR);
      for (const property of [
        "background-color",
        "background-image",
        "-webkit-backdrop-filter",
        "backdrop-filter",
        "box-shadow",
        "border-color",
      ]) {
        node.style.removeProperty(property);
      }
    }
  };

  // MutationObserver callbacks run before the next paint. Marking freshly
  // mounted surfaces here prevents Codex's opaque native fill from appearing
  // for one frame while the full route reconciliation remains debounced.
  const markAddedGlassSurfaces = (records) => {
    for (const record of records) {
      if (record.type !== "childList") continue;
      for (const node of record.addedNodes || []) {
        if (node?.nodeType !== 1) continue;
        hideNativeSuggestions(node);
        for (const selector of GLASS_SELECTORS) {
          if (node.matches?.(selector)) markGlassCandidate(node);
          for (const candidate of node.querySelectorAll?.(selector) || []) markGlassCandidate(candidate);
        }
      }
    }
  };

  const ensure = () => {
    if (window.__CODEX_DREAM_SKIN_DISABLED__) return;
    const root = document.documentElement;
    if (!root || !document.body) return;

    // Main Codex shell is the content surface. The left rail is optional: Codex
    // removes or rebuilds aside.app-shell-left-panel while collapsing/expanding
    // it, and clearing the skin there flashes native colors over the active theme.
    // True auxiliary windows (pets, blank targets) still have no main surface, so
    // they continue to clear residual skin state.
    const shellMain = document.querySelector("main.main-surface") ||
      document.querySelector("main") ||
      document.querySelector('[role="main"]');
    if (!shellMain) {
      clearSkinDom();
      return;
    }

    root.classList.add("codex-dream-skin");
    applyProfile(root);
    const sidebarRect = document.querySelector("aside.app-shell-left-panel")?.getBoundingClientRect?.();
    root.style.setProperty("--dream-sidebar-width", `${Math.max(0, Math.round(sidebarRect?.right || 0))}px`);

    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    if (style.dataset.dreamVersion !== "4") {
      style.textContent = cssText;
      style.dataset.dreamVersion = "4";
    }

    const home = document.querySelector('[role="main"]:has([data-testid="home-icon"])');
    const mainCandidates = [...document.querySelectorAll('[role="main"]')];
    if (!mainCandidates.length) mainCandidates.push(shellMain);
    for (const candidate of mainCandidates) {
      candidate.classList.toggle("dream-home", candidate === home);
      candidate.classList.toggle("dream-task", candidate !== home);
    }
    const utilityBars = new Set(home ? home.querySelectorAll('[class*="_homeUtilityBar_"]') : []);
    for (const candidate of document.querySelectorAll(`.${HOME_UTILITY_CLASS}`)) {
      if (!utilityBars.has(candidate)) candidate.classList.remove(HOME_UTILITY_CLASS);
    }
    for (const candidate of utilityBars) candidate.classList.add(HOME_UTILITY_CLASS);
    markCapabilityCards(home);
    markFastModeBanner();
    // Electron owns WebView guest geometry and visibility. Remove historical
    // DreamSkin state, then layer the official host from Electron's own inline
    // visibility without writing guest bounds, visibility, or transforms.
    clearBrowserSurfaceClasses(root);
    syncBrowserLayerHosts();
    localizeApplicationMenus();
    shellMain.classList.toggle("dream-home-shell", Boolean(home));
    for (const candidate of document.querySelectorAll("main.main-surface .main-surface")) {
      candidate.classList.add(ROUTE_PANE_CLASS);
    }
    markGlassSurfaces();
    clearNestedPanelGlass();
    installPointerEffects(root);

    const hasConversationContent = Boolean(document.querySelector(
      '[data-message-author-role], .thread-scroll-container article, .thread-scroll-container [data-message-id]',
    ));
    const conversationActive = config.backgroundBlur > 0 && !home && hasConversationContent;
    root.classList.toggle("dream-conversation-active", conversationActive);
    root.classList.toggle("dream-conversation-idle", config.backgroundBlur > 0 && !conversationActive);
    if (lastConversationActive !== null && lastConversationActive !== conversationActive) {
      pulseMotionClass(root, "dream-motion-conversation");
    }
    lastConversationActive = conversationActive;
    const routeMode = home ? "home" : "task";
    if (lastRouteMode === null) pulseMotionClass(root, "dream-motion-enter");
    else if (lastRouteMode !== routeMode) pulseMotionClass(root, "dream-motion-transition");
    lastRouteMode = routeMode;

    let chrome = document.getElementById(CHROME_ID);
    if (!chrome || chrome.parentElement !== document.body) {
      chrome?.remove();
      chrome = document.createElement("div");
      chrome.id = CHROME_ID;
      chrome.setAttribute("aria-hidden", "true");
      document.body.appendChild(chrome);
    }
    chrome.classList.toggle("dream-home-shell", Boolean(home));
  };

  let controlCenter = null;
  let browserReflowTimer = null;
  const cleanup = () => {
    const state = window[STATE_KEY];
    if (state?.installToken !== installToken) return false;
    window.__CODEX_DREAM_SKIN_DISABLED__ = true;
    uninstallPointerEffects();
    uninstallCapabilityActions();
    clearSkinDom();
    state?.observer?.disconnect();
    if (state?.timer) clearInterval(state.timer);
    if (state?.scheduler?.timeout) clearTimeout(state.scheduler.timeout);
    if (motionClassTimer) clearTimeout(motionClassTimer);
    if (browserReflowTimer) clearTimeout(browserReflowTimer);
    window.removeEventListener?.("resize", onBrowserWindowResize);
    state?.controlCenter?.cleanup?.();
    if (state?.artUrl) URL.revokeObjectURL(state.artUrl);
    delete window[STATE_KEY];
    return true;
  };

  const scheduler = { timeout: null };
  const onBrowserWindowResize = () => {
    const root = document.documentElement;
    root?.classList.add("dream-browser-reflow");
    if (browserReflowTimer) clearTimeout(browserReflowTimer);
    browserReflowTimer = setTimeout(() => {
      browserReflowTimer = null;
      syncBrowserLayerHosts();
      root?.classList.remove("dream-browser-reflow");
    }, 180);
  };
  const scheduleEnsure = () => {
    if (scheduler.timeout) clearTimeout(scheduler.timeout);
    scheduler.timeout = setTimeout(() => {
      scheduler.timeout = null;
      ensure();
    }, 80);
  };
  observer = new MutationObserver((records) => {
    if (samplingNativeShell) return;
    const hasBrowserMutation = records.some(browserMutationRelevant);
    if (hasBrowserMutation) syncBrowserLayerHosts();
    const onlyBrowserStateMutations = records.length > 0 && records.every((record) =>
      record.type === "attributes" &&
      (record.attributeName === "class" || record.attributeName === "style") &&
      browserMutationTarget(record.target));
    if (onlyBrowserStateMutations) return;
    const onlyUnrelatedInlineStyles = records.length > 0 && records.every((record) =>
      record.type === "attributes" &&
      record.attributeName === "style" &&
      record.target?.tagName !== "WEBVIEW" &&
      !record.target?.querySelector?.(":scope > webview"));
    if (onlyUnrelatedInlineStyles) return;
    markAddedGlassSurfaces(records);
    scheduleEnsure();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style", "data-theme", "data-appearance", "data-color-mode"],
  });
  window.addEventListener("resize", onBrowserWindowResize);
  const timer = setInterval(ensure, 5000);
  window[STATE_KEY] = {
    ensure, cleanup, observer, timer, scheduler, motionClassTimer, artUrl, profile, config, installToken,
    version: VERSION,
    revision: PAYLOAD_REVISION,
    styleRevision: STYLE_REVISION,
    themeId: rawConfig?.id || "custom",
    controlCenter: null,
    styleMode: "style",
    styleNode: null,
    styleSheet: null,
    scope: { level: "L1", source: "legacy-visual" },
    legacyVisual: true,
  };
  if (typeof globalThis.__CODEX_DREAM_SKIN_INSTALL_CONTROL_CENTER__ === "function") {
    try {
      controlCenter = globalThis.__CODEX_DREAM_SKIN_INSTALL_CONTROL_CENTER__({
        artUrl,
        theme: rawConfig,
        runtime: rawConfig?.runtime && typeof rawConfig.runtime === "object"
          ? rawConfig.runtime : {},
        root: document.documentElement,
      });
      window[STATE_KEY].controlCenter = controlCenter;
    } catch (error) {
      console.warn("[dream-skin] control center unavailable", error);
    }
  }
  ensure();
  window[STATE_KEY].styleNode = document.getElementById(STYLE_ID);
  analyzeArt().then((result) => {
    const state = window[STATE_KEY];
    if (state?.installToken !== installToken || window.__CODEX_DREAM_SKIN_DISABLED__) return;
    profile = result;
    state.profile = result;
    ensure();
  });
  return { installed: true, version: VERSION, adaptive: true, legacyVisual: true };
})(__DREAM_SKIN_CSS_JSON__, __DREAM_SKIN_ART_JSON__, __DREAM_SKIN_THEME_JSON__)
